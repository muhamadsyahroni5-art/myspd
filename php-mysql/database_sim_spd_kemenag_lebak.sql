-- ============================================================================
-- DATABASE: sim_spd_kemenag_lebak
-- APLIKASI: My SPD ASN Kemenag Kab. Lebak (PMK No. 119 Tahun 2023)
-- Kompatibel: Laragon (MySQL 8.0+ / MariaDB) & XAMPP (MariaDB 10.4+ / MySQL 5.7+)
-- ============================================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

CREATE DATABASE IF NOT EXISTS `sim_spd_kemenag_lebak`
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
USE `sim_spd_kemenag_lebak`;

-- 1. Tabel Users / Login (Multi-Role)
CREATE TABLE IF NOT EXISTS `users` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `username` VARCHAR(50) NOT NULL UNIQUE,
  `password` VARCHAR(255) NOT NULL,
  `nama_lengkap` VARCHAR(150) NOT NULL,
  `nip` VARCHAR(30) NOT NULL,
  `role` ENUM('admin','operator','ppk','bendahara','pegawai') NOT NULL DEFAULT 'pegawai',
  `jabatan` VARCHAR(120) NOT NULL,
  `unit_kerja` VARCHAR(150) NULL,
  `kode_satker` VARCHAR(20) DEFAULT '416610',
  `email` VARCHAR(100) NULL,
  `telepon` VARCHAR(30) NULL,
  `tempat_lahir` VARCHAR(100) NULL,
  `tanggal_lahir` DATE NULL,
  `pangkat_golongan` VARCHAR(80) NULL,
  `foto_profil` LONGTEXT NULL,
  `status_aktif` TINYINT(1) DEFAULT 1,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Tabel Master Unit Kerja (Kemenag Kab. Lebak)
CREATE TABLE IF NOT EXISTS `unit_kerja` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `kode_unit` VARCHAR(30) NOT NULL UNIQUE,
  `nama_unit` VARCHAR(150) NOT NULL,
  `kode_satker` VARCHAR(20) NOT NULL DEFAULT '416610',
  `kepala_unit` VARCHAR(150) NULL,
  `nip_kepala` VARCHAR(30) NULL,
  `jabatan_kepala` VARCHAR(120) NULL,
  `status_aktif` TINYINT(1) DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Tabel Master Anggaran Satker & Kegiatan (DIPA per Unit Kerja & Akun)
CREATE TABLE IF NOT EXISTS `anggaran_satker` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `tahun_anggaran` VARCHAR(10) NOT NULL DEFAULT '2026',
  `kode_satker` VARCHAR(20) NOT NULL DEFAULT '416610',
  `nama_satker` VARCHAR(150) NOT NULL,
  `unit_kerja` VARCHAR(150) NOT NULL,
  `nama_kegiatan` VARCHAR(255) NOT NULL,
  `pagu_524111` DECIMAL(15,2) NOT NULL DEFAULT 0,
  `pagu_524113` DECIMAL(15,2) NOT NULL DEFAULT 0,
  `pagu_524114` DECIMAL(15,2) NOT NULL DEFAULT 0,
  `pagu_524119` DECIMAL(15,2) NOT NULL DEFAULT 0,
  `realisasi_manual` DECIMAL(15,2) NOT NULL DEFAULT 0,
  `keterangan` TEXT NULL,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Tabel Master Pegawai ASN
CREATE TABLE IF NOT EXISTS `pegawai` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `nama` VARCHAR(150) NOT NULL,
  `nip` VARCHAR(30) NOT NULL UNIQUE,
  `username` VARCHAR(30) NOT NULL UNIQUE,
  `password` VARCHAR(255) NOT NULL,
  `tempat_lahir` VARCHAR(100) NOT NULL,
  `tanggal_lahir` DATE NOT NULL,
  `pangkat_golongan` VARCHAR(80) NOT NULL,
  `jabatan` VARCHAR(120) NOT NULL,
  `unit_kerja` VARCHAR(150) NOT NULL,
  `kode_satker` VARCHAR(20) DEFAULT '416610',
  `status` ENUM('Aktif','Menunggu Aktivasi','Non-Aktif','Cuti','Mutasi') DEFAULT 'Aktif',
  `email` VARCHAR(100) NULL,
  `telepon` VARCHAR(30) NULL,
  `foto_profil` LONGTEXT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Tabel Master Pejabat (KPA, Kepala Kantor, Kasubbag TU, Kepala Seksi, PPK, Bendahara)
