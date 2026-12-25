// Rute dashboard & manajemen data Admin
const express = require('express');
const path = require('path');
const fs = require('fs').promises;
const crypto = require('crypto');
const router = express.Router();

const { infoDesa, defaultKependudukan } = require('../config/desa');
const {
    db,
    ensurePengaturanTable,
    syncPengaturanDesa,
    ensureUsersTable,
    ensureSuratPengantarTable,
    ensureDefaultKependudukan,
    ensureKeuanganTable,
    ensureBantuanTable,
    ensureKesehatanTable,
    syncTotalPopulasi
} = require('../config/database');
const { cekAdmin, hashPassword, verifyPassword } = require('../middlewares/auth');
const {
    upload,
    saveUploadedImage,
    galleryImageTypes,
    galleryDiskUpload,
    galleryMemoryUpload,
    cleanupGalleryUploads,
    isGalleryBlobUrl,
    parseGalleryBlobUrls,
    putBlob,
    delBlob
} = require('../middlewares/upload');

const adminValidSections = new Set([
    'ringkasan',
    'kependudukan',
    'keuangan',
    'bantuan-desa',
    'layanan-kesehatan',
    'terbitkan-berita',
    'laporan-warga',
    'surat-pengantar',
    'kelola-galeri',
    'daftar-berita',
    'pengaturan'
]);

async function renderAdminDashboard(req, res, section = 'ringkasan') {
    try {
        await ensureSuratPengantarTable().catch(() => {});
        const [berita] = await db.query('SELECT * FROM berita ORDER BY id DESC');
        const [laporan] = await db.query('SELECT * FROM laporan ORDER BY id DESC');
        const [suratPengantar] = await db.query('SELECT * FROM surat_pengantar ORDER BY id DESC');
        const [galeri] = await db.query('SELECT * FROM galeri ORDER BY id DESC');
        let kependudukan = defaultKependudukan;
        try {
            await ensureDefaultKependudukan();
            const [rowsPenduduk] = await db.query('SELECT * FROM kependudukan ORDER BY id ASC');
            if (rowsPenduduk.length > 0) kependudukan = rowsPenduduk;
        } catch (e) {}
        let keuangan = [];
        try {
            await ensureKeuanganTable();
            const [rowsKeuangan] = await db.query('SELECT * FROM keuangan_desa ORDER BY id DESC');
            keuangan = rowsKeuangan;
        } catch (e) {}
        let bantuanWarga = [];
        try {
            await ensureBantuanTable();
            const [rowsBantuan] = await db.query('SELECT * FROM penerima_bantuan ORDER BY id DESC');
            bantuanWarga = rowsBantuan;
        } catch (e) {}
        let layananKesehatan = [];
        try {
            await ensureKesehatanTable();
            const [rowsKesehatan] = await db.query('SELECT * FROM layanan_kesehatan ORDER BY id DESC');
            layananKesehatan = rowsKesehatan;
        } catch (e) {}
        let daftarUsers = [];
        try {
            await ensureUsersTable();
            const [rowsUsers] = await db.query('SELECT id, username, role FROM users ORDER BY id ASC');
            daftarUsers = rowsUsers;
        } catch (e) {}
        await Promise.all([syncPengaturanDesa(), syncTotalPopulasi()]);
        res.render('admin/dashboard', {
            desa: infoDesa,
            user: req.session.user,
            section,
            berita,
            galeri,
            laporanWarga: laporan,
            suratPengantar,
            kependudukan,
            keuangan,
            bantuanWarga,
            layananKesehatan,
            daftarUsers,
            settingsTab: req.query.tab || 'profil',
            error: req.query.error,
            success: req.query.success,
            isVercel: process.env.VERCEL === '1',
            hasVercelBlobConfig: Boolean(process.env.BLOB_STORE_ID || process.env.BLOB_READ_WRITE_TOKEN)
        });
    } catch (err) {
        res.status(500).send("Database Error di Halaman Admin: " + err.message);
    }
}

router.get('/admin', cekAdmin, (req, res) => renderAdminDashboard(req, res, 'ringkasan'));

router.get('/admin/:section', cekAdmin, (req, res, next) => {
    const { section } = req.params;
    if (!adminValidSections.has(section)) return next();
    if (section === 'ringkasan') return res.redirect('/admin');
    return renderAdminDashboard(req, res, section);
});

