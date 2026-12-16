<?php
declare(strict_types=1);

/**
 * app_state.php — Endpoint JSON My SPD.
 *
 * Sumber data utama adalah tabel relasional MySQL (users, unit_kerja, anggaran_satker,
 * pegawai, pejabat, satuan_biaya, perjalanan_dinas beserta tabel anaknya).
 * Tidak ada lagi data aplikasi yang disimpan di localStorage browser.
 *
 * Autentikasi & sesi login dikelola di server (PHP session + tabel user_presence).
 * Password disimpan sebagai bcrypt.
 *
 *   GET  app_state.php                     -> { data: state|null }
 *   POST app_state.php                     -> simpan state (seed awal)
 *   PUT  app_state.php                     -> simpan state (autosave)
 *   GET  app_state.php?resource=presence&action=session
 *   GET  app_state.php?resource=presence&action=list
 *   POST app_state.php?resource=presence&action=login
 *   POST app_state.php?resource=presence&action=heartbeat
 *   POST app_state.php?resource=presence&action=logout
 */

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate');
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: DENY');
header('Referrer-Policy: no-referrer');
header("Content-Security-Policy: default-src 'none'; frame-ancestors 'none'");

const APP_STATE_MAX_BODY_BYTES = 33554432; // 32 MB (foto/PDF base64)
const PRESENCE_STALE_SECONDS = 300;         // user dianggap online bila heartbeat < 5 menit
const PRESENCE_RETENTION_SECONDS = 86400;   // pembersihan baris lama setelah 1 hari
const PRESENCE_SESSION_IDLE_SECONDS = 1800; // sesi server berakhir setelah 30 menit tanpa heartbeat