CREATE TABLE IF NOT EXISTS `pejabat` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `nama` VARCHAR(150) NOT NULL,
  `nip` VARCHAR(30) NOT NULL,
  `pangkat_golongan` VARCHAR(80) NOT NULL,
  `jabatan` ENUM(
    'KPA',
    'Kepala Kantor',
    'Kasubbag TU',
    'Kepala Seksi',
    'PPK',
    'Bendahara Pengeluaran'
  ) NOT NULL,
  `satuan_kerja` VARCHAR(150) NOT NULL,
  `kode_satker` VARCHAR(20) DEFAULT '416610',
  `status_aktif` TINYINT(1) DEFAULT 1,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Tabel Master Satuan Biaya (SBM & PMK 119/2023)
CREATE TABLE IF NOT EXISTS `satuan_biaya` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `kategori` VARCHAR(80) NOT NULL,
  `kota_tujuan` VARCHAR(150) NOT NULL,
  `jarak_km` INT NULL,
  `biaya_transport` DECIMAL(15,2) NOT NULL DEFAULT 0,
  `uang_harian` DECIMAL(15,2) NOT NULL DEFAULT 0,
  `uang_harian_lumpsum` DECIMAL(15,2) NOT NULL DEFAULT 0,
  `penginapan_standar` DECIMAL(15,2) NOT NULL DEFAULT 0,
  `penginapan_lumpsum_30` DECIMAL(15,2) NOT NULL DEFAULT 0,
  `keterangan` TEXT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. Tabel Utama Surat Perjalanan Dinas (SPD)
CREATE TABLE IF NOT EXISTS `perjalanan_dinas` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `nomor_spd` VARCHAR(100) NOT NULL,
  `nomor_st` VARCHAR(100) NOT NULL,
  `tanggal_st` DATE NULL,
  `lembar_ke` VARCHAR(10) DEFAULT 'I',
  `kode_no` VARCHAR(50) DEFAULT '',
  `tanggal_spd` DATE NOT NULL,
  `pegawai_id` INT NOT NULL,
  `tingkat_biaya` CHAR(1) DEFAULT 'C',
  `kelas_perjalanan` VARCHAR(50) DEFAULT 'Ekonomi',
  `maksud_tujuan` TEXT NOT NULL,
  `alat_angkutan` VARCHAR(100) DEFAULT 'Angkutan Darat',
  `dari_kab_kota` VARCHAR(100) DEFAULT 'Rangkasbitung',
  `ke_kab_kota` VARCHAR(100) NOT NULL,
  `tanggal_berangkat` DATE NOT NULL,
  `tanggal_kembali` DATE NOT NULL,
  `lama_hari` INT NOT NULL DEFAULT 1,
  `kode_satker` VARCHAR(20) DEFAULT '416610',
  `instansi_pembeban` VARCHAR(150) DEFAULT 'Kantor Kementerian Agama Kab. Lebak',
  `nama_kegiatan` VARCHAR(255) NULL,
  `kode_akun` VARCHAR(20) DEFAULT '524111',
  `akun_uang_harian` VARCHAR(20) DEFAULT '524111',
  `akun_transport` VARCHAR(20) DEFAULT '524111',
  `akun_penginapan` VARCHAR(20) NULL,
  `pembebanan_per_akun` TEXT NULL COMMENT 'JSON map: {"524111": 500000, ...}',
  `sumber_anggaran` VARCHAR(200) DEFAULT 'DIPA Kantor Kemenag Kab. Lebak TA 2026',
  `ppk_id` INT NOT NULL,
  `kpa_nama` VARCHAR(150) NULL,
  `kpa_nip` VARCHAR(30) NULL,
  `bendahara_nama` VARCHAR(150) NULL,
  `bendahara_nip` VARCHAR(30) NULL,
  `penandatangan_lembar2_nama` VARCHAR(150) NULL,
  `penandatangan_lembar2_nip` VARCHAR(30) NULL,
  `penandatangan_lembar2_jabatan` VARCHAR(120) NULL,
  `penandatangan_lembar2_id` VARCHAR(100) NULL,
  `is_an_kepala_kantor` TINYINT(1) DEFAULT 0,
  `status` ENUM(
    'DRAFT','PERBAIKI_SPD','DIKEMBALIKAN','DITOLAK',
    'DISETUJUI','BERJALAN','SELESAI_LPJ',
    'MENUNGGU_BENDAHARA','DISETUJUI_BENDAHARA','TERBAYAR'
  ) DEFAULT 'DRAFT',
  `catatan_lain` TEXT NULL,
  `surat_undangan_nama` VARCHAR(255) NULL,
  `surat_undangan_path` VARCHAR(255) NULL,
  `surat_undangan_data_url` LONGTEXT NULL,
  `surat_undangan_uploaded_at` VARCHAR(40) NULL,
  `nomor_undangan` VARCHAR(150) NULL,
  `perihal_undangan` TEXT NULL,
  `surat_tugas_tte_nama` VARCHAR(255) NULL,
  `surat_tugas_tte_path` VARCHAR(255) NULL,
  `surat_tugas_tte_data_url` LONGTEXT NULL,
  `surat_tugas_tte_uploaded_at` VARCHAR(40) NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (`pegawai_id`) REFERENCES `pegawai`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`ppk_id`) REFERENCES `pejabat`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8. Tabel Pengikut SPD