router.post('/admin/keuangan/tambah', cekAdmin, async (req, res) => {
    const tipe = req.body.tipe === 'keluar' ? 'keluar' : 'masuk';
    const kategori = typeof req.body.kategori === 'string' ? req.body.kategori.trim() : '';
    const keterangan = typeof req.body.keterangan === 'string' ? req.body.keterangan.trim() : '';
    const nominalRaw = String(req.body.nominal || req.body.nominal_display || '').replace(/\D/g, '');
    const nominal = Number.parseInt(nominalRaw, 10) || 0;
    const tanggalInput = typeof req.body.tanggal === 'string' && req.body.tanggal.trim()
        ? req.body.tanggal.trim()
        : new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });

    if (!kategori || !keterangan || nominal <= 0) {
        return res.redirect('/admin/keuangan?error=Lengkapi kategori, keterangan, dan nominal dana yang valid');
    }

    try {
        await ensureKeuanganTable();
        await db.query(
            'INSERT INTO keuangan_desa (tipe, kategori, keterangan, nominal, tanggal) VALUES (?, ?, ?, ?, ?)',
            [tipe, kategori, keterangan, nominal, tanggalInput]
        );
        res.redirect(`/admin/keuangan?success=Transaksi dana ${tipe === 'masuk' ? 'masuk' : 'keluar'} berhasil dicatat`);
    } catch (err) {
        console.error('Gagal mencatat transaksi keuangan:', err.message);
        res.redirect('/admin/keuangan?error=Gagal menyimpan transaksi keuangan');
    }
});

router.post('/admin/keuangan/:id/hapus', cekAdmin, async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1) {
        return res.redirect('/admin/keuangan?error=Data transaksi tidak valid');
    }
    try {
        await ensureKeuanganTable();
        await db.query('DELETE FROM keuangan_desa WHERE id = ?', [id]);
        res.redirect('/admin/keuangan?success=Riwayat transaksi berhasil dihapus');
    } catch (err) {
        res.redirect('/admin/keuangan?error=Gagal menghapus riwayat transaksi');
    }
});

