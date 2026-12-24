CREATE DATABASE IF NOT EXISTS web_desa;
USE web_desa;

CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(100) NOT NULL UNIQUE,
  password VARCHAR(255) NOT NULL,
  role ENUM('admin','user') NOT NULL DEFAULT 'user'
);

CREATE TABLE IF NOT EXISTS berita (
  id INT AUTO_INCREMENT PRIMARY KEY,
  judul VARCHAR(255),
  tanggal VARCHAR(100),
  ringkasan TEXT,
  foto VARCHAR(255)
);

CREATE TABLE IF NOT EXISTS galeri (
  id INT AUTO_INCREMENT PRIMARY KEY,
  judul VARCHAR(255) NOT NULL,
  tanggal VARCHAR(100) NOT NULL,
  deskripsi TEXT,
  foto VARCHAR(255) NOT NULL
);

CREATE TABLE IF NOT EXISTS laporan (
  id INT AUTO_INCREMENT PRIMARY KEY,
  nama VARCHAR(100),
  tipe VARCHAR(50),
  isi TEXT,
  status VARCHAR(50),
  tanggal VARCHAR(100),
  foto VARCHAR(255)
);

CREATE TABLE IF NOT EXISTS anggaran (
  id INT AUTO_INCREMENT PRIMARY KEY,
  tahun INT,
  rincian TEXT
);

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
);

CREATE TABLE IF NOT EXISTS statistik (
  id INT AUTO_INCREMENT PRIMARY KEY,
  warga INT DEFAULT 0,
  rumah INT DEFAULT 0,
  kegiatan TEXT
);

-- Default admin (username: admin, password: admin)
INSERT IGNORE INTO users (username, password, role) VALUES ('admin','admin','admin');