CREATE TABLE IF NOT EXISTS `pengikut_spd` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `spd_id` INT NOT NULL,
  `nama` VARCHAR(150) NOT NULL,
  `nip` VARCHAR(30) NULL,
  `tanggal_lahir` DATE NULL,
  `pangkat_golongan` VARCHAR(80) NULL,
  `keterangan` VARCHAR(150) NULL,
  FOREIGN KEY (`spd_id`) REFERENCES `perjalanan_dinas`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 9. Tabel Pertanggungjawaban & Verifikasi Biaya SPD (LPJ PMK 119/2023)
CREATE TABLE IF NOT EXISTS `lpj_keuangan` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `spd_id` INT NOT NULL UNIQUE,
  `nomor_kwitansi` VARCHAR(100) NOT NULL,
  `tanggal_kwitansi` DATE NOT NULL,
  `uang_harian_per_hari` DECIMAL(15,2) NOT NULL DEFAULT 0,
  `total_uang_harian` DECIMAL(15,2) NOT NULL DEFAULT 0,
  `biaya_transport` DECIMAL(15,2) NOT NULL DEFAULT 0,
  `jenis_penginapan` ENUM('RIIL_HOTEL','LUMPSUM_30_PERSEN','TIDAK_MENGINAP') DEFAULT 'TIDAK_MENGINAP',
  `biaya_penginapan` DECIMAL(15,2) NOT NULL DEFAULT 0,
  `biaya_lain_lain` DECIMAL(15,2) NOT NULL DEFAULT 0,
  `total_biaya` DECIMAL(15,2) NOT NULL DEFAULT 0,
  `total_riil` DECIMAL(15,2) NOT NULL DEFAULT 0,
  `terbilang` TEXT NOT NULL,
  `akun_uang_harian` VARCHAR(20) DEFAULT '524111',
  `akun_transport` VARCHAR(20) DEFAULT '524111',
  `akun_penginapan` VARCHAR(20) NULL,
  `pembebanan_per_akun` TEXT NULL COMMENT 'JSON map per kode akun',
  `catatan_keuangan` TEXT NULL,
  `status_verifikasi` ENUM('MENUNGGU_VERIFIKASI','TERVALIDASI','PERLU_REVISI') DEFAULT 'MENUNGGU_VERIFIKASI',
  `diverifikasi_oleh` VARCHAR(150) NULL,
  `tanggal_verifikasi` DATE NULL,
  `catatan_verifikasi` TEXT NULL,
  `ppk_validasi_pembayaran` TINYINT(1) DEFAULT 0,
  `ppk_validasi_oleh` VARCHAR(150) NULL,
  `ppk_validasi_tanggal` DATE NULL,
  `bendahara_verified` TINYINT(1) DEFAULT 0,
  `bendahara_verified_oleh` VARCHAR(150) NULL,
  `bendahara_verified_tanggal` DATE NULL,
  `tanggal_pembayaran` DATE NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`spd_id`) REFERENCES `perjalanan_dinas`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 10. Tabel Rincian Biaya Per-Personil (Pelaksana Utama + Pengikut SPD)