router.post('/admin/bantuan/tambah', cekAdmin, async (req, res) => {
    const nama = typeof req.body.nama === 'string' ? req.body.nama.trim() : '';
    const nik = typeof req.body.nik === 'string' ? req.body.nik.trim() : '';
    const dusun = typeof req.body.dusun === 'string' ? req.body.dusun.trim() : '';
    const kriteria = typeof req.body.kriteria === 'string' ? req.body.kriteria.trim() : '';
    const jenisBantuan = typeof req.body.jenis_bantuan === 'string' ? req.body.jenis_bantuan.trim() : '';
    const nominalRaw = String(req.body.nominal || req.body.nominal_display || '').replace(/\D/g, '');
    const nominal = Number.parseInt(nominalRaw, 10) || 0;
    const status = req.body.status === 'Tersalurkan' ? 'Tersalurkan' : 'Belum Tersalurkan';
    const catatan = typeof req.body.catatan === 'string' ? req.body.catatan.trim() : '';
    const tanggal = new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });

    if (!nama || !nik || !dusun || !kriteria || !jenisBantuan) {
        return res.redirect('/admin/bantuan-desa?error=Lengkapi data warga penerima bantuan dengan benar');
    }

    try {
        await ensureBantuanTable();
        await db.query(
            `INSERT INTO penerima_bantuan (nama, nik, dusun, kriteria, jenis_bantuan, nominal, status, catatan, tanggal)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [nama, nik, dusun, kriteria, jenisBantuan, nominal, status, catatan || null, tanggal]
        );
        res.redirect(`/admin/bantuan-desa?success=Data warga penerima bantuan (${nama}) berhasil ditambahkan`);
    } catch (err) {
        console.error('Gagal menambah penerima bantuan:', err.message);
        res.redirect('/admin/bantuan-desa?error=Gagal menyimpan data penerima bantuan');
    }
});

router.post('/admin/bantuan/:id/status', cekAdmin, async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1) {
        return res.redirect('/admin/bantuan-desa?error=Data penerima bantuan tidak valid');
    }
    const statusBaru = req.body.status === 'Tersalurkan' ? 'Tersalurkan' : 'Belum Tersalurkan';
    try {
        await ensureBantuanTable();
        await db.query('UPDATE penerima_bantuan SET status = ? WHERE id = ?', [statusBaru, id]);
        res.redirect(`/admin/bantuan-desa?success=Status bantuan berhasil diperbarui menjadi ${statusBaru}`);
    } catch (err) {
        res.redirect('/admin/bantuan-desa?error=Gagal memperbarui status bantuan');
    }
});

router.post('/admin/bantuan/:id/hapus', cekAdmin, async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1) {
        return res.redirect('/admin/bantuan-desa?error=Data penerima bantuan tidak valid');
    }
    try {
        await ensureBantuanTable();
        await db.query('DELETE FROM penerima_bantuan WHERE id = ?', [id]);
        res.redirect('/admin/bantuan-desa?success=Data penerima bantuan berhasil dihapus');
    } catch (err) {
        res.redirect('/admin/bantuan-desa?error=Gagal menghapus data penerima bantuan');
    }
});

router.post('/admin/kesehatan/tambah', cekAdmin, async (req, res) => {
    const namaLayanan = typeof req.body.nama_layanan === 'string' ? req.body.nama_layanan.trim() : '';
    const kategori = typeof req.body.kategori === 'string' ? req.body.kategori.trim() : '';
    const jadwal = typeof req.body.jadwal === 'string' ? req.body.jadwal.trim() : '';
    const lokasi = typeof req.body.lokasi === 'string' ? req.body.lokasi.trim() : '';
    const petugas = typeof req.body.petugas === 'string' ? req.body.petugas.trim() : '';
    const kontak = typeof req.body.kontak === 'string' ? req.body.kontak.trim() : '';
    const status = req.body.status === 'Nonaktif' ? 'Nonaktif' : 'Aktif';
    const keterangan = typeof req.body.keterangan === 'string' ? req.body.keterangan.trim() : '';
    const tanggal = new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });

    if (!namaLayanan || !kategori || !jadwal || !lokasi) {
        return res.redirect('/admin/layanan-kesehatan?error=Lengkapi nama layanan, kategori, jadwal, dan lokasi terlebih dahulu');
    }

    try {
        await ensureKesehatanTable();
        await db.query(
            `INSERT INTO layanan_kesehatan (nama_layanan, kategori, jadwal, lokasi, petugas, kontak, status, keterangan, tanggal)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [namaLayanan, kategori, jadwal, lokasi, petugas || null, kontak || null, status, keterangan || null, tanggal]
        );
        res.redirect(`/admin/layanan-kesehatan?success=Layanan kesehatan "${namaLayanan}" berhasil ditambahkan`);
    } catch (err) {
        console.error('Gagal menambah layanan kesehatan:', err.message);
        res.redirect('/admin/layanan-kesehatan?error=Gagal menyimpan data layanan kesehatan');
    }
});

router.post('/admin/kesehatan/:id/status', cekAdmin, async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1) {
        return res.redirect('/admin/layanan-kesehatan?error=Data layanan kesehatan tidak valid');
    }
    const statusBaru = req.body.status === 'Nonaktif' ? 'Nonaktif' : 'Aktif';
    try {
        await ensureKesehatanTable();
        await db.query('UPDATE layanan_kesehatan SET status = ? WHERE id = ?', [statusBaru, id]);
        res.redirect(`/admin/layanan-kesehatan?success=Status layanan kesehatan diperbarui menjadi ${statusBaru}`);
    } catch (err) {
        res.redirect('/admin/layanan-kesehatan?error=Gagal memperbarui status layanan kesehatan');
    }
});

router.post('/admin/kesehatan/:id/hapus', cekAdmin, async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1) {
        return res.redirect('/admin/layanan-kesehatan?error=Data layanan kesehatan tidak valid');
    }
    try {
        await ensureKesehatanTable();
        await db.query('DELETE FROM layanan_kesehatan WHERE id = ?', [id]);
        res.redirect('/admin/layanan-kesehatan?success=Data layanan kesehatan berhasil dihapus');
    } catch (err) {
        res.redirect('/admin/layanan-kesehatan?error=Gagal menghapus data layanan kesehatan');
    }
});

