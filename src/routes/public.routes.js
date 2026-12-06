// Rute halaman publik (Beranda, Galeri, Profil, Pemerintahan, Layanan)
const express = require('express');
const router = express.Router();
const { infoDesa } = require('../config/desa');
const {
    db,
    ensureBantuanTable,
    ensureKesehatanTable,
    syncTotalPopulasi
} = require('../config/database');
const { cekUser } = require('../middlewares/auth');

router.use(async (req, res, next) => {
    if (req.method === 'GET' && !req.path.startsWith('/uploads/') && !req.path.startsWith('/css/') && !req.path.startsWith('/js/')) {
        await syncTotalPopulasi();
    }
    next();
});

router.get('/', async (req, res) => {
    let berita = [];
    let galeri = [];
    try {
        const [rowsBerita] = await db.query('SELECT * FROM berita ORDER BY id DESC LIMIT 3');
        const [rowsGaleri] = await db.query('SELECT id, judul, tanggal, foto FROM galeri ORDER BY id DESC LIMIT 6');
        berita = rowsBerita;
        galeri = rowsGaleri;
    } catch (err) {
        console.warn('Info: Database belum aktif di lokal, menampilkan beranda dengan data default.');
    }
    res.render('public/index', { desa: infoDesa, berita, galeri, user: req.session.user });
});

router.get('/galeri', async (req, res) => {
    try {
        const pageSize = 24;
        const requestedPage = Number.parseInt(req.query.page, 10);
        const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
        const [[{ total }]] = await db.query('SELECT COUNT(*) AS total FROM galeri');
        const totalPages = Math.max(1, Math.ceil(Number(total) / pageSize));
        const currentPage = Math.min(page, totalPages);
        const offset = (currentPage - 1) * pageSize;
        const [galeri] = await db.query(
            'SELECT id, judul, tanggal, deskripsi, foto FROM galeri ORDER BY id DESC LIMIT ? OFFSET ?',
            [pageSize, offset]
        );

        res.render('public/galeri', {
            desa: infoDesa,
            user: req.session.user,
            galeri,
            currentPage,
            totalPages
        });
    } catch (err) {
        res.render('public/galeri', {
            desa: infoDesa,
            user: req.session.user,
            galeri: [],
            currentPage: 1,
            totalPages: 1
        });
    }
});

router.get('/profil', (req, res) => {
    res.redirect('/profil/visi-misi');
});

router.get('/profil/visi-misi', (req, res) => {
    res.render('public/profil/visi-misi', { desa: infoDesa, user: req.session.user });
});

router.get('/profil/wilayah-desa', (req, res) => {
    res.render('public/profil/wilayah-desa', { desa: infoDesa, user: req.session.user });
});

router.get('/pemerintahan/desa', (req, res) => {
    res.render('public/pemerintahan/desa', { desa: infoDesa, user: req.session.user });
});

router.get('/pemerintahan/bpd', (req, res) => {
    res.render('public/pemerintahan/bpd', { desa: infoDesa, user: req.session.user });
});

router.get('/pemerintahan/lpmd', (req, res) => {
    res.render('public/pemerintahan/lpmd', { desa: infoDesa, user: req.session.user });
});

router.get('/layanan/pengaduan', (req, res) => {
    res.render('public/layanan/pengaduan', { desa: infoDesa, user: req.session.user });
});

router.post('/layanan/surat-pengantar/ajukan', cekUser, async (req, res) => {
    const { nama, nik, keperluan, alamat, noHp, catatan } = req.body;
    const tanggal = new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });

    try {
        await db.query(
            'INSERT INTO surat_pengantar (nama, nik, keperluan, alamat, no_hp, catatan, status, tanggal) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
            [nama || req.session.user.username, nik, keperluan, alamat, noHp, catatan, 'Menunggu', tanggal]
        );
        res.redirect('/layanan/surat-pengantar?success=1');
    } catch (err) {
        res.redirect('/layanan/surat-pengantar?error=1');
    }
});

router.post('/layanan/:slug/ajukan', cekUser, async (req, res) => {
    const layanan = infoDesa.layanan.find(item => item.slug === req.params.slug);
    if (!layanan || req.params.slug !== 'surat-pengantar') {
        return res.status(404).send('Rute tidak ditemukan');
    }

    const { nama, nik, keperluan, alamat, noHp, catatan } = req.body;
    const tanggal = new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });

    try {
        await db.query(
            'INSERT INTO surat_pengantar (nama, nik, keperluan, alamat, no_hp, catatan, status, tanggal) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
            [nama || req.session.user.username, nik, keperluan, alamat, noHp, catatan, 'Menunggu', tanggal]
        );
        res.redirect(`/layanan/${req.params.slug}?success=1`);
    } catch (err) {
        res.redirect(`/layanan/${req.params.slug}?error=1`);
    }
});

router.get('/layanan/:slug', async (req, res) => {
    const layanan = infoDesa.layanan.find(item => item.slug === req.params.slug);
    if (!layanan) {
        return res.status(404).send('Layanan tidak ditemukan');
    }
    const success = req.query.success === '1';
    const error = req.query.error === '1';
    let penerimaBantuan = [];
    if (layanan.slug === 'bantuan-sosial') {
        try {
            await ensureBantuanTable();
            const [rows] = await db.query('SELECT * FROM penerima_bantuan ORDER BY id DESC');
            penerimaBantuan = rows;
        } catch (e) {}
    }
    let layananKesehatan = [];
    if (layanan.slug === 'layanan-kesehatan') {
        try {
            await ensureKesehatanTable();
            const [rows] = await db.query("SELECT * FROM layanan_kesehatan WHERE status = 'Aktif' ORDER BY id DESC");
            layananKesehatan = rows;
        } catch (e) {}
    }
    res.render('public/layanan/detail', {
        desa: infoDesa,
        user: req.session.user,
        layanan,
        penerimaBantuan,
        layananKesehatan,
        success,
        error
    });
});

module.exports = router;
