// Rute halaman publik (Beranda, Galeri, Profil, Pemerintahan, Layanan)
const express = require('express');
const router = express.Router();
const { infoDesa } = require('../config/desa');
const {
    db,
    syncPengaturanDesa,
    ensureSuratPengantarTable,
    ensureBantuanTable,
    ensureKesehatanTable,
    syncTotalPopulasi
} = require('../config/database');
const { cekUser } = require('../middlewares/auth');

router.use(async (req, res, next) => {
    if (req.method === 'GET' && !req.path.startsWith('/uploads/') && !req.path.startsWith('/css/') && !req.path.startsWith('/js/')) {
        await Promise.all([syncPengaturanDesa(), syncTotalPopulasi()]);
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

async function handleAjukanSurat(req, res, redirectSlug = 'surat-pengantar') {
    const clean = val => (typeof val === 'string' ? val.trim() : '');
    const username = req.session.user.username;
    const nama = clean(req.body.nama) || username;
    const nik = clean(req.body.nik).replace(/\s+/g, '');
    const noKk = clean(req.body.no_kk).replace(/\s+/g, '');
    const ttl = clean(req.body.ttl);
    const jenisKelamin = clean(req.body.jenis_kelamin);
    const pekerjaan = clean(req.body.pekerjaan);
    const dusun = clean(req.body.dusun);
    const rtRw = clean(req.body.rt_rw);
    const keperluan = clean(req.body.keperluan);
    const tujuanSurat = clean(req.body.tujuan_surat);
    const alamat = clean(req.body.alamat);
    const noHp = clean(req.body.noHp);
    const catatan = clean(req.body.catatan);
    const tanggal = new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });

    if (!nama || !/^\d{16}$/.test(nik) || !keperluan || !alamat || !noHp) {
        return res.redirect(`/layanan/${redirectSlug}?error=1#form-pengajuan`);
    }

    try {
        await ensureSuratPengantarTable();
        const [result] = await db.query(
            `INSERT INTO surat_pengantar
                (username, nama, nik, no_kk, ttl, jenis_kelamin, pekerjaan, dusun, rt_rw, keperluan, tujuan_surat, alamat, no_hp, catatan, status, tanggal)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                username,
                nama,
                nik,
                noKk || null,
                ttl || null,
                jenisKelamin || null,
                pekerjaan || null,
                dusun || null,
                rtRw || null,
                keperluan,
                tujuanSurat || null,
                alamat,
                noHp,
                catatan || null,
                'Menunggu',
                tanggal
            ]
        );
        return res.redirect(`/user/surat/${result.insertId}?baru=1&autodownload=1`);
    } catch (err) {
        console.error('Gagal mengajukan surat pengantar:', err.message);
        return res.redirect(`/layanan/${redirectSlug}?error=1#form-pengajuan`);
    }
}

router.post('/layanan/surat-pengantar/ajukan', cekUser, (req, res) =>
    handleAjukanSurat(req, res, 'surat-pengantar')
);

router.post('/layanan/:slug/ajukan', cekUser, (req, res) => {
    const layanan = infoDesa.layanan.find(item => item.slug === req.params.slug);
    if (!layanan || req.params.slug !== 'surat-pengantar') {
        return res.status(404).send('Rute tidak ditemukan');
    }
    return handleAjukanSurat(req, res, req.params.slug);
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