router.post('/admin/kependudukan', cekAdmin, async (req, res) => {
    const toInt = val => Math.max(0, Number.parseInt(val, 10) || 0);
    const dusunList = Array.isArray(req.body.dusun) ? req.body.dusun : [req.body.dusun];
    const lakiList = Array.isArray(req.body.laki_laki) ? req.body.laki_laki : [req.body.laki_laki];
    const perempuanList = Array.isArray(req.body.perempuan) ? req.body.perempuan : [req.body.perempuan];
    const kkList = Array.isArray(req.body.kk) ? req.body.kk : [req.body.kk];
    const balitaList = Array.isArray(req.body.balita) ? req.body.balita : [req.body.balita];
    const remajaList = Array.isArray(req.body.anak_remaja) ? req.body.anak_remaja : [req.body.anak_remaja];
    const dewasaList = Array.isArray(req.body.dewasa) ? req.body.dewasa : [req.body.dewasa];
    const lansiaList = Array.isArray(req.body.lansia) ? req.body.lansia : [req.body.lansia];

    try {
        await ensureDefaultKependudukan();
        for (let i = 0; i < dusunList.length; i++) {
            const namaDusun = (dusunList[i] || '').trim();
            if (!namaDusun) continue;
            const laki = toInt(lakiList[i]);
            const perempuan = toInt(perempuanList[i]);
            const kk = toInt(kkList[i]);
            const balita = toInt(balitaList[i]);
            const remaja = toInt(remajaList[i]);
            const dewasa = toInt(dewasaList[i]);
            const lansia = toInt(lansiaList[i]);

            await db.query(
                `INSERT INTO kependudukan (dusun, laki_laki, perempuan, kk, balita, anak_remaja, dewasa, lansia)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                 ON DUPLICATE KEY UPDATE
                    laki_laki = VALUES(laki_laki),
                    perempuan = VALUES(perempuan),
                    kk = VALUES(kk),
                    balita = VALUES(balita),
                    anak_remaja = VALUES(anak_remaja),
                    dewasa = VALUES(dewasa),
                    lansia = VALUES(lansia)`,
                [namaDusun, laki, perempuan, kk, balita, remaja, dewasa, lansia]
            );
        }
        await syncTotalPopulasi(db, true);
        res.redirect('/admin/kependudukan?success=Data statistik kependudukan berhasil diperbarui');
    } catch (err) {
        console.error('Gagal menyimpan kependudukan:', err.message);
        res.redirect('/admin/kependudukan?error=Gagal menyimpan data kependudukan');
    }
});

router.post('/admin/surat-pengantar/:id/status', cekAdmin, async (req, res) => {
    const { id } = req.params;
    const { action, alasanPenolakan } = req.body;
    const penandatangan = infoDesa.kepalaDesa || 'Kepala Desa';
    let status = 'Menunggu';

    if (action === 'konfirmasi') {
        status = 'Disetujui';
    } else if (action === 'tolak') {
        status = 'Ditolak';
    } else {
        return res.redirect('/admin/surat-pengantar');
    }

    try {
        await ensureSuratPengantarTable();
        const [rows] = await db.query('SELECT status, alasan_penolakan FROM surat_pengantar WHERE id = ?', [id]);
        if (rows.length === 0) {
            return res.redirect('/admin/surat-pengantar');
        }

        const surat = rows[0];
        if (surat.status === 'Ditolak' && surat.alasan_penolakan) {
            return res.redirect('/admin/surat-pengantar');
        }

        if (action === 'tolak') {
            await db.query(
                'UPDATE surat_pengantar SET status = ?, alasan_penolakan = ?, ttd_admin = NULL, penandatangan = NULL WHERE id = ?',
                [status, alasanPenolakan || null, id]
            );
            return res.redirect('/admin/surat-pengantar?success=' + encodeURIComponent('Permohonan surat pengantar telah ditolak'));
        }

        await syncPengaturanDesa();
        await db.query(
            'UPDATE surat_pengantar SET status = ?, alasan_penolakan = NULL, ttd_admin = ?, penandatangan = ? WHERE id = ?',
            [status, infoDesa.ttdKepalaDesa || null, infoDesa.kepalaDesa || penandatangan, id]
        );
        return res.redirect('/admin/surat-pengantar?success=' + encodeURIComponent('Surat berhasil di-ACC dan otomatis dilengkapi tanda tangan resmi di PDF'));
    } catch (err) {
        console.error('Gagal memperbarui status surat:', err.message);
        return res.redirect('/admin/surat-pengantar?error=' + encodeURIComponent('Gagal memperbarui status surat'));
    }
});

router.post('/admin/surat-pengantar/hapus-selesai', cekAdmin, async (req, res) => {
    try {
        await db.query("DELETE FROM surat_pengantar WHERE status IN ('Disetujui', 'Ditolak')");
        res.redirect('/admin/surat-pengantar?success=Seluruh riwayat surat yang sudah diproses berhasil dihapus');
    } catch (err) {
        res.redirect('/admin/surat-pengantar?error=Gagal menghapus riwayat surat pengantar');
    }
});

