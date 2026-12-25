// Konfigurasi koneksi MySQL / TiDB Cloud & inisialisasi tabel otomatis
const mysql = require('mysql2/promise');
const { infoDesa, defaultKependudukan } = require('./desa');
const { isPasswordHashed, hashPassword } = require('../middlewares/auth');

const dbHost = process.env.DB_HOST || 'localhost';
const isLocalDb = dbHost === 'localhost' || dbHost === '127.0.0.1';

const dbConfig = {
    host: dbHost,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'web_desa',
    port: process.env.DB_PORT ? Number(process.env.DB_PORT) : 3306,
    connectTimeout: 8000,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
};

if (!isLocalDb) {
    dbConfig.ssl = {
        rejectUnauthorized: true
    };
}

const db = mysql.createPool(dbConfig);

let pengaturanReady = false;
let lastPengaturanSyncAt = 0;

async function ensurePengaturanTable(conn = db) {
    if (pengaturanReady && conn === db) return;
    await conn.query(`
        CREATE TABLE IF NOT EXISTS pengaturan_desa (
            id INT PRIMARY KEY,
            nama VARCHAR(150) NOT NULL,
            kepala_desa VARCHAR(150) NOT NULL,
            alamat VARCHAR(255) NOT NULL,
            email VARCHAR(150) NOT NULL,
            telepon VARCHAR(60) NOT NULL,
            jam_kerja VARCHAR(120) NOT NULL,
            visi TEXT,
            deskripsi_wilayah TEXT,
            ttd_kepala_desa MEDIUMTEXT
        )
    `);
    const [cols] = await conn.query("SHOW COLUMNS FROM pengaturan_desa LIKE 'ttd_kepala_desa'");
    if (cols.length === 0) {
        await conn.query('ALTER TABLE pengaturan_desa ADD COLUMN ttd_kepala_desa MEDIUMTEXT NULL AFTER deskripsi_wilayah');
    }
    const [rows] = await conn.query('SELECT id FROM pengaturan_desa WHERE id = 1 LIMIT 1');
    if (rows.length === 0) {
        await conn.query(
            `INSERT INTO pengaturan_desa (id, nama, kepala_desa, alamat, email, telepon, jam_kerja, visi, deskripsi_wilayah)
             VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                infoDesa.nama,
                infoDesa.kepalaDesa,
                infoDesa.alamat,
                infoDesa.email,
                infoDesa.telepon,
                infoDesa.jamKerja,
                infoDesa.visi,
                infoDesa.wilayah.deskripsi
            ]
        );
    }
    pengaturanReady = true;
}

async function syncPengaturanDesa(conn = db, force = false) {
    const now = Date.now();
    if (!force && conn === db && now - lastPengaturanSyncAt < 30000 && pengaturanReady) {
        return infoDesa;
    }
    try {
        await ensurePengaturanTable(conn);
        const [rows] = await conn.query('SELECT * FROM pengaturan_desa WHERE id = 1 LIMIT 1');
        if (rows.length > 0) {
            const cfg = rows[0];
            if (cfg.nama) infoDesa.nama = cfg.nama;
            if (cfg.kepala_desa) infoDesa.kepalaDesa = cfg.kepala_desa;
            if (cfg.alamat) infoDesa.alamat = cfg.alamat;
            if (cfg.email) infoDesa.email = cfg.email;
            if (cfg.telepon) infoDesa.telepon = cfg.telepon;
            if (cfg.jam_kerja) infoDesa.jamKerja = cfg.jam_kerja;
            if (cfg.visi) infoDesa.visi = cfg.visi;
            if (cfg.deskripsi_wilayah) infoDesa.wilayah.deskripsi = cfg.deskripsi_wilayah;
            infoDesa.ttdKepalaDesa = cfg.ttd_kepala_desa || null;
            lastPengaturanSyncAt = now;
        }
    } catch (err) {}
    return infoDesa;
}

let usersTableReady = false;

async function ensureUsersTable(conn = db) {
    if (usersTableReady && conn === db) return;
    await conn.query(`
        CREATE TABLE IF NOT EXISTS users (
            id INT AUTO_INCREMENT PRIMARY KEY,
            username VARCHAR(100) NOT NULL UNIQUE,
            password VARCHAR(255) NOT NULL,
            role VARCHAR(50) NOT NULL DEFAULT 'user'
        )
    `);
    const [[{ totalUsers }]] = await conn.query('SELECT COUNT(*) AS totalUsers FROM users');
    if (Number(totalUsers) === 0) {
        await conn.query(
            'INSERT INTO users (username, password, role) VALUES (?, ?, ?)',
            ['admin', hashPassword('admin'), 'admin']
        );
    } else {
        const [allUsers] = await conn.query('SELECT id, password FROM users');
        for (const u of allUsers) {
            if (u.password && !isPasswordHashed(u.password)) {
                await conn.query('UPDATE users SET password = ? WHERE id = ?', [hashPassword(u.password), u.id]);
            }
        }
    }
    usersTableReady = true;
}

async function ensureSuratPengantarTable(conn = db) {
    await conn.query(`
        CREATE TABLE IF NOT EXISTS surat_pengantar (
            id INT AUTO_INCREMENT PRIMARY KEY,
            username VARCHAR(100),
            nama VARCHAR(100),
            nik VARCHAR(50),
            no_kk VARCHAR(50),
            ttl VARCHAR(120),
            jenis_kelamin VARCHAR(30),
            pekerjaan VARCHAR(100),
            dusun VARCHAR(100),
            rt_rw VARCHAR(30),
            keperluan VARCHAR(150),
            tujuan_surat VARCHAR(255),
            alamat TEXT,
            no_hp VARCHAR(50),
            catatan TEXT,
            alasan_penolakan TEXT,
            ttd_admin MEDIUMTEXT,
            penandatangan VARCHAR(120),
            status VARCHAR(50),
            tanggal VARCHAR(100)
        )
    `);

    const extraColumns = [
        ['username', 'VARCHAR(100) NULL AFTER id'],
        ['no_kk', 'VARCHAR(50) NULL AFTER nik'],
        ['ttl', 'VARCHAR(120) NULL AFTER no_kk'],
        ['jenis_kelamin', 'VARCHAR(30) NULL AFTER ttl'],
        ['pekerjaan', 'VARCHAR(100) NULL AFTER jenis_kelamin'],
        ['dusun', 'VARCHAR(100) NULL AFTER pekerjaan'],
        ['rt_rw', 'VARCHAR(30) NULL AFTER dusun'],
        ['tujuan_surat', 'VARCHAR(255) NULL AFTER keperluan'],
        ['ttd_admin', 'MEDIUMTEXT NULL AFTER alasan_penolakan'],
        ['penandatangan', 'VARCHAR(120) NULL AFTER ttd_admin']
    ];

    const [existingCols] = await conn.query('SHOW COLUMNS FROM surat_pengantar');
    const colNames = new Set(existingCols.map(c => c.Field));
    for (const [colName, colDef] of extraColumns) {
        if (!colNames.has(colName)) {
            await conn.query(`ALTER TABLE surat_pengantar ADD COLUMN ${colName} ${colDef}`);
        }
    }

    // Backfill riwayat surat lama yang belum punya username agar tetap muncul di dashboard warga
    await conn.query(`
        UPDATE surat_pengantar s
        JOIN users u ON s.nama = u.username OR s.nama LIKE CONCAT(u.username, ' %')
        SET s.username = u.username
        WHERE s.username IS NULL OR s.username = ''
    `);
}

async function ensureKependudukanTable(conn = db) {
    await conn.query(`
        CREATE TABLE IF NOT EXISTS kependudukan (
            id INT AUTO_INCREMENT PRIMARY KEY,
            dusun VARCHAR(100) NOT NULL UNIQUE,
            laki_laki INT NOT NULL DEFAULT 0,
            perempuan INT NOT NULL DEFAULT 0,
            kk INT NOT NULL DEFAULT 0,
            balita INT NOT NULL DEFAULT 0,
            anak_remaja INT NOT NULL DEFAULT 0,
            dewasa INT NOT NULL DEFAULT 0,
            lansia INT NOT NULL DEFAULT 0
        )
    `);
}

let kependudukanReady = false;
let lastPopulasiSyncAt = 0;

async function ensureDefaultKependudukan(conn = db) {
    if (kependudukanReady && conn === db) return;
    try {
        await ensureKependudukanTable(conn);
        // Bersihkan nama dusun contoh lama (Karang, Mulyo, Makmur) bila masih ada di database
        await conn.query("DELETE FROM kependudukan WHERE dusun IN ('Dusun Karang', 'Dusun Mulyo', 'Dusun Makmur')");
        const [[{ total }]] = await conn.query('SELECT COUNT(*) AS total FROM kependudukan');
        if (Number(total) === 0) {
            const values = defaultKependudukan.map(d => [
                d.dusun, d.laki_laki, d.perempuan, d.kk, d.balita, d.anak_remaja, d.dewasa, d.lansia
            ]);
            await conn.query(
                'INSERT INTO kependudukan (dusun, laki_laki, perempuan, kk, balita, anak_remaja, dewasa, lansia) VALUES ?',
                [values]
            );
        }
        kependudukanReady = true;
    } catch (err) {
        console.error('Gagal menyiapkan data awal kependudukan:', err.message);
    }
}

async function ensureKeuanganTable(conn = db) {
    await conn.query(`
        CREATE TABLE IF NOT EXISTS keuangan_desa (
            id INT AUTO_INCREMENT PRIMARY KEY,
            tipe ENUM('masuk', 'keluar') NOT NULL,
            kategori VARCHAR(100) NOT NULL,
            keterangan VARCHAR(255) NOT NULL,
            nominal BIGINT NOT NULL DEFAULT 0,
            tanggal VARCHAR(100) NOT NULL
        )
    `);
}

async function ensureBantuanTable(conn = db) {
    await conn.query(`
        CREATE TABLE IF NOT EXISTS penerima_bantuan (
            id INT AUTO_INCREMENT PRIMARY KEY,
            nama VARCHAR(120) NOT NULL,
            nik VARCHAR(50) NOT NULL,
            dusun VARCHAR(100) NOT NULL,
            kriteria VARCHAR(100) NOT NULL,
            jenis_bantuan VARCHAR(120) NOT NULL,
            nominal BIGINT NOT NULL DEFAULT 0,
            status VARCHAR(50) NOT NULL DEFAULT 'Belum Tersalurkan',
            catatan TEXT,
            tanggal VARCHAR(100) NOT NULL
        )
    `);
}

async function ensureKesehatanTable(conn = db) {
    await conn.query(`
        CREATE TABLE IF NOT EXISTS layanan_kesehatan (
            id INT AUTO_INCREMENT PRIMARY KEY,
            nama_layanan VARCHAR(150) NOT NULL,
            kategori VARCHAR(80) NOT NULL,
            jadwal VARCHAR(140) NOT NULL,
            lokasi VARCHAR(150) NOT NULL,
            petugas VARCHAR(120),
            kontak VARCHAR(50),
            status VARCHAR(40) NOT NULL DEFAULT 'Aktif',
            keterangan TEXT,
            tanggal VARCHAR(100) NOT NULL
        )
    `);
    await conn.query("UPDATE layanan_kesehatan SET lokasi = REPLACE(lokasi, 'Desa Sukamakmur', 'Desa Cendana Putih 2') WHERE lokasi LIKE '%Desa Sukamakmur%'");
    await conn.query("UPDATE layanan_kesehatan SET lokasi = REPLACE(lokasi, 'Dusun Karang', 'Dusun Balisari') WHERE lokasi LIKE '%Dusun Karang%'");
    await conn.query("UPDATE layanan_kesehatan SET lokasi = REPLACE(lokasi, 'Dusun Mulyo', 'Dusun Kapidi') WHERE lokasi LIKE '%Dusun Mulyo%'");
    const [rows] = await conn.query('SELECT COUNT(*) AS total FROM layanan_kesehatan');
    if (rows[0].total === 0) {
        const tanggal = new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
        const defaults = [
            ['Posyandu Balita & Ibu Hamil', 'Posyandu', 'Setiap Rabu pekan ke-2, 08.00 – 11.30 WIB', 'Balai Dusun Balisari', 'Bidan Siti Rahma', '081298765432', 'Aktif', 'Penimbangan balita, pemberian vitamin A, pemeriksaan kehamilan, dan penyuluhan gizi.', tanggal],
            ['Layanan Ambulans Desa 24 Jam', 'Ambulans Desa', 'Siaga 24 Jam (Senin – Minggu)', 'Kantor Desa Cendana Putih 2', 'Tim Siaga Kesehatan Desa', '081298765432', 'Aktif', 'Layanan rujukan darurat ke Puskesmas atau RS terdekat secara gratis bagi warga desa.', tanggal],
            ['Posbindu & Posyandu Lansia', 'Pemeriksaan Umum', 'Setiap Jumat pekan ke-1, 08.00 – 11.00 WIB', 'Balai Dusun Kapidi', 'dr. Hendra Wijaya & Kader', '085712345678', 'Aktif', 'Cek tekanan darah, gula darah, kolesterol, dan senam lansia bersama.', tanggal]
        ];
        for (const item of defaults) {
            await conn.query(
                `INSERT INTO layanan_kesehatan (nama_layanan, kategori, jadwal, lokasi, petugas, kontak, status, keterangan, tanggal)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                item
            );
        }
    }
}

