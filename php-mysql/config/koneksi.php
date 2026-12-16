<?php
/**
 * Koneksi database + konfigurasi sesi PHP untuk My SPD Kemenag Kab. Lebak.
 *
 * File ini hanya dipakai oleh app_state.php (endpoint JSON). Tidak ada halaman
 * PHP legacy lagi, sehingga helper lama (require_login, CSRF, dsb.) dihapus.
 */

if (session_status() === PHP_SESSION_NONE) {
    $isHttps = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');

    // Cegah session fixation & batasi cookie sesi.
    ini_set('session.use_strict_mode', '1');
    ini_set('session.use_only_cookies', '1');

    session_set_cookie_params([
        'lifetime' => 0,
        'path' => '/',
        'httponly' => true,
        'samesite' => 'Lax',
        'secure' => $isHttps,
    ]);
    session_start();
}

date_default_timezone_set('Asia/Jakarta');

// Kredensial database: utamakan environment variable, fallback ke default lokal.
$db_host = getenv('DB_HOST') !== false ? getenv('DB_HOST') : '127.0.0.1';
$db_port = getenv('DB_PORT') !== false ? getenv('DB_PORT') : '3306';
$db_user = getenv('DB_USER') !== false ? getenv('DB_USER') : 'root';
$db_pass = getenv('DB_PASS') !== false ? getenv('DB_PASS') : '';
$db_name = getenv('DB_NAME') !== false ? getenv('DB_NAME') : 'sim_spd_kemenag_lebak';

// Opsional: config/db.local.php dapat menimpa kredensial (jangan commit file ini).
$localDbConfig = __DIR__ . '/db.local.php';
if (is_file($localDbConfig)) {
    include $localDbConfig;
}

try {
    $dsn = "mysql:host={$db_host};port={$db_port};dbname={$db_name};charset=utf8mb4";
    $pdo = new PDO(
        $dsn,
        $db_user,
        $db_pass,
        [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
        ]
    );
} catch (PDOException $e) {
    // Detail teknis hanya masuk log server, tidak dikirim ke browser.
    error_log('Database connection failed: ' . $e->getMessage());
    http_response_code(500);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode([
        'error' => 'Koneksi database gagal. Periksa konfigurasi MySQL atau hubungi administrator.',
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}
