// Rute dashboard & layanan mandiri Warga
const express = require('express');
const router = express.Router();

const { infoDesa } = require('../config/desa');
const { db, ensureBantuanTable } = require('../config/database');
const { cekUser } = require('../middlewares/auth');
const { upload, saveUploadedImage, isGalleryBlobUrl, delBlob } = require('../middlewares/upload');

router.get('/user', cekUser, async (req, res) => {
    try {
        const [laporanSaya] = await db.query('SELECT * FROM laporan WHERE nama = ? ORDER BY id DESC', [req.session.user.username]);
        const [suratSaya] = await db.query('SELECT * FROM surat_pengantar WHERE nama = ? ORDER BY id DESC', [req.session.user.username]);
        let penerimaBantuan = [];
        try {
            await ensureBantuanTable();
            const [rowsBantuan] = await db.query('SELECT * FROM penerima_bantuan ORDER BY id DESC');
            penerimaBantuan = rowsBantuan;
        } catch (e) {}
        res.render('user/dashboard', {
            desa: infoDesa,
            user: req.session.user,
            laporan: laporanSaya,
            suratPengantar: suratSaya,
            penerimaBantuan,
            error: req.query.error
        });
    } catch (err) {
        res.status(500).send("Database Error di Halaman User: " + err.message);
    }
});

router.post('/user/kirim-laporan', cekUser, upload.single('fotoLaporan'), async (req, res) => {
    const { tipe, isi } = req.body;
    const tanggal = new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });

    try {
        const foto = await saveUploadedImage(req.file, 'laporan');
        if (foto) {
            await db.query(
                'INSERT INTO laporan (nama, tipe, isi, status, tanggal, foto) VALUES (?, ?, ?, ?, ?, ?)',
                [req.session.user.username, tipe, isi, 'Menunggu', tanggal, foto]
            );
        } else {
            await db.query(
                'INSERT INTO laporan (nama, tipe, isi, status, tanggal) VALUES (?, ?, ?, ?, ?)',
                [req.session.user.username, tipe, isi, 'Menunggu', tanggal]
            );
        }
        res.redirect('/user');
    } catch (err) {
        console.error('Gagal mengirim laporan:', err.message);
        res.redirect('/user?error=Gagal mengirim laporan');
    }
});

router.get('/user/edit-laporan/:id', cekUser, async (req, res) => {
    const { id } = req.params;
    try {
        const [rows] = await db.query('SELECT * FROM laporan WHERE id = ? AND nama = ?', [id, req.session.user.username]);
        if (rows.length === 0) {
            return res.redirect('/user?error=Laporan tidak ditemukan');
        }
        res.render('user/edit-laporan', { user: req.session.user, laporan: rows[0] });
    } catch (err) {
        res.redirect('/user?error=Gagal memuat form edit');
    }
});

router.post('/user/edit-laporan/:id', cekUser, upload.single('fotoLaporan'), async (req, res) => {
    const { id } = req.params;
    const { tipe, isi } = req.body;
    try {
        const foto = await saveUploadedImage(req.file, 'laporan');
        if (foto) {
            await db.query('UPDATE laporan SET tipe = ?, isi = ?, foto = ? WHERE id = ? AND nama = ?', [tipe, isi, foto, id, req.session.user.username]);
        } else {
            await db.query('UPDATE laporan SET tipe = ?, isi = ? WHERE id = ? AND nama = ?', [tipe, isi, id, req.session.user.username]);
        }
        res.redirect('/user');
    } catch (err) {
        console.error('Gagal memperbarui laporan:', err.message);
        res.redirect('/user?error=Gagal memperbarui laporan');
    }
});

router.post('/user/hapus-laporan/:id', cekUser, async (req, res) => {
    const { id } = req.params;
    try {
        const [rows] = await db.query('SELECT foto FROM laporan WHERE id = ? AND nama = ?', [id, req.session.user.username]);
        await db.query('DELETE FROM laporan WHERE id = ? AND nama = ?', [id, req.session.user.username]);
        if (rows.length > 0 && isGalleryBlobUrl(rows[0].foto)) {
            await delBlob(rows[0].foto).catch(() => {});
        }
        res.redirect('/user');
    } catch (err) {
        res.redirect('/user?error=Gagal menghapus laporan');
    }
});

module.exports = router;