router.post('/admin/surat-pengantar/:id/hapus', cekAdmin, async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1) {
        return res.redirect('/admin/surat-pengantar?error=Data surat tidak valid');
    }
    try {
        await db.query('DELETE FROM surat_pengantar WHERE id = ?', [id]);
        res.redirect('/admin/surat-pengantar?success=Riwayat surat pengantar berhasil dihapus');
    } catch (err) {
        res.redirect('/admin/surat-pengantar?error=Gagal menghapus riwayat surat pengantar');
    }
});

router.post('/admin/tambah-berita', cekAdmin, upload.single('fotoBerita'), async (req, res) => {
    const { judul, ringkasan } = req.body;
    const tanggalHariIni = new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });

    try {
        const foto = await saveUploadedImage(req.file, 'berita');
        if (foto) {
            await db.query('INSERT INTO berita (judul, tanggal, ringkasan, foto) VALUES (?, ?, ?, ?)', [judul, tanggalHariIni, ringkasan, foto]);
        } else {
            await db.query('INSERT INTO berita (judul, tanggal, ringkasan) VALUES (?, ?, ?)', [judul, tanggalHariIni, ringkasan]);
        }
        res.redirect('/admin/daftar-berita?success=Berita baru berhasil diterbitkan');
    } catch (err) {
        console.error('Gagal menambah berita:', err.message);
        if (req.file && err.code === 'ER_BAD_FIELD_ERROR') {
            try {
                await db.query('INSERT INTO berita (judul, tanggal, ringkasan) VALUES (?, ?, ?)', [judul, tanggalHariIni, ringkasan]);
                return res.redirect('/admin/daftar-berita?success=Berita baru berhasil diterbitkan');
            } catch (innerErr) {}
        }
        res.redirect('/admin/terbitkan-berita?error=Gagal menambah berita');
    }
});

router.post('/admin/upload-galeri-file', cekAdmin, (req, res, next) => {
    galleryMemoryUpload.single('fotoGaleri')(req, res, err => {
        if (!err) return next();
        const status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
        res.status(status).json({
            error: status === 413 ? 'Ukuran setiap foto maksimal 3 MB' : err.message
        });
    });
}, async (req, res) => {
    if (!req.file) return res.status(400).json({ error: 'Pilih foto dokumentasi terlebih dahulu' });

    try {
        const extension = galleryImageTypes[req.file.mimetype];
        const blob = await putBlob(`galeri/${crypto.randomUUID()}.${extension}`, req.file.buffer, {
            access: 'public',
            contentType: req.file.mimetype
        });
        res.status(201).json({ url: blob.url });
    } catch (err) {
        console.error('Gagal mengunggah foto ke Vercel Blob:', err.message);
        res.status(503).json({
            error: 'Penyimpanan galeri belum siap. Hubungkan Vercel Blob ke project terlebih dahulu.'
        });
    }
});

router.post('/admin/tambah-galeri-remote', cekAdmin, async (req, res) => {
    const judul = typeof req.body.judul === 'string' ? req.body.judul.trim() : '';
    const deskripsi = typeof req.body.deskripsi === 'string' ? req.body.deskripsi.trim() : '';
    const urls = parseGalleryBlobUrls(req.body.fotoUrls);

    if (!judul || judul.length > 255 || !urls) {
        return res.status(400).json({ error: 'Data dokumentasi galeri tidak valid' });
    }

    const tanggal = new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
    const values = urls.map(url => [judul, tanggal, deskripsi || null, url]);

    try {
        await db.query('INSERT INTO galeri (judul, tanggal, deskripsi, foto) VALUES ?', [values]);
        res.json({ redirect: '/admin/kelola-galeri?success=Dokumentasi berhasil ditambahkan ke galeri' });
    } catch (err) {
        console.error('Gagal menyimpan dokumentasi galeri:', err.message);
        res.status(500).json({ error: 'Gagal menyimpan dokumentasi galeri' });
    }
});

router.post('/admin/hapus-upload-galeri-temp', cekAdmin, async (req, res) => {
    const urls = parseGalleryBlobUrls(req.body.fotoUrls);
    if (!urls) return res.status(400).json({ error: 'Daftar foto galeri tidak valid' });

    try {
        await delBlob(urls);
        res.sendStatus(204);
    } catch (err) {
        console.error('Gagal membersihkan unggahan galeri sementara:', err.message);
        res.status(502).json({ error: 'Gagal membersihkan foto galeri sementara' });
    }
});