async function syncTotalPopulasi(conn = db, force = false) {
    const now = Date.now();
    if (!force && conn === db && now - lastPopulasiSyncAt < 30000 && Array.isArray(infoDesa.kependudukan)) {
        return infoDesa.kependudukan;
    }
    try {
        await ensureDefaultKependudukan(conn);
        const [rows] = await conn.query('SELECT * FROM kependudukan ORDER BY id ASC');
        if (rows.length > 0) {
            const totalLaki = rows.reduce((sum, r) => sum + (Number(r.laki_laki) || 0), 0);
            const totalPerempuan = rows.reduce((sum, r) => sum + (Number(r.perempuan) || 0), 0);
            const totalKK = rows.reduce((sum, r) => sum + (Number(r.kk) || 0), 0);
            const totalJiwa = totalLaki + totalPerempuan;

            infoDesa.populasi = totalJiwa.toLocaleString('id-ID');
            infoDesa.totalLaki = totalLaki.toLocaleString('id-ID');
            infoDesa.totalPerempuan = totalPerempuan.toLocaleString('id-ID');
            infoDesa.totalKK = totalKK.toLocaleString('id-ID');
            infoDesa.kependudukan = rows;
            infoDesa.wilayah.dusun = rows.map(r => r.dusun);
            lastPopulasiSyncAt = now;
            return rows;
        }
    } catch (err) {}
    return defaultKependudukan;
}