function app_state_respond(int $status, array $payload): void
{
    http_response_code($status);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function app_state_fail(int $status, string $message): void
{
    app_state_respond($status, ['error' => $message]);
}

set_exception_handler(function (Throwable $error): void {
    $ref = bin2hex(random_bytes(4));
    error_log('app_state.php error [' . $ref . ']: ' . $error->getMessage());
    app_state_respond(500, ['error' => 'Terjadi kesalahan pada server database. Kode: ' . $ref]);
});

require_once __DIR__ . '/config/koneksi.php';
require_once __DIR__ . '/app_state_schema.php';
require_once __DIR__ . '/app_state_store.php';

function app_state_read_body(): array
{
    $contentLength = (int)($_SERVER['CONTENT_LENGTH'] ?? 0);
    if ($contentLength > APP_STATE_MAX_BODY_BYTES) {
        app_state_fail(413, 'Ukuran data terlalu besar untuk disimpan ke database.');
    }

    $raw = file_get_contents('php://input');
    if ($raw === false || trim($raw) === '') {
        app_state_fail(400, 'Body permintaan kosong atau tidak valid.');
    }

    $decoded = json_decode($raw, true);
    if (!is_array($decoded)) {
        app_state_fail(400, 'Body permintaan harus berupa JSON yang valid.');
    }
    return $decoded;
}

function app_state_is_valid(array $state): bool
{
    $required = ['unitKerja', 'anggaran', 'pegawai', 'pejabat', 'satuanBiaya', 'perjalananDinas', 'users'];
    foreach ($required as $key) {
        if (!isset($state[$key]) || !is_array($state[$key])) {
            return false;
        }
    }
    return true;
}

// ---------------------------------------------------------------------------
// Identitas & sesi login
// ---------------------------------------------------------------------------

function app_state_profile_from_user(PDO $pdo, array $row): array
{
    return [
        'id' => app_state_map_react_id($pdo, 'user', (int)$row['id'], 'usr-'),
        'username' => (string)$row['username'],
        'nama' => (string)$row['nama_lengkap'],
        'nip' => (string)$row['nip'],
        'role' => (string)$row['role'],
        'jabatan' => (string)$row['jabatan'],
        'unitKerja' => (string)($row['unit_kerja'] ?? ''),
        'kodeSatker' => (string)($row['kode_satker'] ?? '416610'),
        'email' => (string)($row['email'] ?? ''),
        'telepon' => (string)($row['telepon'] ?? ''),
    ];
}

function app_state_profile_from_pegawai(PDO $pdo, array $row): array
{
    return [
        'id' => app_state_map_react_id($pdo, 'pegawai', (int)$row['id'], 'peg-'),
        'username' => (string)$row['username'],
        'nama' => (string)$row['nama'],
        'nip' => (string)$row['nip'],
        'role' => 'pegawai',
        'jabatan' => (string)$row['jabatan'],
        'unitKerja' => (string)($row['unit_kerja'] ?? ''),
        'kodeSatker' => (string)($row['kode_satker'] ?? '416610'),
        'email' => (string)($row['email'] ?? ''),
        'telepon' => (string)($row['telepon'] ?? ''),
    ];
}

/**
 * @return array{found: bool, inactive?: bool, pending?: bool, profile?: array<string, string>}
 */
function app_state_find_identity(PDO $pdo, string $username, string $password): array
{
    $username = trim($username);
    $cleanNip = preg_replace('/\s+/', '', $username) ?: $username;

    $stmt = $pdo->prepare(
        "SELECT * FROM `users`
         WHERE `username` = ? OR REPLACE(`nip`, ' ', '') = ?
         ORDER BY `id` LIMIT 1"
    );
    $stmt->execute([$username, $cleanNip]);
    $userRow = $stmt->fetch();
    if ($userRow) {
        if (!password_verify($password, (string)$userRow['password'])) {
            return ['found' => false];
        }
        if (empty($userRow['status_aktif'])) {
            return ['found' => false, 'inactive' => true];
        }
        return ['found' => true, 'profile' => app_state_profile_from_user($pdo, $userRow)];
    }

    $stmt = $pdo->prepare(
        "SELECT * FROM `pegawai`
         WHERE `username` = ? OR REPLACE(`nip`, ' ', '') = ?
         ORDER BY `id` LIMIT 1"
    );
    $stmt->execute([$username, $cleanNip]);
    $pegawaiRow = $stmt->fetch();
    if ($pegawaiRow) {
        if (!password_verify($password, (string)$pegawaiRow['password'])) {
            return ['found' => false];
        }
        if ((string)$pegawaiRow['status'] === 'Menunggu Aktivasi') {
            return ['found' => false, 'pending' => true];
        }
        if ((string)$pegawaiRow['status'] !== 'Aktif') {
            return ['found' => false, 'inactive' => true];
        }
        return ['found' => true, 'profile' => app_state_profile_from_pegawai($pdo, $pegawaiRow)];
    }

    return ['found' => false];
}

function app_state_current_presence_key(): string
{
    if (!empty($_SESSION['presence_session_key'])) {
        return (string)$_SESSION['presence_session_key'];
    }
    return session_id();
}

function app_state_clear_session(): void
{
    unset($_SESSION['presence_user_id'], $_SESSION['presence_session_key'], $_SESSION['presence_profile']);
}

/**
 * Kunci pembatasan percobaan login: kombinasi username + IP klien.
 */
function app_state_login_throttle_key(string $username): string
{
    $ip = (string)($_SERVER['REMOTE_ADDR'] ?? 'unknown');
    return hash('sha256', mb_strtolower(trim($username)) . '|' . $ip);
}

function app_state_login_throttle_assert(
    PDO $pdo,
    string $key,
    string $message = 'Terlalu banyak percobaan login. Coba lagi dalam %d menit.'
): void {
    $stmt = $pdo->prepare('SELECT `blocked_until` FROM `login_throttle` WHERE `throttle_key` = ? LIMIT 1');
    $stmt->execute([$key]);
    $row = $stmt->fetch();
    if (!$row || empty($row['blocked_until'])) {
        return;
    }
    $blockedUntil = strtotime((string)$row['blocked_until']);
    if ($blockedUntil !== false && $blockedUntil > time()) {
        $minutes = max(1, (int)ceil(($blockedUntil - time()) / 60));
        app_state_fail(429, sprintf($message, $minutes));
    }
}

function app_state_login_throttle_fail(PDO $pdo, string $key, int $limit = 8): void
{
    // Bersihkan catatan lama agar tabel tidak membengkak.
    $pdo->prepare('DELETE FROM `login_throttle` WHERE `last_attempt_at` < ?')
        ->execute([date('Y-m-d H:i:s', time() - 86400)]);

    $stmt = $pdo->prepare('SELECT * FROM `login_throttle` WHERE `throttle_key` = ? LIMIT 1');
    $stmt->execute([$key]);
    $row = $stmt->fetch();

    $now = time();
    $windowStart = $now - 900; // 15 menit
    $attempts = 1;
    $firstAttempt = $now;
    if ($row) {
        $lastAttempt = strtotime((string)$row['last_attempt_at']);
        if ($lastAttempt !== false && $lastAttempt >= $windowStart) {
            $attempts = (int)$row['attempts'] + 1;
            $firstAttempt = (int)strtotime((string)$row['first_attempt_at']);
        }
    }

    $blockedUntil = $attempts >= $limit ? date('Y-m-d H:i:s', $now + 900) : null;
    $upsert = $pdo->prepare(
        'INSERT INTO `login_throttle`
            (`throttle_key`, `attempts`, `first_attempt_at`, `last_attempt_at`, `blocked_until`)
         VALUES (?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
            `attempts` = VALUES(`attempts`),
            `first_attempt_at` = VALUES(`first_attempt_at`),
            `last_attempt_at` = VALUES(`last_attempt_at`),
            `blocked_until` = VALUES(`blocked_until`)'
    );
    $upsert->execute([
        $key,
        $attempts,
        date('Y-m-d H:i:s', $firstAttempt),
        date('Y-m-d H:i:s', $now),
        $blockedUntil,
    ]);
}

function app_state_login_throttle_success(PDO $pdo, string $key): void
{
    $pdo->prepare('DELETE FROM `login_throttle` WHERE `throttle_key` = ?')->execute([$key]);
}

/**
 * Wajib sesi login aktif (dan belum idle-expired) untuk endpoint data.
 * Mengembalikan baris user_presence milik sesi saat ini.
 */
function app_state_require_presence(PDO $pdo): array
{
    $sessionKey = app_state_current_presence_key();
    $stmt = $pdo->prepare('SELECT * FROM `user_presence` WHERE `session_key` = ? LIMIT 1');
    $stmt->execute([$sessionKey]);
    $presence = $stmt->fetch();

    if ($presence) {
        $lastSeen = strtotime((string)$presence['last_seen_at']);
        if ($lastSeen === false || (time() - $lastSeen) > PRESENCE_SESSION_IDLE_SECONDS) {
            $pdo->prepare('DELETE FROM `user_presence` WHERE `session_key` = ?')->execute([$sessionKey]);
            app_state_clear_session();
            $presence = false;
        }
    }

    if (!$presence) {
        app_state_fail(401, 'Sesi login tidak ditemukan atau sudah berakhir. Silakan masuk kembali.');
    }

    $pdo->prepare('UPDATE `user_presence` SET `last_seen_at` = ? WHERE `session_key` = ?')
        ->execute([date('Y-m-d H:i:s'), $sessionKey]);

    return $presence;
}

/**
 * Daftar unit kerja minimal untuk form registrasi publik (tanpa data sensitif).
 */
function app_state_public_units(PDO $pdo): void
{
    $stmt = $pdo->query(
        'SELECT `nama_unit`, `kode_satker` FROM `unit_kerja`
         WHERE `status_aktif` = 1 OR `status_aktif` IS NULL
         ORDER BY `nama_unit`'
    );
    $units = [];
    foreach ($stmt->fetchAll() as $row) {
        $units[] = [
            'nama' => (string)$row['nama_unit'],
            'kodeSatker' => (string)($row['kode_satker'] ?? '416610'),
        ];
    }
    app_state_respond(200, ['units' => $units]);
}

/**
 * Registrasi pegawai publik. Akun selalu dibuat dengan status "Menunggu Aktivasi"
 * sehingga tetap harus diaktifkan oleh Admin/Operator.
 */
function app_state_register_pegawai(PDO $pdo): void
{
    $body = app_state_read_body();

    // Batasi pendaftaran massal dari satu IP (12 pendaftaran / 15 menit).
    $registerThrottleKey = hash('sha256', 'register|' . (string)($_SERVER['REMOTE_ADDR'] ?? 'unknown'));
    app_state_login_throttle_assert(
        $pdo,
        $registerThrottleKey,
        'Terlalu banyak pendaftaran dari jaringan ini. Coba lagi dalam %d menit.'
    );

    $nama = trim((string)($body['nama'] ?? ''));
    $nip = preg_replace('/\s+/', '', (string)($body['nip'] ?? '')) ?: '';
    $password = (string)($body['password'] ?? '');
    $jabatan = trim((string)($body['jabatan'] ?? ''));
    $unitKerja = trim((string)($body['unitKerja'] ?? ''));
    $kodeSatker = trim((string)($body['kodeSatker'] ?? ''));
    $tempatLahir = trim((string)($body['tempatLahir'] ?? ''));
    $tanggalLahir = trim((string)($body['tanggalLahir'] ?? ''));
    $pangkatGolongan = trim((string)($body['pangkatGolongan'] ?? ''));
    $email = trim((string)($body['email'] ?? ''));
    $telepon = trim((string)($body['telepon'] ?? ''));

    if ($nama === '' || $nip === '' || $password === '' || $jabatan === '' || $unitKerja === '') {
        app_state_fail(422, 'Nama, NIP, password, jabatan, dan unit kerja wajib diisi.');
    }
    if (!preg_match('/^\d{8,30}$/', $nip)) {
        app_state_fail(422, 'NIP harus berupa angka (minimal 8 digit).');
    }
    if (strlen($password) < 6) {
        app_state_fail(422, 'Password minimal 6 karakter.');
    }
    if (mb_strlen($nama) > 150 || mb_strlen($jabatan) > 120 || mb_strlen($unitKerja) > 150) {
        app_state_fail(422, 'Panjang nama/jabatan/unit kerja melebihi batas.');
    }
    if ($kodeSatker !== '' && !preg_match('/^\d{6}$/', $kodeSatker)) {
        app_state_fail(422, 'Kode satker tidak valid.');
    }
    if ($email !== '' && filter_var($email, FILTER_VALIDATE_EMAIL) === false) {
        app_state_fail(422, 'Format email tidak valid.');
    }
    if ($tanggalLahir !== '' && !preg_match('/^\d{4}-\d{2}-\d{2}$/', $tanggalLahir)) {
        app_state_fail(422, 'Format tanggal lahir tidak valid (YYYY-MM-DD).');
    }

    // Kode satker mengikuti unit kerja terdaftar bila tidak dikirim.
    if ($kodeSatker === '') {
        $lookup = $pdo->prepare('SELECT `kode_satker` FROM `unit_kerja` WHERE `nama_unit` = ? LIMIT 1');
        $lookup->execute([$unitKerja]);
        $found = $lookup->fetch();
        $kodeSatker = $found ? (string)$found['kode_satker'] : '416610';
    }

    $dupUser = $pdo->prepare(
        "SELECT 1 FROM `users`
         WHERE `username` = ? OR REPLACE(`nip`, ' ', '') = ? LIMIT 1"
    );
    $dupUser->execute([$nip, $nip]);
    $dupPegawai = $pdo->prepare(
        "SELECT 1 FROM `pegawai`
         WHERE `username` = ? OR REPLACE(`nip`, ' ', '') = ? LIMIT 1"
    );
    $dupPegawai->execute([$nip, $nip]);
    if ($dupUser->fetch() || $dupPegawai->fetch()) {
        app_state_fail(409, 'NIP / Username tersebut sudah terdaftar di sistem.');
    }

    $insert = $pdo->prepare(
        'INSERT INTO `pegawai`
            (`nama`, `nip`, `username`, `password`, `tempat_lahir`, `tanggal_lahir`,
             `pangkat_golongan`, `jabatan`, `unit_kerja`, `kode_satker`, `status`, `email`, `telepon`)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );
    try {
        $insert->execute([
            mb_substr($nama, 0, 150),
            $nip,
            $nip,
            password_hash($password, PASSWORD_BCRYPT),
            $tempatLahir !== '' ? mb_substr($tempatLahir, 0, 100) : '-',
            $tanggalLahir !== '' ? $tanggalLahir : '1990-01-01',
            $pangkatGolongan !== '' ? mb_substr($pangkatGolongan, 0, 80) : '-',
            mb_substr($jabatan, 0, 120),
            mb_substr($unitKerja, 0, 150),
            $kodeSatker,
            'Menunggu Aktivasi',
            $email !== '' ? mb_substr($email, 0, 100) : null,
            $telepon !== '' ? mb_substr($telepon, 0, 30) : null,
        ]);
    } catch (PDOException $error) {
        if ($error->getCode() === '23000') {
            app_state_fail(409, 'NIP / Username tersebut sudah terdaftar di sistem.');
        }
        throw $error;
    }

    app_state_login_throttle_fail($pdo, $registerThrottleKey, 12);

    app_state_respond(200, ['ok' => true, 'username' => $nip]);
}


function app_state_presence_login(PDO $pdo): void
{
    $body = app_state_read_body();
    $username = trim((string)($body['username'] ?? ''));
    $password = (string)($body['password'] ?? '');

    if ($username === '' || $password === '') {
        app_state_fail(422, 'Username/NIP dan password wajib diisi.');
    }

    $throttleKey = app_state_login_throttle_key($username);
    app_state_login_throttle_assert($pdo, $throttleKey);

    $result = app_state_find_identity($pdo, $username, $password);
    if (empty($result['found'])) {
        app_state_login_throttle_fail($pdo, $throttleKey);
        if (!empty($result['pending'])) {
            app_state_fail(403, 'Akun Anda masih menunggu aktivasi dari Admin Pengelola atau Operator Unit Kerja.');
        }
        if (!empty($result['inactive'])) {
            app_state_fail(403, 'Akun Anda belum aktif. Hubungi Admin Pengelola untuk aktivasi.');
        }
        app_state_fail(401, 'Username / NIP atau Password salah.');
    }

    app_state_login_throttle_success($pdo, $throttleKey);

    $profile = $result['profile'];
    $pdo->exec('DELETE FROM `user_presence` WHERE `last_seen_at` < ' . $pdo->quote(
        date('Y-m-d H:i:s', time() - PRESENCE_RETENTION_SECONDS)
    ));

    $oldSessionKey = session_id();
    $staleThreshold = date('Y-m-d H:i:s', time() - PRESENCE_STALE_SECONDS);

    $cleanup = $pdo->prepare('DELETE FROM `user_presence` WHERE `session_key` = ?');
    $cleanup->execute([$oldSessionKey]);

    $duplicate = $pdo->prepare(
        'SELECT `username` FROM `user_presence`
         WHERE `user_id` = ? AND `session_key` <> ? AND `last_seen_at` >= ?
         LIMIT 1'
    );
    $duplicate->execute([$profile['id'], $oldSessionKey, $staleThreshold]);
    if ($duplicate->fetch()) {
        app_state_fail(
            409,
            'Akun ' . $profile['username'] . ' sedang aktif pada perangkat lain. Keluar terlebih dahulu dari perangkat tersebut.'
        );
    }

    session_regenerate_id(true);
    $sessionKey = session_id();
    $_SESSION['presence_user_id'] = $profile['id'];
    $_SESSION['presence_session_key'] = $sessionKey;
    $_SESSION['presence_profile'] = $profile;

    $now = date('Y-m-d H:i:s');
    $insert = $pdo->prepare(
        'INSERT INTO `user_presence`
            (`session_key`, `user_id`, `username`, `nama`, `role`, `kode_satker`, `unit_kerja`, `login_at`, `last_seen_at`)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
            `user_id` = VALUES(`user_id`),
            `username` = VALUES(`username`),
            `nama` = VALUES(`nama`),
            `role` = VALUES(`role`),
            `kode_satker` = VALUES(`kode_satker`),
            `unit_kerja` = VALUES(`unit_kerja`),
            `last_seen_at` = VALUES(`last_seen_at`)'
    );
    $insert->execute([
        $sessionKey,
        $profile['id'],
        $profile['username'],
        $profile['nama'],
        $profile['role'],
        $profile['kodeSatker'] !== '' ? $profile['kodeSatker'] : '416610',
        $profile['unitKerja'] !== '' ? $profile['unitKerja'] : null,
        $now,
        $now,
    ]);

    app_state_respond(200, ['ok' => true, 'user' => $profile]);
}

function app_state_presence_session(PDO $pdo): void
{
    $sessionKey = app_state_current_presence_key();
    $stmt = $pdo->prepare(
        'SELECT `user_id`, `username`, `nama`, `role`, `kode_satker`, `unit_kerja`, `last_seen_at`
         FROM `user_presence` WHERE `session_key` = ? LIMIT 1'
    );
    $stmt->execute([$sessionKey]);
    $presence = $stmt->fetch();

    if (!$presence) {
        app_state_clear_session();
        app_state_respond(200, ['user' => null]);
    }

    $lastSeen = strtotime((string)$presence['last_seen_at']);
    if ($lastSeen === false || (time() - $lastSeen) > PRESENCE_SESSION_IDLE_SECONDS) {
        $pdo->prepare('DELETE FROM `user_presence` WHERE `session_key` = ?')->execute([$sessionKey]);
        app_state_clear_session();
        app_state_respond(200, ['user' => null]);
    }

    $pdo->prepare('UPDATE `user_presence` SET `last_seen_at` = ? WHERE `session_key` = ?')
        ->execute([date('Y-m-d H:i:s'), $sessionKey]);

    $profile = null;
    $username = (string)$presence['username'];
    $cleanNip = preg_replace('/\s+/', '', $username) ?: $username;

    $lookup = $pdo->prepare("SELECT * FROM `users` WHERE `username` = ? OR REPLACE(`nip`, ' ', '') = ? LIMIT 1");
    $lookup->execute([$username, $cleanNip]);
    $row = $lookup->fetch();
    if ($row) {
        $profile = app_state_profile_from_user($pdo, $row);
    } else {
        $lookup = $pdo->prepare("SELECT * FROM `pegawai` WHERE `username` = ? OR REPLACE(`nip`, ' ', '') = ? LIMIT 1");
        $lookup->execute([$username, $cleanNip]);
        $row = $lookup->fetch();
        if ($row) {
            $profile = app_state_profile_from_pegawai($pdo, $row);
        }
    }

    if ($profile === null) {
        $stored = $_SESSION['presence_profile'] ?? null;
        $profile = is_array($stored) && !empty($stored['username']) ? $stored : null;
    } else {
        $_SESSION['presence_profile'] = $profile;
    }

    app_state_respond(200, ['user' => $profile]);
}

function app_state_presence_heartbeat(PDO $pdo): void
{
    $sessionKey = app_state_current_presence_key();
    $stmt = $pdo->prepare('SELECT `session_key` FROM `user_presence` WHERE `session_key` = ? LIMIT 1');
    $stmt->execute([$sessionKey]);
    if (!$stmt->fetch()) {
        app_state_clear_session();
        app_state_fail(401, 'Sesi login tidak ditemukan atau sudah berakhir. Silakan masuk kembali.');
    }

    $pdo->prepare('UPDATE `user_presence` SET `last_seen_at` = ? WHERE `session_key` = ?')
        ->execute([date('Y-m-d H:i:s'), $sessionKey]);

    app_state_respond(200, ['ok' => true]);
}

function app_state_presence_logout(PDO $pdo): void
{
    $sessionKey = app_state_current_presence_key();
    $pdo->prepare('DELETE FROM `user_presence` WHERE `session_key` = ?')->execute([$sessionKey]);
    app_state_clear_session();
    app_state_respond(200, ['ok' => true]);
}

function app_state_presence_list(PDO $pdo): void
{
    $current = app_state_require_presence($pdo);
    if (($current['role'] ?? '') !== 'admin') {
        app_state_fail(403, 'Hanya Admin Pengelola yang dapat melihat daftar user aktif.');
    }

    $staleThreshold = date('Y-m-d H:i:s', time() - PRESENCE_STALE_SECONDS);

    $pdo->prepare('DELETE FROM `user_presence` WHERE `last_seen_at` < ?')
        ->execute([date('Y-m-d H:i:s', time() - PRESENCE_RETENTION_SECONDS)]);

    $stmt = $pdo->prepare(
        'SELECT `user_id`, `username`, `nama`, `role`, `kode_satker`, `unit_kerja`, `login_at`, `last_seen_at`
         FROM `user_presence` WHERE `last_seen_at` >= ? ORDER BY `last_seen_at` DESC'
    );
    $stmt->execute([$staleThreshold]);

    $users = [];
    foreach ($stmt->fetchAll() as $row) {
        $users[] = [
            'id' => (string)$row['user_id'],
            'username' => (string)$row['username'],
            'nama' => (string)$row['nama'],
            'role' => (string)$row['role'],
            'kodeSatker' => (string)($row['kode_satker'] ?? '416610'),
            'unitKerja' => (string)($row['unit_kerja'] ?? ''),
            'loginAt' => date('c', strtotime((string)$row['login_at'])),
            'lastSeenAt' => date('c', strtotime((string)$row['last_seen_at'])),
        ];
    }

    app_state_respond(200, ['users' => $users]);
}

// ---------------------------------------------------------------------------
// Router utama
// ---------------------------------------------------------------------------

try {
    app_state_ensure_schema($pdo);
} catch (Throwable $error) {
    $ref = bin2hex(random_bytes(4));
    error_log('app_state.php schema error [' . $ref . ']: ' . $error->getMessage());
    app_state_fail(500, 'Tabel database belum siap. Hubungi administrator. Kode: ' . $ref);
}

$method = strtoupper((string)($_SERVER['REQUEST_METHOD'] ?? 'GET'));
$resource = (string)($_GET['resource'] ?? '');
$action = (string)($_GET['action'] ?? '');

if ($resource === 'presence') {
    if ($method === 'GET') {
        if ($action === '' || $action === 'session') {
            app_state_presence_session($pdo);
        }
        if ($action === 'list') {
            app_state_presence_list($pdo);
        }
        app_state_fail(405, 'Action GET tidak dikenali.');
    }

    if ($method !== 'POST') {
        app_state_fail(405, 'Resource presence hanya menerima GET atau POST.');
    }

    switch ($action) {
        case 'login':
            app_state_presence_login($pdo);
            break;
        case 'heartbeat':
            app_state_presence_heartbeat($pdo);
            break;
        case 'logout':
            app_state_presence_logout($pdo);
            break;
        default:
            app_state_fail(405, 'Action presence tidak dikenali.');
    }
}

if ($resource === 'units') {
    if ($method !== 'GET') {
        app_state_fail(405, 'Resource units hanya menerima GET.');
    }
    app_state_public_units($pdo);
}

if ($resource === 'register') {
    if ($method !== 'POST') {
        app_state_fail(405, 'Resource register hanya menerima POST.');
    }
    app_state_register_pegawai($pdo);
}

if ($resource !== '') {
    app_state_fail(404, 'Resource tidak ditemukan.');
}

if ($method === 'GET') {
    app_state_require_presence($pdo);
    app_state_respond(200, ['data' => app_state_load_state($pdo)]);
}

if ($method === 'POST' || $method === 'PUT') {
    app_state_require_presence($pdo);

    $body = app_state_read_body();
    $state = $body['data'] ?? null;

    if (!is_array($state) || !app_state_is_valid($state)) {
        app_state_fail(422, 'Struktur data aplikasi tidak sesuai (unitKerja, anggaran, pegawai, pejabat, satuanBiaya, perjalananDinas, users wajib berupa array).');
    }

    app_state_save_state($pdo, $state);
    app_state_respond(200, ['data' => app_state_load_state($pdo)]);
}

app_state_fail(405, 'Metode HTTP tidak didukung.');
