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

async function ensureDefaultKependudukan(conn = db) {
    try {
        await ensureKependudukanTable(conn);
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
    const [rows] = await conn.query('SELECT COUNT(*) AS total FROM layanan_kesehatan');
    if (rows[0].total === 0) {
        const tanggal = new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
        const defaults = [
            ['Posyandu Balita & Ibu Hamil', 'Posyandu', 'Setiap Rabu pekan ke-2, 08.00 – 11.30 WIB', 'Balai Dusun Karang', 'Bidan Siti Rahma', '081298765432', 'Aktif', 'Penimbangan balita, pemberian vitamin A, pemeriksaan kehamilan, dan penyuluhan gizi.', tanggal],
            ['Layanan Ambulans Desa 24 Jam', 'Ambulans Desa', 'Siaga 24 Jam (Senin – Minggu)', 'Kantor Desa Cendana Putih 2', 'Tim Siaga Kesehatan Desa', '081298765432', 'Aktif', 'Layanan rujukan darurat ke Puskesmas atau RS terdekat secara gratis bagi warga desa.', tanggal],
            ['Posbindu & Posyandu Lansia', 'Pemeriksaan Umum', 'Setiap Jumat pekan ke-1, 08.00 – 11.00 WIB', 'Balai Dusun Mulyo', 'dr. Hendra Wijaya & Kader', '085712345678', 'Aktif', 'Cek tekanan darah, gula darah, kolesterol, dan senam lansia bersama.', tanggal]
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

async function syncTotalPopulasi(conn = db) {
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
        await connection.query(`
            CREATE TABLE IF NOT EXISTS surat_pengantar (
                id INT AUTO_INCREMENT PRIMARY KEY,
                nama VARCHAR(100),
                nik VARCHAR(50),
                keperluan VARCHAR(100),
                alamat TEXT,
                no_hp VARCHAR(50),
                catatan TEXT,
                alasan_penolakan TEXT,
                status VARCHAR(50),
                tanggal VARCHAR(100)
            )
        `);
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
        await connection.query(`
            CREATE TABLE IF NOT EXISTS users (
                id INT AUTO_INCREMENT PRIMARY KEY,
                username VARCHAR(100),
                password VARCHAR(255),
                role VARCHAR(50)
            )
        `);
        const [[{ totalUsers }]] = await connection.query('SELECT COUNT(*) AS totalUsers FROM users');
        if (Number(totalUsers) === 0) {
            await connection.query(
                'INSERT INTO users (username, password, role) VALUES (?, ?, ?)',
                ['admin', hashPassword('admin'), 'admin']
            );
        } else {
            // Migrasi otomatis: hash password lama yang masih plaintext
            const [allUsers] = await connection.query('SELECT id, password FROM users');
            for (const u of allUsers) {
                if (u.password && !isPasswordHashed(u.password)) {
                    await connection.query('UPDATE users SET password = ? WHERE id = ?', [hashPassword(u.password), u.id]);
                }
            }
        }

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
    ensureKependudukanTable,
    ensureDefaultKependudukan,
    ensureKeuanganTable,
    ensureBantuanTable,
    ensureKesehatanTable,
    syncTotalPopulasi,
    verifyDatabaseConnection
};
