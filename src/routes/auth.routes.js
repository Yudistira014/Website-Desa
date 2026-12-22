// Rute autentikasi (Login, Register, Logout)
const express = require('express');
const router = express.Router();
const { db } = require('../config/database');
const {
    setAuthCookie,
    clearAuthCookie,
    isPasswordHashed,
    hashPassword,
    verifyPassword
} = require('../middlewares/auth');

router.get('/login', (req, res) => {
    if (req.session.user) {
        return res.redirect(req.session.user.role === 'admin' ? '/admin' : '/user');
    }
    res.render('auth/login', { error: req.query.error, success: req.query.success, user: req.session.user });
});

router.get('/register', (req, res) => {
    if (req.session.user) {
        return res.redirect(req.session.user.role === 'admin' ? '/admin' : '/user');
    }
    res.render('auth/register', { error: req.query.error, user: req.session.user });
});

router.post('/register', async (req, res) => {
    const { username, password, confirmPassword } = req.body;

    if (password !== confirmPassword) {
        return res.redirect('/register?error=Password dan konfirmasi tidak cocok!');
    }

    try {
        const [exist] = await db.query('SELECT id FROM users WHERE username = ?', [username]);
        if (exist.length > 0) {
            return res.redirect('/register?error=Username sudah terdaftar!');
        }

        const hashedPassword = hashPassword(password);
        await db.query('INSERT INTO users (username, password, role) VALUES (?, ?, ?)', [username, hashedPassword, 'user']);
        res.redirect('/login?success=Registrasi berhasil! Silakan masuk.');
    } catch (err) {
        res.redirect('/register?error=Terjadi kesalahan sistem.');
    }
});

router.post('/login', async (req, res) => {
    const { username, password } = req.body;

    try {
        const [rows] = await db.query('SELECT * FROM users WHERE username = ?', [username]);

        if (rows.length > 0 && verifyPassword(password, rows[0].password)) {
            const user = rows[0];
            if (!isPasswordHashed(user.password)) {
                await db.query('UPDATE users SET password = ? WHERE id = ?', [hashPassword(password), user.id]).catch(() => {});
            }
            const sessionUser = { username: user.username, role: user.role };
            req.session.user = sessionUser;
            setAuthCookie(res, sessionUser);
            req.session.save(() => {
                if (user.role === 'admin') {
                    res.redirect('/admin');
                } else {
                    res.redirect('/user');
                }
            });
        } else {
            res.redirect('/login?error=Username atau Password Salah!');
        }
    } catch (err) {
        res.redirect('/login?error=Terjadi kesalahan database.');
    }
});

router.get('/logout', (req, res) => {
    clearAuthCookie(res);
    req.session.destroy(() => {
        res.clearCookie('connect.sid', { path: '/' });
        res.redirect('/');
    });
});

module.exports = router;