router.post('/admin/tambah-galeri', cekAdmin, (req, res, next) => {
    if (process.env.VERCEL === '1') {
        return res.redirect('/admin/kelola-galeri?error=Aktifkan JavaScript untuk mengunggah foto galeri');
    }
    galleryDiskUpload.array('fotoGaleri', 10)(req, res, err => {
        if (err) {
            console.error('Gagal menerima unggahan galeri:', err.message);
            return res.redirect('/admin/kelola-galeri?error=Gagal menerima foto galeri');
        }
        next();
    });
}, async (req, res) => {
    const judul = typeof req.body.judul === 'string' ? req.body.judul.trim() : '';
    const deskripsi = typeof req.body.deskripsi === 'string' ? req.body.deskripsi.trim() : '';
    const files = Array.isArray(req.files) ? req.files : [];

    if (!judul || judul.length > 255 || files.length === 0) {
        await cleanupGalleryUploads(files);
        return res.redirect('/admin/kelola-galeri?error=Lengkapi judul dan pilih foto galeri');
    }

    const tanggal = new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
    const values = files.map(file => [judul, tanggal, deskripsi || null, `uploads/${file.filename}`]);

    try {
        await db.query('INSERT INTO galeri (judul, tanggal, deskripsi, foto) VALUES ?', [values]);
        res.redirect('/admin/kelola-galeri?success=Dokumentasi berhasil ditambahkan ke galeri');
    } catch (err) {
        console.error('Gagal menyimpan dokumentasi galeri:', err.message);
        await cleanupGalleryUploads(files);
        res.redirect('/admin/kelola-galeri?error=Gagal menyimpan dokumentasi galeri');
    }
});

router.post('/admin/hapus-galeri/:id', cekAdmin, async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1) {
        return res.redirect('/admin/kelola-galeri?error=Dokumentasi galeri tidak valid');
    }

    try {
        const [rows] = await db.query('SELECT foto FROM galeri WHERE id = ?', [id]);
        if (rows.length === 0) return res.redirect('/admin/kelola-galeri?error=Dokumentasi galeri tidak ditemukan');

        await db.query('DELETE FROM galeri WHERE id = ?', [id]);
        if (isGalleryBlobUrl(rows[0].foto)) {
            await delBlob(rows[0].foto);
        } else if (process.env.VERCEL !== '1') {
            const filename = path.basename(rows[0].foto || '');
            if (filename) {
                try {
                    await fs.unlink(path.join(process.cwd(), 'public', 'uploads', filename));
                } catch (err) {
                    if (err.code !== 'ENOENT') {
                        console.error('Gagal menghapus file dokumentasi galeri:', err.message);
                        return res.redirect('/admin/kelola-galeri?error=Dokumentasi dihapus, tetapi file gagal dibersihkan');
                    }
                }
            }
        }
        res.redirect('/admin/kelola-galeri?success=Dokumentasi galeri berhasil dihapus');
    } catch (err) {
        console.error('Gagal menghapus dokumentasi galeri:', err.message);
        res.redirect('/admin/kelola-galeri?error=Gagal menghapus dokumentasi galeri');
    }
});

router.get('/admin/edit-berita/:id', cekAdmin, async (req, res) => {
    const id = req.params.id;
    try {
        const [rows] = await db.query('SELECT * FROM berita WHERE id = ?', [id]);
        if (rows.length > 0) {
            res.render('admin/edit-berita', { user: req.session.user, berita: rows[0], id });
        } else {
            res.redirect('/admin/daftar-berita');
        }
    } catch (err) {
        res.redirect('/admin/daftar-berita');
    }
});

router.post('/admin/edit-berita/:id', cekAdmin, upload.single('fotoBerita'), async (req, res) => {
    const id = req.params.id;
    const { judul, ringkasan } = req.body;
    try {
        const foto = await saveUploadedImage(req.file, 'berita');
        if (foto) {
            await db.query('UPDATE berita SET judul = ?, ringkasan = ?, foto = ? WHERE id = ?', [judul, ringkasan, foto, id]);
        } else {
            await db.query('UPDATE berita SET judul = ?, ringkasan = ? WHERE id = ?', [judul, ringkasan, id]);
        }
        res.redirect('/admin/daftar-berita?success=Berita berhasil diperbarui');
    } catch (err) {
        console.error('Gagal memperbarui berita:', err.message);
        if (req.file && err.code === 'ER_BAD_FIELD_ERROR') {
            try {
                await db.query('UPDATE berita SET judul = ?, ringkasan = ? WHERE id = ?', [judul, ringkasan, id]);
                return res.redirect('/admin/daftar-berita?success=Berita berhasil diperbarui');
            } catch (innerErr) {}
        }
        res.redirect('/admin/daftar-berita?error=Gagal memperbarui berita');
    }
});

