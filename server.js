require('dotenv').config();
const express = require('express');
const path = require('path');

const { infoDesa } = require('./src/config/desa');
const { verifyDatabaseConnection } = require('./src/config/database');
const { sessionMiddleware, restoreAuthMiddleware } = require('./src/middlewares/auth');

const publicRoutes = require('./src/routes/public.routes');
const authRoutes = require('./src/routes/auth.routes');
const adminRoutes = require('./src/routes/admin.routes');
const userRoutes = require('./src/routes/user.routes');

const app = express();
const port = process.env.PORT || 3000;

// Konfigurasi Template Engine EJS & File Statis
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use(express.static(path.join(__dirname, 'public')));

// Middleware Body Parser & Session Auth
app.use(express.urlencoded({ extended: true, limit: '5mb' }));
app.set('trust proxy', 1);
app.use(sessionMiddleware);
app.use(restoreAuthMiddleware);

// Variabel global untuk seluruh template EJS
app.locals.desa = infoDesa;

// Verifikasi koneksi & inisialisasi tabel saat jalan di server lokal
if (!process.env.VERCEL) {
    verifyDatabaseConnection();
}

// Registrasi Rute Modul
app.use(publicRoutes);
app.use(authRoutes);
app.use(adminRoutes);
app.use(userRoutes);

// Jalankan server HTTP saat di lingkungan lokal (bukan serverless Vercel)
if (process.env.NODE_ENV !== 'production' && !process.env.VERCEL) {
    app.listen(port, () => {
        console.log(`Server berjalan di http://localhost:${port}`);
    });
}

module.exports = app;