CREATE TABLE IF NOT EXISTS `rincian_biaya_personil` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `spd_id` INT NOT NULL,
  `lpj_id` INT NOT NULL,
  `peran` ENUM('PELAKSANA','PENGIKUT') NOT NULL DEFAULT 'PELAKSANA',
  `nama` VARCHAR(150) NOT NULL,
  `nip` VARCHAR(30) NULL,
  `pangkat_golongan` VARCHAR(80) NULL,
  `jabatan_atau_keterangan` VARCHAR(150) NULL,
  `uang_harian_per_hari` DECIMAL(15,2) NOT NULL DEFAULT 0,
  `lama_hari` INT NOT NULL DEFAULT 1,
  `total_uang_harian` DECIMAL(15,2) NOT NULL DEFAULT 0,
  `biaya_transport` DECIMAL(15,2) NOT NULL DEFAULT 0,
  `jenis_penginapan` ENUM('RIIL_HOTEL','LUMPSUM_30_PERSEN','TIDAK_MENGINAP') DEFAULT 'TIDAK_MENGINAP',
  `biaya_penginapan` DECIMAL(15,2) NOT NULL DEFAULT 0,
  `biaya_lain_lain` DECIMAL(15,2) NOT NULL DEFAULT 0,
  `total_biaya` DECIMAL(15,2) NOT NULL DEFAULT 0,
  `akun_uang_harian` VARCHAR(20) DEFAULT '524111',
  `akun_transport` VARCHAR(20) DEFAULT '524111',
  `akun_penginapan` VARCHAR(20) NULL,
  FOREIGN KEY (`spd_id`) REFERENCES `perjalanan_dinas`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`lpj_id`) REFERENCES `lpj_keuangan`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 11. Tabel Daftar Pengeluaran Riil (Tanpa Kuitansi Pihak Ketiga)
CREATE TABLE IF NOT EXISTS `pengeluaran_riil` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `lpj_id` INT NOT NULL,
  `no_urut` INT NOT NULL DEFAULT 1,
  `uraian` VARCHAR(255) NOT NULL,
  `jumlah` DECIMAL(15,2) NOT NULL,
  `keterangan` VARCHAR(255) NULL,
  FOREIGN KEY (`lpj_id`) REFERENCES `lpj_keuangan`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 12. Tabel Laporan Pelaksanaan Perjalanan Dinas
CREATE TABLE IF NOT EXISTS `laporan_perjalanan` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `spd_id` INT NOT NULL UNIQUE,
  `dasar_hukum` TEXT NOT NULL,
  `maksud_tujuan` TEXT NOT NULL,
  `waktu_pelaksanaan` VARCHAR(150) NOT NULL,
  `tempat_kegiatan` VARCHAR(200) NOT NULL,
  `pejabat_ditemui` VARCHAR(200) NULL,
  `hasil_pelaksanaan` TEXT NOT NULL,
  `hambatan_permasalahan` TEXT NULL,
  `tindak_lanjut_saran` TEXT NULL,
  `tanggal_laporan` DATE NOT NULL,
  `status_laporan` ENUM('DRAFT','SELESAI') DEFAULT 'SELESAI',
  FOREIGN KEY (`spd_id`) REFERENCES `perjalanan_dinas`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 13. Tabel Foto Dokumentasi Perjalanan Dinas
CREATE TABLE IF NOT EXISTS `foto_dokumentasi` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `laporan_id` INT NOT NULL,
  `file_path` VARCHAR(255) NOT NULL,
  `data_url` LONGTEXT NULL,
  `judul_foto` VARCHAR(200) NOT NULL,
  `tanggal_foto` DATE NULL,
  `lokasi` VARCHAR(150) NULL,
  FOREIGN KEY (`laporan_id`) REFERENCES `laporan_perjalanan`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Catatan: tabel react_app_state sudah tidak dipakai. Data aplikasi React