router.post('/admin/hapus-berita/:id', cekAdmin, async (req, res) => {
    const id = req.params.id;
    try {
        const [rows] = await db.query('SELECT foto FROM berita WHERE id = ?', [id]);
        await db.query('DELETE FROM berita WHERE id = ?', [id]);
        if (rows.length > 0 && isGalleryBlobUrl(rows[0].foto)) {
            await delBlob(rows[0].foto).catch(() => {});
        }
        res.redirect('/admin/daftar-berita?success=Berita berhasil dihapus');
    } catch (err) {
        res.redirect('/admin/daftar-berita?error=Gagal menghapus berita');
    }
});

// --- PENGATURAN WEBSITE & AKUN ADMIN ---
router.post('/admin/pengaturan/desa', cekAdmin, async (req, res) => {
    const clean = val => (typeof val === 'string' ? val.trim() : '');
    const nama = clean(req.body.nama);
    const kepalaDesa = clean(req.body.kepala_desa);
    const alamat = clean(req.body.alamat);
    const email = clean(req.body.email);
    const telepon = clean(req.body.telepon);
    const jamKerja = clean(req.body.jam_kerja);
    const visi = clean(req.body.visi);
    const deskripsiWilayah = clean(req.body.deskripsi_wilayah);

    if (!nama || !kepalaDesa || !alamat || !email) {
        return res.redirect('/admin/pengaturan?error=' + encodeURIComponent('Nama desa, kepala desa, alamat, dan email wajib diisi'));
    }

    try {
        await ensurePengaturanTable();
        await db.query(
            `UPDATE pengaturan_desa
             SET nama = ?, kepala_desa = ?, alamat = ?, email = ?, telepon = ?, jam_kerja = ?, visi = ?, deskripsi_wilayah = ?
             WHERE id = 1`,
            [nama, kepalaDesa, alamat, email, telepon || '-', jamKerja || '-', visi || infoDesa.visi, deskripsiWilayah || infoDesa.wilayah.deskripsi]
        );
        await syncPengaturanDesa(db, true);
        return res.redirect('/admin/pengaturan?success=' + encodeURIComponent('Pengaturan profil & identitas desa berhasil diperbarui'));
    } catch (err) {
        console.error('Gagal menyimpan pengaturan desa:', err.message);
        return res.redirect('/admin/pengaturan?error=' + encodeURIComponent('Gagal menyimpan pengaturan desa'));
    }
});

router.post('/admin/pengaturan/ttd', cekAdmin, async (req, res) => {
    const ttdData = typeof req.body.ttd_kepala_desa === 'string' ? req.body.ttd_kepala_desa.trim() : '';
    const validDataUrl = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=\r\n]+$/.test(ttdData);
    if (!validDataUrl || ttdData.length < 120) {
        return res.redirect('/admin/pengaturan?tab=ttd&error=' + encodeURIComponent('Silakan goreskan atau unggah gambar tanda tangan Kepala Desa terlebih dahulu'));
    }

    try {
        await ensurePengaturanTable();
        await db.query('UPDATE pengaturan_desa SET ttd_kepala_desa = ? WHERE id = 1', [ttdData]);
        await syncPengaturanDesa(db, true);
        return res.redirect('/admin/pengaturan?tab=ttd&success=' + encodeURIComponent('Bentuk tanda tangan resmi Kepala Desa berhasil diperbarui'));
    } catch (err) {
        console.error('Gagal menyimpan tanda tangan Kepala Desa:', err.message);
        return res.redirect('/admin/pengaturan?tab=ttd&error=' + encodeURIComponent('Gagal menyimpan tanda tangan Kepala Desa'));
    }
});

router.post('/admin/pengaturan/ttd/reset', cekAdmin, async (req, res) => {
    try {
        await ensurePengaturanTable();
        await db.query('UPDATE pengaturan_desa SET ttd_kepala_desa = NULL WHERE id = 1');
        await syncPengaturanDesa(db, true);
        return res.redirect('/admin/pengaturan?tab=ttd&success=' + encodeURIComponent('Tanda tangan Kepala Desa dikembalikan ke bentuk default sistem'));
    } catch (err) {
        return res.redirect('/admin/pengaturan?tab=ttd&error=' + encodeURIComponent('Gagal mereset tanda tangan Kepala Desa'));
    }
});

