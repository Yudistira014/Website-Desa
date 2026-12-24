// Rute dashboard & layanan mandiri Warga
const express = require('express');
const router = express.Router();

const { infoDesa } = require('../config/desa');
const { db, ensureSuratPengantarTable, ensureBantuanTable } = require('../config/database');
const { cekUser } = require('../middlewares/auth');
const { upload, saveUploadedImage, isGalleryBlobUrl, delBlob } = require('../middlewares/upload');
const { buildNomorSurat, streamSuratPdf } = require('../utils/surat-pdf');

function canAccessSurat(sessionUser, surat) {
    if (!sessionUser || !surat) return false;
    if (sessionUser.role === 'admin') return true;
    if (surat.username && surat.username === sessionUser.username) return true;
    return !surat.username && surat.nama === sessionUser.username;
}

router.get('/user', cekUser, async (req, res) => {
    try {
        await ensureSuratPengantarTable();
        const username = req.session.user.username;
        const [laporanSaya] = await db.query('SELECT * FROM laporan WHERE nama = ? ORDER BY id DESC', [username]);
        const [suratSaya] = await db.query(
            'SELECT * FROM surat_pengantar WHERE username = ? OR ((username IS NULL OR username = "") AND nama = ?) ORDER BY id DESC',
            [username, username]
        );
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

// Halaman pratinjau PDF & pelacakan proses surat secara real-time
router.get('/user/surat/:id', cekUser, async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1) {
        return res.redirect('/user?error=Data surat tidak valid');
    }
    try {
        await ensureSuratPengantarTable();
        const [rows] = await db.query('SELECT * FROM surat_pengantar WHERE id = ? LIMIT 1', [id]);
        if (rows.length === 0 || !canAccessSurat(req.session.user, rows[0])) {
            return res.redirect('/user?error=Surat tidak ditemukan atau bukan milik Anda');
        }
        return res.render('user/surat-detail', {
            desa: infoDesa,
            user: req.session.user,
            surat: rows[0],
            nomorSurat: buildNomorSurat(rows[0].id),
            justCreated: req.query.baru === '1',
            autoDownload: req.query.autodownload === '1'
        });
    } catch (err) {
        return res.redirect('/user?error=Gagal memuat detail surat');
    }
});

// Endpoint dokumen PDF resmi formulir & surat desa (bisa diakses pemohon maupun admin)
router.get('/surat/:id/pdf', cekUser, async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1) {
        return res.status(400).send('ID surat tidak valid');
    }
    try {
        await ensureSuratPengantarTable();
        const [rows] = await db.query('SELECT * FROM surat_pengantar WHERE id = ? LIMIT 1', [id]);
        if (rows.length === 0 || !canAccessSurat(req.session.user, rows[0])) {
            return res.status(404).send('Dokumen surat tidak ditemukan');
        }
        return streamSuratPdf(res, rows[0], infoDesa, {
            download: req.query.download === '1'
        });
    } catch (err) {
        console.error('Gagal membuat PDF surat:', err.message);
        return res.status(500).send('Gagal menyusun dokumen PDF');
    }
});

// API JSON real-time untuk memantau status 1 surat
router.get('/api/surat/:id/status', cekUser, async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1) {
        return res.status(400).json({ error: 'ID tidak valid' });
    }
    try {
        await ensureSuratPengantarTable();
        const [rows] = await db.query(
            'SELECT id, username, nama, status, alasan_penolakan, tanggal, penandatangan, (ttd_admin IS NOT NULL) AS has_ttd FROM surat_pengantar WHERE id = ? LIMIT 1',
            [id]
        );
        if (rows.length === 0 || !canAccessSurat(req.session.user, rows[0])) {
            return res.status(404).json({ error: 'Surat tidak ditemukan' });
        }
        return res.json({
            id: rows[0].id,
            status: rows[0].status || 'Menunggu',
            alasan_penolakan: rows[0].alasan_penolakan || null,
            penandatangan: rows[0].penandatangan || null,
            has_ttd: Boolean(rows[0].has_ttd),
            tanggal: rows[0].tanggal
        });
    } catch (err) {
        return res.status(500).json({ error: 'Gagal memuat status' });
    }
});

// API JSON real-time untuk daftar status surat warga di halaman /user
router.get('/api/user/surat-status', cekUser, async (req, res) => {
    try {
        await ensureSuratPengantarTable();
        const username = req.session.user.username;
        const [rows] = await db.query(
            'SELECT id, status, alasan_penolakan FROM surat_pengantar WHERE username = ? OR ((username IS NULL OR username = "") AND nama = ?) ORDER BY id DESC',
            [username, username]
        );
        return res.json({ items: rows });
    } catch (err) {
        return res.status(500).json({ items: [] });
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
