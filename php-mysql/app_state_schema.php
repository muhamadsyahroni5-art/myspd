<?php
declare(strict_types=1);

/**
 * app_state_schema.php — Memastikan tabel & kolom pendukung sinkronisasi React tersedia.
 * Dipanggil sekali per request oleh app_state.php.
 */

function app_state_column_exists(PDO $pdo, string $table, string $column): bool
{
    $stmt = $pdo->prepare(
        'SELECT COUNT(*) FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?'
    );
    $stmt->execute([$table, $column]);
    return (int)$stmt->fetchColumn() > 0;
}

function app_state_ensure_column(PDO $pdo, string $table, string $column, string $definition): void
{
    if (app_state_column_exists($pdo, $table, $column)) {
        return;
    }
    $pdo->exec('ALTER TABLE `' . $table . '` ADD COLUMN `' . $column . '` ' . $definition);
}

function app_state_ensure_schema(PDO $pdo): void
{
    static $done = false;
    if ($done) {
        return;
    }

    // Pemetaan ID string React ke ID numerik tabel relasional.
    $pdo->exec(
        'CREATE TABLE IF NOT EXISTS `react_relational_map` (
            `entity_type` VARCHAR(40) NOT NULL,
            `react_id` VARCHAR(191) NOT NULL,
            `mysql_id` BIGINT UNSIGNED NOT NULL,
            PRIMARY KEY (`entity_type`, `react_id`),
            KEY `idx_react_relational_mysql_id` (`entity_type`, `mysql_id`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci'
    );

    // Sesi login aktif (monitoring user) — autentikasi dikelola PHP session.
    $pdo->exec(
        'CREATE TABLE IF NOT EXISTS `user_presence` (
            `session_key` VARCHAR(128) NOT NULL PRIMARY KEY,
            `user_id` VARCHAR(64) NOT NULL,
            `username` VARCHAR(100) NOT NULL,
            `nama` VARCHAR(150) NOT NULL,
            `role` VARCHAR(30) NOT NULL,
            `kode_satker` VARCHAR(20) NOT NULL DEFAULT \'416610\',
            `unit_kerja` VARCHAR(150) NULL,
            `login_at` DATETIME NOT NULL,
            `last_seen_at` DATETIME NOT NULL,
            KEY `idx_last_seen_at` (`last_seen_at`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci'
    );

    // Pembatasan percobaan login (brute force) per kombinasi username + IP.
    $pdo->exec(
        'CREATE TABLE IF NOT EXISTS `login_throttle` (
            `throttle_key` CHAR(64) NOT NULL PRIMARY KEY,
            `attempts` INT UNSIGNED NOT NULL DEFAULT 0,
            `first_attempt_at` DATETIME NOT NULL,
            `last_attempt_at` DATETIME NOT NULL,
            `blocked_until` DATETIME NULL,
            KEY `idx_login_throttle_last_attempt` (`last_attempt_at`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci'
    );

    // Kolom tambahan agar seluruh field aplikasi React punya tempat di tabel relasional.
    app_state_ensure_column($pdo, 'users', 'tempat_lahir', 'VARCHAR(100) NULL');
    app_state_ensure_column($pdo, 'users', 'tanggal_lahir', 'DATE NULL');
    app_state_ensure_column($pdo, 'users', 'pangkat_golongan', 'VARCHAR(80) NULL');
    app_state_ensure_column($pdo, 'users', 'foto_profil', 'LONGTEXT NULL');

    app_state_ensure_column($pdo, 'pegawai', 'foto_profil', 'LONGTEXT NULL');

    app_state_ensure_column($pdo, 'perjalanan_dinas', 'penandatangan_lembar2_id', 'VARCHAR(100) NULL');
    app_state_ensure_column($pdo, 'perjalanan_dinas', 'surat_undangan_uploaded_at', 'VARCHAR(40) NULL');
    app_state_ensure_column($pdo, 'perjalanan_dinas', 'surat_tugas_tte_uploaded_at', 'VARCHAR(40) NULL');

    app_state_ensure_column($pdo, 'lpj_keuangan', 'total_riil', 'DECIMAL(15,2) NOT NULL DEFAULT 0');

    $done = true;
}