router.post('/admin/pengaturan/password', cekAdmin, async (req, res) => {
    const currentPassword = typeof req.body.current_password === 'string' ? req.body.current_password : '';
    const newPassword = typeof req.body.new_password === 'string' ? req.body.new_password : '';
    const confirmPassword = typeof req.body.confirm_password === 'string' ? req.body.confirm_password : '';

    if (!currentPassword || newPassword.length < 4) {
        return res.redirect('/admin/pengaturan?tab=keamanan&error=' + encodeURIComponent('Password saat ini wajib diisi dan password baru minimal 4 karakter'));
    }
    if (newPassword !== confirmPassword) {
        return res.redirect('/admin/pengaturan?tab=keamanan&error=' + encodeURIComponent('Konfirmasi password baru tidak cocok'));
    }

    try {
        await ensureUsersTable();
        const [rows] = await db.query('SELECT id, password FROM users WHERE username = ? LIMIT 1', [req.session.user.username]);
        if (rows.length === 0 || !verifyPassword(currentPassword, rows[0].password)) {
            return res.redirect('/admin/pengaturan?tab=keamanan&error=' + encodeURIComponent('Password saat ini yang Anda masukkan salah'));
        }
        await db.query('UPDATE users SET password = ? WHERE id = ?', [hashPassword(newPassword), rows[0].id]);
        return res.redirect('/admin/pengaturan?tab=keamanan&success=' + encodeURIComponent('Password akun admin berhasil diperbarui & terenkripsi'));
    } catch (err) {
        console.error('Gagal mengubah password admin:', err.message);
        return res.redirect('/admin/pengaturan?tab=keamanan&error=' + encodeURIComponent('Gagal memperbarui password'));
    }
});

router.post('/admin/pengaturan/users/:id/role', cekAdmin, async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1) {
        return res.redirect('/admin/pengaturan?tab=akun&error=' + encodeURIComponent('Akun tidak valid'));
    }
    const roleBaru = req.body.role === 'admin' ? 'admin' : 'user';
    try {
        await ensureUsersTable();
        const [rows] = await db.query('SELECT id, username FROM users WHERE id = ? LIMIT 1', [id]);
        if (rows.length === 0) return res.redirect('/admin/pengaturan?tab=akun&error=' + encodeURIComponent('Akun tidak ditemukan'));
        if (rows[0].username === req.session.user.username && roleBaru !== 'admin') {
            return res.redirect('/admin/pengaturan?tab=akun&error=' + encodeURIComponent('Anda tidak dapat menurunkan hak akses akun Anda sendiri'));
        }
        await db.query('UPDATE users SET role = ? WHERE id = ?', [roleBaru, id]);
        return res.redirect('/admin/pengaturan?tab=akun&success=' + encodeURIComponent(`Hak akses akun "${rows[0].username}" diubah menjadi ${roleBaru === 'admin' ? 'Admin' : 'Warga'}`));
    } catch (err) {
        return res.redirect('/admin/pengaturan?tab=akun&error=' + encodeURIComponent('Gagal mengubah hak akses akun'));
    }
});

router.post('/admin/pengaturan/users/:id/hapus', cekAdmin, async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1) {
        return res.redirect('/admin/pengaturan?tab=akun&error=' + encodeURIComponent('Akun tidak valid'));
    }
    try {
        await ensureUsersTable();
        const [rows] = await db.query('SELECT id, username FROM users WHERE id = ? LIMIT 1', [id]);
        if (rows.length === 0) return res.redirect('/admin/pengaturan?tab=akun&error=' + encodeURIComponent('Akun tidak ditemukan'));
        if (rows[0].username === req.session.user.username) {
            return res.redirect('/admin/pengaturan?tab=akun&error=' + encodeURIComponent('Anda tidak dapat menghapus akun yang sedang digunakan'));
        }
        await db.query('DELETE FROM users WHERE id = ?', [id]);
        return res.redirect('/admin/pengaturan?tab=akun&success=' + encodeURIComponent(`Akun "${rows[0].username}" berhasil dihapus`));
    } catch (err) {
        return res.redirect('/admin/pengaturan?tab=akun&error=' + encodeURIComponent('Gagal menghapus akun pengguna'));
    }
});

module.exports = router;
