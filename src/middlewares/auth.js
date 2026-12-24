// Middleware autentikasi, session, dan signed cookie (desa_auth)
const session = require('express-session');
const crypto = require('crypto');

const sessionSecret = process.env.SESSION_SECRET || 'secret-desa';
const AUTH_COOKIE_NAME = 'desa_auth';
const AUTH_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000; // 7 hari

function isPasswordHashed(stored) {
    if (typeof stored !== 'string') return false;
    const parts = stored.split('$');
    return parts.length === 3 && parts[0] === 'scrypt' && parts[1].length >= 16 && parts[2].length === 128;
}

function hashPassword(password) {
    const salt = crypto.randomBytes(16).toString('hex');
    const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
    return `scrypt$${salt}$${derived}`;
}

function verifyPassword(password, stored) {
    if (typeof password !== 'string' || typeof stored !== 'string' || !password || !stored) return false;
    try {
        if (isPasswordHashed(stored)) {
            const [, salt, keyHex] = stored.split('$');
            const derivedBuf = crypto.scryptSync(password, salt, 64);
            const keyBuf = Buffer.from(keyHex, 'hex');
            if (derivedBuf.length !== keyBuf.length) return false;
            return crypto.timingSafeEqual(derivedBuf, keyBuf);
        }
        // Kompatibilitas sementara untuk password lama sebelum di-hash
        const a = Buffer.from(password);
        const b = Buffer.from(stored);
        return a.length === b.length && crypto.timingSafeEqual(a, b);
    } catch (err) {
        return false;
    }
}

function parseCookies(cookieHeader) {
    const list = {};
    if (!cookieHeader) return list;
    cookieHeader.split(';').forEach(cookie => {
        const idx = cookie.indexOf('=');
        if (idx < 0) return;
        const key = cookie.slice(0, idx).trim();
        const val = cookie.slice(idx + 1).trim();
        try {
            list[key] = decodeURIComponent(val);
        } catch (err) {
            list[key] = val;
        }
    });
    return list;
}

function signAuthToken(user) {
    const payload = Buffer.from(JSON.stringify({
        username: user.username,
        role: user.role,
        exp: Date.now() + AUTH_MAX_AGE_MS
    })).toString('base64url');
    const sig = crypto.createHmac('sha256', sessionSecret).update(payload).digest('base64url');
    return `${payload}.${sig}`;
}

function verifyAuthToken(token) {
    if (!token || typeof token !== 'string') return null;
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [payload, sig] = parts;
    const expected = crypto.createHmac('sha256', sessionSecret).update(payload).digest('base64url');
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;
    try {
        const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
        if (!data || !data.username || !data.role || (data.exp && Date.now() > data.exp)) return null;
        return { username: data.username, role: data.role };
    } catch (err) {
        return null;
    }
}

function isSecureRequest(req) {
    if (!req) return process.env.VERCEL === '1';
    const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
    return Boolean(req.secure || proto === 'https' || process.env.VERCEL === '1');
}

function setAuthCookie(res, user, req = null) {
    res.cookie(AUTH_COOKIE_NAME, signAuthToken(user), {
        httpOnly: true,
        sameSite: 'lax',
        secure: isSecureRequest(req),
        maxAge: AUTH_MAX_AGE_MS,
        path: '/'
    });
}

function clearAuthCookie(res, req = null) {
    res.clearCookie(AUTH_COOKIE_NAME, {
        httpOnly: true,
        sameSite: 'lax',
        secure: isSecureRequest(req),
        path: '/'
    });
}

const sessionMiddleware = session({
    secret: sessionSecret,
    resave: false,
    saveUninitialized: false,
    cookie: {
        httpOnly: true,
        sameSite: 'lax',
        secure: 'auto',
        maxAge: AUTH_MAX_AGE_MS
    }
});

function restoreAuthMiddleware(req, res, next) {
    if (req.session && !req.session.user) {
        const cookies = parseCookies(req.headers.cookie);
        const restoredUser = verifyAuthToken(cookies[AUTH_COOKIE_NAME]);
        if (restoredUser) {
            req.session.user = restoredUser;
        }
    }
    res.locals.user = (req.session && req.session.user) || null;
    res.set('Cache-Control', 'private, no-cache, no-store, must-revalidate');
    next();
}

function cekAdmin(req, res, next) {
    if (req.session && req.session.user && req.session.user.role === 'admin') {
        next();
    } else {
        res.redirect('/login?error=' + encodeURIComponent('Akses Khusus Admin!'));
    }
}

function cekUser(req, res, next) {
    if (req.session && req.session.user && (req.session.user.role === 'user' || req.session.user.role === 'admin')) {
        next();
    } else {
        res.redirect('/login?error=' + encodeURIComponent('Silahkan Login Terlebih Dahulu!'));
    }
}

module.exports = {
    sessionMiddleware,
    restoreAuthMiddleware,
    setAuthCookie,
    clearAuthCookie,
    cekAdmin,
    cekUser,
    isPasswordHashed,
    hashPassword,
    verifyPassword
};