-- disimpan langsung di tabel relasional di atas.

-- Pemetaan ID string React ke ID numerik tabel relasional.
CREATE TABLE IF NOT EXISTS `react_relational_map` (
  `entity_type` VARCHAR(40) NOT NULL,
  `react_id` VARCHAR(191) NOT NULL,
  `mysql_id` BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (`entity_type`, `react_id`),
  KEY `idx_react_relational_mysql_id` (`entity_type`, `mysql_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Sesi login aktif (monitoring user). Sumber autentikasi tetap PHP session.
CREATE TABLE IF NOT EXISTS `user_presence` (
  `session_key` VARCHAR(128) NOT NULL PRIMARY KEY,
  `user_id` VARCHAR(64) NOT NULL,
  `username` VARCHAR(100) NOT NULL,
  `nama` VARCHAR(150) NOT NULL,
  `role` VARCHAR(30) NOT NULL,
  `kode_satker` VARCHAR(20) NOT NULL DEFAULT '416610',
  `unit_kerja` VARCHAR(150) NULL,
  `login_at` DATETIME NOT NULL,
  `last_seen_at` DATETIME NOT NULL,
  KEY `idx_last_seen_at` (`last_seen_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Pembatasan percobaan login / pendaftaran (brute force & spam).
CREATE TABLE IF NOT EXISTS `login_throttle` (
  `throttle_key` CHAR(64) NOT NULL PRIMARY KEY,
  `attempts` INT UNSIGNED NOT NULL DEFAULT 0,
  `first_attempt_at` DATETIME NOT NULL,
  `last_attempt_at` DATETIME NOT NULL,
  `blocked_until` DATETIME NULL,
  KEY `idx_login_throttle_last_attempt` (`last_attempt_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- SEED DATA AWAL (Kemenag Kab. Lebak)
-- Catatan: Password awal seluruh akun seed adalah "admin123" (bcrypt)
-- ============================================================================

INSERT IGNORE INTO `unit_kerja` (`id`, `kode_unit`, `nama_unit`, `kode_satker`, `kepala_unit`, `nip_kepala`, `jabatan_kepala`, `status_aktif`) VALUES
(1, 'Kk.28.02.00', 'Kantor Kementerian Agama Kab. Lebak', '416610', 'Dr. H. Badrudin, S.Ag., M.Pd.I', '19700315 199603 1 002', 'Kepala Kantor Kementerian Agama Kab. Lebak', 1),
(2, 'Kk.28.02.01', 'Subbag TU', '416610', 'H. Sudirman, S.Ag., M.Si.', '19740510 199903 1 003', 'Kepala Subbagian Tata Usaha', 1),
(3, 'Kk.28.02.02', 'Seksi Pendidikan Madrasah', '416612', 'H. Ahmad Hidayat, M.Si.', '19760812 200212 1 001', 'Kepala Seksi Pendidikan Madrasah', 1),
(4, 'Kk.28.02.03', 'Seksi Pend. Diniyah & Pondok Pesantren', '416612', 'H. Moch. Syarif, S.Ag.', '19750321 200003 1 002', 'Kepala Seksi PD Pontren', 1),
(5, 'Kk.28.02.04', 'Seksi Pend. Agama Islam', '416612', 'Dra. Hj. Mumun Maemunah', '19710914 199803 2 001', 'Kepala Seksi Pendidikan Agama Islam', 1),
(6, 'Kk.28.02.06', 'Seksi Bimbingan Masyarakat Islam', '416611', 'H. Tb. Syihabuddin, S.Ag.', '19720417 199803 1 004', 'Kepala Seksi Bimas Islam', 1),
(7, 'Kk.28.02.07', 'Penyelenggara Zakat dan Wakaf', '416611', 'H. Agus Salim, S.Hi.', '19780611 200501 1 005', 'Penyelenggara Zakat dan Wakaf', 1);

INSERT IGNORE INTO `anggaran_satker`
(`id`, `tahun_anggaran`, `kode_satker`, `nama_satker`, `unit_kerja`, `nama_kegiatan`, `pagu_524111`, `pagu_524113`, `pagu_524114`, `pagu_524119`, `realisasi_manual`, `keterangan`) VALUES
(1, '2026', '416610', 'Kemenag Kab. Lebak - Setjen', 'Subbag TU', 'Koordinasi & Pembinaan Administrasi Kepegawaian dan Keuangan', 45000000, 18000000, 12000000, 15000000, 0, 'DIPA Setjen Subbag TU TA 2026'),
(2, '2026', '416610', 'Kemenag Kab. Lebak - Setjen', 'Subbag TU', 'Rapat Kerja & Evaluasi Program Kerja Kemenag Lebak', 28000000, 10000000, 20000000, 10000000, 0, 'DIPA Setjen Evaluasi TA 2026'),
(3, '2026', '416612', 'Kemenag Kab. Lebak - Pendis', 'Seksi Pendidikan Madrasah', 'Supervisi & Akreditasi Mutu Madrasah se-Kabupaten Lebak', 35000000, 24000000, 10000000, 0, 0, 'DIPA Pendis Seksi Penmad TA 2026'),
(4, '2026', '416612', 'Kemenag Kab. Lebak - Pendis', 'Seksi Pend. Diniyah & Pondok Pesantren', 'Monitoring & Pembinaan Lembaga Pondok Pesantren', 22000000, 16000000, 0, 8000000, 0, 'DIPA Pendis PD Pontren TA 2026'),
(5, '2026', '416611', 'Kemenag Kab. Lebak - Bimas Islam', 'Seksi Bimbingan Masyarakat Islam', 'Pembinaan KUA Kecamatan dan Layanan Keagamaan', 26000000, 20000000, 0, 12000000, 0, 'DIPA Bimas Islam TA 2026');

INSERT IGNORE INTO `pejabat` (`id`, `nama`, `nip`, `pangkat_golongan`, `jabatan`, `satuan_kerja`, `kode_satker`) VALUES
(1, 'Dr. H. Badrudin, S.Ag., M.Pd.I', '197003151996031002', 'Pembina Tk. I, IV/b', 'Kepala Kantor', 'Kantor Kementerian Agama Kab. Lebak', '416610'),
(2, 'Hj. Siti Nurhasanah, S.E., M.M', '197711292014112003', 'Pembina, IV/a', 'PPK', 'Kantor Kementerian Agama Kab. Lebak (416610)', '416610'),
(3, 'Rina Marlina, S.Ak', '198306142008012007', 'Penata Tk. I, III/d', 'Bendahara Pengeluaran', 'Kantor Kementerian Agama Kab. Lebak (416610)', '416610'),
(4, 'H. Ahmad Hidayat, M.Si.', '197608122002121001', 'Pembina, IV/a', 'PPK', 'Seksi Pendidikan Madrasah (416612)', '416612');

INSERT IGNORE INTO `pegawai` (`id`, `nama`, `nip`, `username`, `password`, `tempat_lahir`, `tanggal_lahir`, `pangkat_golongan`, `jabatan`, `unit_kerja`, `kode_satker`, `status`, `email`, `telepon`) VALUES
(1, 'Ahmad Fauzi, S.Pd.I', '198505122011011005', '198505122011011005', '$2y$12$ZTtIryQMqIcs8qO8eAVlZeSfSM9EMfQMzbAtBTtAJpKIa1xljFzJO', 'Lebak', '1985-05-12', 'Penata Tk. I, III/d', 'Analis SDM Aparatur Ahli Muda', 'Subbag TU', '416610', 'Aktif', 'ahmad.fauzi@kemenag.go.id', '081280001122'),
(2, 'Dian Pratama, S.Kom', '199103212019031008', '199103212019031008', '$2y$12$ZTtIryQMqIcs8qO8eAVlZeSfSM9EMfQMzbAtBTtAJpKIa1xljFzJO', 'Serang', '1991-03-21', 'Penata Muda Tk. I, III/b', 'Pranata Komputer Ahli Pertama', 'Subbag TU', '416610', 'Aktif', 'dian.pratama@kemenag.go.id', '081390002233'),
(3, 'Siti Rahmawati, M.Pd', '198808172014032004', '198808172014032004', '$2y$12$ZTtIryQMqIcs8qO8eAVlZeSfSM9EMfQMzbAtBTtAJpKIa1xljFzJO', 'Rangkasbitung', '1988-08-17', 'Penata, III/c', 'Pengembang Kurikulum Madrasah', 'Seksi Pendidikan Madrasah', '416612', 'Aktif', 'siti.rahma@kemenag.go.id', '085611122334');

INSERT IGNORE INTO `satuan_biaya` (`id`, `kategori`, `kota_tujuan`, `jarak_km`, `biaya_transport`, `uang_harian`, `uang_harian_lumpsum`, `penginapan_standar`, `penginapan_lumpsum_30`, `keterangan`) VALUES
(1, 'Dalam Kota', 'Kecamatan di Kab. Lebak (> 8 Jam)', 45, 150000, 170000, 170000, 0, 0, 'Perjalanan dinas dalam kota lebih dari 8 jam'),
(2, 'Luar Kota Banten', 'Kota Serang (Kanwil Kemenag Banten)', 65, 250000, 370000, 370000, 620000, 186000, 'SBM Provinsi Banten'),
(3, 'Luar Kota DKI Jakarta', 'Jakarta Pusat (Kemenag RI)', 110, 400000, 530000, 530000, 730000, 219000, 'SBM DKI Jakarta'),
(4, 'Luar Kota Jawa Barat', 'Kota Bandung', 185, 550000, 430000, 430000, 570000, 171000, 'SBM Provinsi Jawa Barat');

INSERT IGNORE INTO `users` (`id`, `username`, `password`, `nama_lengkap`, `nip`, `role`, `jabatan`, `unit_kerja`, `kode_satker`) VALUES
(1, 'admin', '$2y$12$ZTtIryQMqIcs8qO8eAVlZeSfSM9EMfQMzbAtBTtAJpKIa1xljFzJO', 'Admin Pengelola My SPD', '197711292014112003', 'admin', 'Admin Pengelola My SPD', 'Subbag TU', '416610'),
(2, 'operator_416610', '$2y$12$ZTtIryQMqIcs8qO8eAVlZeSfSM9EMfQMzbAtBTtAJpKIa1xljFzJO', 'Operator Satker 416610', '199103212019031008', 'operator', 'Operator Perjalanan Dinas', 'Subbag TU', '416610'),
(3, 'ppk_416610', '$2y$12$ZTtIryQMqIcs8qO8eAVlZeSfSM9EMfQMzbAtBTtAJpKIa1xljFzJO', 'Hj. Siti Nurhasanah, S.E., M.M', '197711292014112003', 'ppk', 'Pejabat Pembuat Komitmen (PPK)', 'Subbag TU', '416610'),
(4, 'bendahara_416610', '$2y$12$ZTtIryQMqIcs8qO8eAVlZeSfSM9EMfQMzbAtBTtAJpKIa1xljFzJO', 'Rina Marlina, S.Ak', '198306142008012007', 'bendahara', 'Bendahara Pengeluaran', 'Subbag TU', '416610'),
(5, '198505122011011005', '$2y$12$ZTtIryQMqIcs8qO8eAVlZeSfSM9EMfQMzbAtBTtAJpKIa1xljFzJO', 'Ahmad Fauzi, S.Pd.I', '198505122011011005', 'pegawai', 'Analis SDM Aparatur Ahli Muda', 'Subbag TU', '416610');

-- Sample SPD dengan Pengikut & Rincian Biaya Per-Personil
INSERT IGNORE INTO `perjalanan_dinas`
(`id`, `nomor_spd`, `nomor_st`, `lembar_ke`, `kode_no`, `tanggal_spd`, `pegawai_id`, `tingkat_biaya`, `kelas_perjalanan`, `maksud_tujuan`, `alat_angkutan`, `dari_kab_kota`, `ke_kab_kota`, `tanggal_berangkat`, `tanggal_kembali`, `lama_hari`, `kode_satker`, `instansi_pembeban`, `nama_kegiatan`, `kode_akun`, `akun_uang_harian`, `akun_transport`, `akun_penginapan`, `pembebanan_per_akun`, `sumber_anggaran`, `ppk_id`, `kpa_nama`, `kpa_nip`, `bendahara_nama`, `bendahara_nip`, `status`) VALUES
(1, '090/SPD/Kk.28.02.01/04/2026', 'B-045/Kk.28.02.01/04/2026', 'I', '', '2026-04-10', 1, 'C', 'Ekonomi', 'Koordinasi Penyusunan SKP dan Rekonsiliasi Laporan Keuangan Triwulan I di Kanwil Kemenag Banten', 'Kendaraan Dinas / Angkutan Darat', 'Rangkasbitung', 'Kota Serang (Kanwil Kemenag Banten)', '2026-04-13', '2026-04-14', 2, '416610', 'Kantor Kementerian Agama Kab. Lebak', 'Koordinasi & Pembinaan Administrasi Kepegawaian dan Keuangan', '524111', '524111', '524111', '524111', '{"524111":2352000}', 'DIPA 416610 TA 2026 - Koordinasi & Pembinaan Administrasi Kepegawaian dan Keuangan', 2, 'Dr. H. Badrudin, S.Ag., M.Pd.I', '197003151996031002', 'Rina Marlina, S.Ak', '198306142008012007', 'SELESAI_LPJ');

INSERT IGNORE INTO `pengikut_spd` (`id`, `spd_id`, `nama`, `nip`, `tanggal_lahir`, `pangkat_golongan`, `keterangan`) VALUES
(1, 1, 'Dian Pratama, S.Kom', '199103212019031008', '1991-03-21', 'Penata Muda Tk. I, III/b', 'Pranata Komputer / Pendamping Teknis');

INSERT IGNORE INTO `lpj_keuangan`
(`id`, `spd_id`, `nomor_kwitansi`, `tanggal_kwitansi`, `uang_harian_per_hari`, `total_uang_harian`, `biaya_transport`, `jenis_penginapan`, `biaya_penginapan`, `biaya_lain_lain`, `total_biaya`, `terbilang`, `akun_uang_harian`, `akun_transport`, `akun_penginapan`, `pembebanan_per_akun`, `catatan_keuangan`, `status_verifikasi`) VALUES
(1, 1, 'KW-045/416610/IV/2026', '2026-04-15', 370000, 1480000, 500000, 'LUMPSUM_30_PERSEN', 372000, 0, 2352000, 'Dua Juta Tiga Ratus Lima Puluh Dua Ribu Rupiah', '524111', '524111', '524111', '{"524111":2352000}', 'Lumpsum 30% penginapan 1 malam per pelaksana sesuai PMK 119/2023', 'MENUNGGU_VERIFIKASI');

INSERT IGNORE INTO `rincian_biaya_personil`
(`id`, `spd_id`, `lpj_id`, `peran`, `nama`, `nip`, `pangkat_golongan`, `jabatan_atau_keterangan`, `uang_harian_per_hari`, `lama_hari`, `total_uang_harian`, `biaya_transport`, `jenis_penginapan`, `biaya_penginapan`, `biaya_lain_lain`, `total_biaya`, `akun_uang_harian`, `akun_transport`, `akun_penginapan`) VALUES
(1, 1, 1, 'PELAKSANA', 'Ahmad Fauzi, S.Pd.I', '198505122011011005', 'Penata Tk. I, III/d', 'Analis SDM Aparatur Ahli Muda', 370000, 2, 740000, 250000, 'LUMPSUM_30_PERSEN', 186000, 0, 1176000, '524111', '524111', '524111'),
(2, 1, 1, 'PENGIKUT', 'Dian Pratama, S.Kom', '199103212019031008', 'Penata Muda Tk. I, III/b', 'Pranata Komputer / Pendamping Teknis', 370000, 2, 740000, 250000, 'LUMPSUM_30_PERSEN', 186000, 0, 1176000, '524111', '524111', '524111');

SET FOREIGN_KEY_CHECKS = 1;