async function verifyDatabaseConnection() {
    try {
        const connection = await db.getConnection();
        await connection.ping();

        await connection.query(`
            CREATE TABLE IF NOT EXISTS laporan (
                id INT AUTO_INCREMENT PRIMARY KEY,
                nama VARCHAR(100),
                tipe VARCHAR(50),
                isi TEXT,
                status VARCHAR(50),
                tanggal VARCHAR(100),
                foto VARCHAR(255)
            )
        `);
        await ensureSuratPengantarTable(connection);
        await connection.query(`
            CREATE TABLE IF NOT EXISTS berita (
                id INT AUTO_INCREMENT PRIMARY KEY,
                judul VARCHAR(255),
                tanggal VARCHAR(100),
                ringkasan TEXT,
                foto VARCHAR(255)
            )
        `);
        await connection.query(`
            CREATE TABLE IF NOT EXISTS galeri (
                id INT AUTO_INCREMENT PRIMARY KEY,
                judul VARCHAR(255) NOT NULL,
                tanggal VARCHAR(100) NOT NULL,
                deskripsi TEXT,
                foto VARCHAR(255) NOT NULL
            )
        `);
        await ensureUsersTable(connection);

        await ensurePengaturanTable(connection);
        await syncPengaturanDesa(connection, true);
        await ensureDefaultKependudukan(connection);
        await ensureKeuanganTable(connection);
        await ensureBantuanTable(connection);
        await ensureKesehatanTable(connection);
        await syncTotalPopulasi(connection);

        connection.release();
        console.log(`Database MySQL terhubung: ${process.env.DB_NAME || 'web_desa'}`);
    } catch (err) {
        console.error('Gagal terhubung ke database MySQL:', err.code || err.message);
    }
}

module.exports = {
    db,
    ensurePengaturanTable,
    syncPengaturanDesa,
    ensureUsersTable,
    ensureSuratPengantarTable,
    ensureKependudukanTable,
    ensureDefaultKependudukan,
    ensureKeuanganTable,
    ensureBantuanTable,
    ensureKesehatanTable,
    syncTotalPopulasi,
    verifyDatabaseConnection
};
