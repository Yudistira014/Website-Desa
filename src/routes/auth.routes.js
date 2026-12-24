// Rute autentikasi (Login, Register, Logout)
const express = require('express');
const router = express.Router();
const { db, ensureUsersTable } = require('../config/database');
const {
    setAuthCookie,
    clearAuthCookie,
    isPasswordHashed,
    hashPassword,
    verifyPassword
} = require('../middlewares/auth');

const redirectWithMsg = (res, path, key, msg) =>
    res.redirect(`${path}?${key}=${encodeURIComponent(msg)}`);

router.get('/login', (req, res) => {
    if (req.session && req.session.user) {
        return res.redirect(req.session.user.role === 'admin' ? '/admin' : '/user');
    }
    res.render('auth/login', { error: req.query.error, success: req.query.success, user: null });
});

router.get('/register', (req, res) => {
    if (req.session && req.session.user) {
        return res.redirect(req.session.user.role === 'admin' ? '/admin' : '/user');
    }
    res.render('auth/register', { error: req.query.error, user: null });
});

router.post('/register', async (req, res) => {
    const username = typeof req.body.username === 'string' ? req.body.username.trim() : '';
    const password = typeof req.body.password === 'string' ? req.body.password : '';
    const confirmPassword = typeof req.body.confirmPassword === 'string' ? req.body.confirmPassword : '';

    if (username.length < 3 || username.length > 50) {
        return redirectWithMsg(res, '/register', 'error', 'Username harus terdiri dari 3 sampai 50 karakter!');
    }
    if (password.length < 4) {
        return redirectWithMsg(res, '/register', 'error', 'Password minimal 4 karakter!');
    }
    if (password !== confirmPassword) {
        return redirectWithMsg(res, '/register', 'error', 'Password dan konfirmasi tidak cocok!');
    }

    try {
        await ensureUsersTable();
        const [exist] = await db.query('SELECT id FROM users WHERE LOWER(username) = LOWER(?)', [username]);
        if (exist.length > 0) {
            return redirectWithMsg(res, '/register', 'error', 'Username sudah terdaftar!');
        }

        const hashedPassword = hashPassword(password);
        await db.query('INSERT INTO users (username, password, role) VALUES (?, ?, ?)', [username, hashedPassword, 'user']);
        return redirectWithMsg(res, '/login', 'success', 'Registrasi berhasil! Silakan masuk.');
    } catch (err) {
        console.error('Gagal registrasi:', err.code || err.message);
        return redirectWithMsg(res, '/register', 'error', 'Terjadi kesalahan sistem. Pastikan database aktif.');
    }
});

router.post('/login', async (req, res) => {
    const username = typeof req.body.username === 'string' ? req.body.username.trim() : '';
    const password = typeof req.body.password === 'string' ? req.body.password : '';

    if (!username || !password) {
        return redirectWithMsg(res, '/login', 'error', 'Username dan Password wajib diisi!');
    }

    try {
        await ensureUsersTable();
        const [rows] = await db.query('SELECT * FROM users WHERE username = ? LIMIT 1', [username]);

        if (rows.length > 0 && verifyPassword(password, rows[0].password)) {
            const user = rows[0];
            if (!isPasswordHashed(user.password)) {
                await db.query('UPDATE users SET password = ? WHERE id = ?', [hashPassword(password), user.id]).catch(() => {});
            }
            const sessionUser = { username: user.username, role: user.role };
            req.session.user = sessionUser;
            setAuthCookie(res, sessionUser, req);
            return req.session.save(err => {
                if (err) console.error('Session save warning:', err.message);
                return res.redirect(user.role === 'admin' ? '/admin' : '/user');
            });
        }

        return redirectWithMsg(res, '/login', 'error', 'Username atau Password Salah!');
    } catch (err) {
        console.error('Gagal login:', err.code || err.message);
        return redirectWithMsg(res, '/login', 'error', 'Terjadi kesalahan database. Pastikan MySQL aktif.');
    }
});

router.get('/logout', (req, res) => {
    clearAuthCookie(res, req);
    if (req.session) {
        return req.session.destroy(() => {
            res.clearCookie('connect.sid', { path: '/' });
            res.redirect('/');
        });
    }
    res.clearCookie('connect.sid', { path: '/' });
    return res.redirect('/');
});

module.exports = router;
