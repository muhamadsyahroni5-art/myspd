<?php
declare(strict_types=1);

/**
 * app_state_store.php — Sinkronisasi dua arah antara state aplikasi React
 * dan tabel relasional MySQL.
 *
 * GET  : app_state_load_state()  membaca tabel -> struktur state React
 * PUT  : app_state_save_state()  menulis struktur state React -> tabel
 */

const APP_STATE_PASSWORD_MASK = '********';

// ---------------------------------------------------------------------------
// Helper nilai
// ---------------------------------------------------------------------------

function app_state_str($value): string
{
    return is_scalar($value) ? trim((string)$value) : '';
}

function app_state_text($value): string
{
    return is_scalar($value) ? (string)$value : '';
}

function app_state_float($value): float
{
    return is_numeric($value) ? (float)$value : 0.0;
}

function app_state_int($value): int
{
    return is_numeric($value) ? (int)$value : 0;
}

function app_state_bool($value): int
{
    return !empty($value) ? 1 : 0;
}

function app_state_date_value($value): ?string
{
    $raw = app_state_str($value);
    if ($raw === '') {
        return null;
    }
    $timestamp = strtotime($raw);
    return $timestamp === false ? null : date('Y-m-d', $timestamp);
}

function app_state_iso(?string $value): string
{
    if ($value === null || $value === '') {
        return '';
    }
    $timestamp = strtotime($value);
    return $timestamp === false ? '' : date('c', $timestamp);
}

function app_state_json_decode(?string $raw): array
{
    if ($raw === null || $raw === '') {
        return [];
    }
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : [];
}

function app_state_json_encode_value($value): ?string
{
    if (!is_array($value) || $value === []) {
        return null;
    }
    $json = json_encode($value, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    return $json === false || $json === '[]' ? null : $json;
}

// ---------------------------------------------------------------------------
// Pemetaan ID React <-> ID MySQL
// ---------------------------------------------------------------------------

function app_state_map_get(PDO $pdo, string $entity, string $reactId): ?int
{
    $stmt = $pdo->prepare(
        'SELECT `mysql_id` FROM `react_relational_map` WHERE `entity_type` = ? AND `react_id` = ? LIMIT 1'
    );
    $stmt->execute([$entity, $reactId]);
    $value = $stmt->fetchColumn();
    return $value === false ? null : (int)$value;
}

function app_state_map_set(PDO $pdo, string $entity, string $reactId, int $mysqlId): void
{
    $stmt = $pdo->prepare(
        'INSERT INTO `react_relational_map` (`entity_type`, `react_id`, `mysql_id`) VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE `mysql_id` = VALUES(`mysql_id`)'
    );
    $stmt->execute([$entity, $reactId, $mysqlId]);
}

function app_state_map_react_id(PDO $pdo, string $entity, int $mysqlId, string $prefix): string
{
    $stmt = $pdo->prepare(
        'SELECT `react_id` FROM `react_relational_map`
         WHERE `entity_type` = ? AND `mysql_id` = ? ORDER BY `react_id` LIMIT 1'
    );
    $stmt->execute([$entity, $mysqlId]);
    $existing = $stmt->fetchColumn();
    if ($existing !== false) {
        return (string)$existing;
    }

    $candidate = $prefix . $mysqlId;
    $check = $pdo->prepare(
        'SELECT `mysql_id` FROM `react_relational_map` WHERE `entity_type` = ? AND `react_id` = ? LIMIT 1'
    );
    $check->execute([$entity, $candidate]);
    if ($check->fetchColumn() !== false) {
        $candidate = $prefix . 'db-' . $mysqlId;
    }

    app_state_map_set($pdo, $entity, $candidate, $mysqlId);
    return $candidate;
}

/**
 * @return array<int, string> mysql_id => react_id
 */
function app_state_mysql_to_react_map(PDO $pdo, string $entity): array
{
    $stmt = $pdo->prepare(
        'SELECT `mysql_id`, `react_id` FROM `react_relational_map` WHERE `entity_type` = ?'
    );
    $stmt->execute([$entity]);
    $result = [];
    foreach ($stmt->fetchAll() as $row) {
        $result[(int)$row['mysql_id']] = (string)$row['react_id'];
    }
    return $result;
}

// ---------------------------------------------------------------------------
// LOAD: tabel -> state React
// ---------------------------------------------------------------------------

function app_state_load_users(PDO $pdo): array
{
    $rows = $pdo->query('SELECT * FROM `users` ORDER BY `id`')->fetchAll();
    $result = [];
    foreach ($rows as $row) {
        $result[] = [
            'id' => app_state_map_react_id($pdo, 'user', (int)$row['id'], 'usr-'),
            'username' => (string)$row['username'],
            'password' => APP_STATE_PASSWORD_MASK,
            'nama' => (string)$row['nama_lengkap'],
            'nip' => (string)$row['nip'],
            'role' => (string)$row['role'],
            'jabatan' => (string)$row['jabatan'],
            'unitKerja' => (string)($row['unit_kerja'] ?? ''),
            'kodeSatker' => (string)($row['kode_satker'] ?? '416610'),
            'tempatLahir' => (string)($row['tempat_lahir'] ?? ''),
            'tanggalLahir' => (string)($row['tanggal_lahir'] ?? ''),
            'pangkatGolongan' => (string)($row['pangkat_golongan'] ?? ''),
            'email' => (string)($row['email'] ?? ''),
            'telepon' => (string)($row['telepon'] ?? ''),
            'fotoProfil' => (string)($row['foto_profil'] ?? ''),
            'statusAktif' => (bool)$row['status_aktif'],
            'createdAt' => app_state_iso($row['created_at'] ?? null),
        ];
    }
    return $result;
}

function app_state_load_unit_kerja(PDO $pdo): array
{
    $rows = $pdo->query('SELECT * FROM `unit_kerja` ORDER BY `id`')->fetchAll();
    $result = [];
    foreach ($rows as $row) {
        $result[] = [
            'id' => app_state_map_react_id($pdo, 'unit_kerja', (int)$row['id'], 'uk-'),
            'kode' => (string)$row['kode_unit'],
            'nama' => (string)$row['nama_unit'],
            'kodeSatker' => (string)($row['kode_satker'] ?? '416610'),
            'kepalaUnit' => (string)($row['kepala_unit'] ?? ''),
            'nipKepala' => (string)($row['nip_kepala'] ?? ''),
            'jabatanKepala' => (string)($row['jabatan_kepala'] ?? ''),
            'statusAktif' => (bool)$row['status_aktif'],
        ];
    }
    return $result;
}

function app_state_load_anggaran(PDO $pdo): array
{
    $rows = $pdo->query('SELECT * FROM `anggaran_satker` ORDER BY `id`')->fetchAll();
    $result = [];
    foreach ($rows as $row) {
        $result[] = [
            'id' => app_state_map_react_id($pdo, 'anggaran', (int)$row['id'], 'ang-'),
            'tahunAnggaran' => (string)$row['tahun_anggaran'],
            'kodeSatker' => (string)$row['kode_satker'],
            'namaSatker' => (string)$row['nama_satker'],
            'unitKerja' => (string)$row['unit_kerja'],
            'namaKegiatan' => (string)$row['nama_kegiatan'],
            'pagu524111' => (float)$row['pagu_524111'],
            'pagu524113' => (float)$row['pagu_524113'],
            'pagu524114' => (float)$row['pagu_524114'],
            'pagu524119' => (float)$row['pagu_524119'],
            'realisasiManual' => (float)$row['realisasi_manual'],
            'keterangan' => (string)($row['keterangan'] ?? ''),
            'updatedAt' => app_state_iso($row['updated_at'] ?? null),
        ];
    }
    return $result;
}

function app_state_load_pegawai(PDO $pdo): array
{
    $rows = $pdo->query('SELECT * FROM `pegawai` ORDER BY `id`')->fetchAll();
    $result = [];
    foreach ($rows as $row) {
        $result[] = [
            'id' => app_state_map_react_id($pdo, 'pegawai', (int)$row['id'], 'peg-'),
            'nama' => (string)$row['nama'],
            'nip' => (string)$row['nip'],
            'username' => (string)$row['username'],
            'password' => APP_STATE_PASSWORD_MASK,
            'tempatLahir' => (string)$row['tempat_lahir'],
            'tanggalLahir' => (string)$row['tanggal_lahir'],
            'pangkatGolongan' => (string)$row['pangkat_golongan'],
            'jabatan' => (string)$row['jabatan'],
            'unitKerja' => (string)$row['unit_kerja'],
            'kodeSatker' => (string)($row['kode_satker'] ?? '416610'),
            'status' => (string)$row['status'],
            'email' => (string)($row['email'] ?? ''),
            'telepon' => (string)($row['telepon'] ?? ''),
            'fotoProfil' => (string)($row['foto_profil'] ?? ''),
        ];
    }
    return $result;
}

function app_state_load_pejabat(PDO $pdo): array
{
    $rows = $pdo->query('SELECT * FROM `pejabat` ORDER BY `id`')->fetchAll();
    $result = [];
    foreach ($rows as $row) {
        $result[] = [
            'id' => app_state_map_react_id($pdo, 'pejabat', (int)$row['id'], 'pej-'),
            'nama' => (string)$row['nama'],
            'nip' => (string)$row['nip'],
            'pangkatGolongan' => (string)$row['pangkat_golongan'],
            'jabatan' => (string)$row['jabatan'],
            'satuanKerja' => (string)$row['satuan_kerja'],
            'kodeSatker' => (string)($row['kode_satker'] ?? '416610'),
            'statusAktif' => (bool)$row['status_aktif'],
        ];
    }
    return $result;
}

function app_state_load_satuan_biaya(PDO $pdo): array
{
    $rows = $pdo->query('SELECT * FROM `satuan_biaya` ORDER BY `id`')->fetchAll();
    $result = [];
    foreach ($rows as $row) {
        $result[] = [
            'id' => app_state_map_react_id($pdo, 'satuan_biaya', (int)$row['id'], 'sb-'),
            'kategori' => (string)$row['kategori'],
            'kotaTujuan' => (string)$row['kota_tujuan'],
            'jarakKm' => $row['jarak_km'] === null ? null : (int)$row['jarak_km'],
            'biayaTransport' => (float)$row['biaya_transport'],
            'uangHarian' => (float)$row['uang_harian'],
            'uangHarianLumpsum' => (float)$row['uang_harian_lumpsum'],
            'penginapanStandar' => (float)$row['penginapan_standar'],
            'penginapanLumpsum30' => (float)$row['penginapan_lumpsum_30'],
            'keterangan' => (string)($row['keterangan'] ?? ''),
        ];
    }
    return $result;
}

function app_state_load_perjalanan(PDO $pdo): array
{
    $pegawaiToReact = app_state_mysql_to_react_map($pdo, 'pegawai');
    $pejabatToReact = app_state_mysql_to_react_map($pdo, 'pejabat');

    $rows = $pdo->query(
        'SELECT pd.*,
                pg.nama AS peg_nama, pg.nip AS peg_nip, pg.pangkat_golongan AS peg_pangkat,
                pg.jabatan AS peg_jabatan, pg.unit_kerja AS peg_unit,
                pj.nama AS ppk_nama, pj.nip AS ppk_nip, pj.jabatan AS ppk_jabatan
         FROM `perjalanan_dinas` pd
         LEFT JOIN `pegawai` pg ON pg.id = pd.pegawai_id
         LEFT JOIN `pejabat` pj ON pj.id = pd.ppk_id
         ORDER BY pd.id'
    )->fetchAll();

    if ($rows === []) {
        return [];
    }

    $pengikutBySpd = [];
    foreach ($pdo->query('SELECT * FROM `pengikut_spd` ORDER BY `id`')->fetchAll() as $row) {
        $pengikutBySpd[(int)$row['spd_id']][] = [
            'id' => app_state_map_react_id($pdo, 'pengikut', (int)$row['id'], 'pgu-'),
            'nama' => (string)$row['nama'],
            'nip' => (string)($row['nip'] ?? ''),
            'tanggalLahir' => (string)($row['tanggal_lahir'] ?? ''),
            'pangkatGolongan' => (string)($row['pangkat_golongan'] ?? ''),
            'keterangan' => (string)($row['keterangan'] ?? ''),
        ];
    }

    $fotoByLaporan = [];
    foreach ($pdo->query('SELECT * FROM `foto_dokumentasi` ORDER BY `id`')->fetchAll() as $row) {
        $fotoByLaporan[(int)$row['laporan_id']][] = [
            'id' => app_state_map_react_id($pdo, 'foto', (int)$row['id'], 'foto-'),
            'url' => (string)($row['data_url'] ?? ''),
            'judul' => (string)$row['judul_foto'],
            'tanggal' => (string)($row['tanggal_foto'] ?? ''),
            'lokasi' => (string)($row['lokasi'] ?? ''),
        ];
    }

    $laporanBySpd = [];
    foreach ($pdo->query('SELECT * FROM `laporan_perjalanan` ORDER BY `id`')->fetchAll() as $row) {
        app_state_map_react_id($pdo, 'laporan', (int)$row['id'], 'lap-');
        $laporanBySpd[(int)$row['spd_id']] = [
            'dasarHukum' => (string)$row['dasar_hukum'],
            'maksudTujuan' => (string)$row['maksud_tujuan'],
            'waktuPelaksanaan' => (string)$row['waktu_pelaksanaan'],
            'tempatKegiatan' => (string)$row['tempat_kegiatan'],
            'pejabatDitemui' => (string)($row['pejabat_ditemui'] ?? ''),
            'hasilPelaksanaan' => (string)$row['hasil_pelaksanaan'],
            'hambatanPermasalahan' => (string)($row['hambatan_permasalahan'] ?? ''),
            'tindakLanjutSaran' => (string)($row['tindak_lanjut_saran'] ?? ''),
            'tanggalLaporan' => (string)$row['tanggal_laporan'],
            'statusLaporan' => (string)($row['status_laporan'] ?? 'SELESAI'),
            'fotoDokumentasi' => $fotoByLaporan[(int)$row['id']] ?? [],
        ];
    }

    $rincianByLpj = [];
    foreach ($pdo->query('SELECT * FROM `rincian_biaya_personil` ORDER BY `id`')->fetchAll() as $row) {
        $rincianByLpj[(int)$row['lpj_id']][] = [
            'id' => app_state_map_react_id($pdo, 'rincian', (int)$row['id'], 'rpp-'),
            'peran' => (string)$row['peran'],
            'nama' => (string)$row['nama'],
            'nip' => (string)($row['nip'] ?? ''),
            'pangkatGolongan' => (string)($row['pangkat_golongan'] ?? ''),
            'jabatanAtauKeterangan' => (string)($row['jabatan_atau_keterangan'] ?? ''),
            'uangHarianPerHari' => (float)$row['uang_harian_per_hari'],
            'lamaHari' => (int)$row['lama_hari'],
            'totalUangHarian' => (float)$row['total_uang_harian'],
            'biayaTransport' => (float)$row['biaya_transport'],
            'jenisPenginapan' => (string)$row['jenis_penginapan'],
            'biayaPenginapan' => (float)$row['biaya_penginapan'],
            'biayaLainLain' => (float)$row['biaya_lain_lain'],
            'totalBiaya' => (float)$row['total_biaya'],
            'akunUangHarian' => (string)($row['akun_uang_harian'] ?? ''),
            'akunTransport' => (string)($row['akun_transport'] ?? ''),
            'akunPenginapan' => (string)($row['akun_penginapan'] ?? ''),
        ];
    }

    $riilByLpj = [];
    foreach ($pdo->query('SELECT * FROM `pengeluaran_riil` ORDER BY `lpj_id`, `no_urut`, `id`')->fetchAll() as $row) {
        $riilByLpj[(int)$row['lpj_id']][] = [
            'id' => app_state_map_react_id($pdo, 'riil', (int)$row['id'], 'priil-'),
            'no' => (int)$row['no_urut'],
            'uraian' => (string)$row['uraian'],
            'jumlah' => (float)$row['jumlah'],
            'keterangan' => (string)($row['keterangan'] ?? ''),
        ];
    }

    $keuanganBySpd = [];
    foreach ($pdo->query('SELECT * FROM `lpj_keuangan` ORDER BY `id`')->fetchAll() as $row) {
        $lpjId = (int)$row['id'];
        app_state_map_react_id($pdo, 'lpj', $lpjId, 'lpj-');
        $keuanganBySpd[(int)$row['spd_id']] = [
            'nomorKwitansi' => (string)$row['nomor_kwitansi'],
            'tanggalKwitansi' => (string)$row['tanggal_kwitansi'],
            'uangHarianPerHari' => (float)$row['uang_harian_per_hari'],
            'totalUangHarian' => (float)$row['total_uang_harian'],
            'biayaTransport' => (float)$row['biaya_transport'],
            'jenisPenginapan' => (string)$row['jenis_penginapan'],
            'biayaPenginapan' => (float)$row['biaya_penginapan'],
            'biayaLainLain' => (float)$row['biaya_lain_lain'],
            'totalBiaya' => (float)$row['total_biaya'],
            'terbilang' => (string)$row['terbilang'],
            'daftarRiil' => $riilByLpj[$lpjId] ?? [],
            'totalRiil' => (float)$row['total_riil'],
            'catatanKeuangan' => (string)($row['catatan_keuangan'] ?? ''),
            'pembebananPerAkun' => app_state_json_decode($row['pembebanan_per_akun'] ?? null),
            'akunUangHarian' => (string)($row['akun_uang_harian'] ?? ''),
            'akunTransport' => (string)($row['akun_transport'] ?? ''),
            'akunPenginapan' => (string)($row['akun_penginapan'] ?? ''),
            'rincianPerPersonil' => $rincianByLpj[$lpjId] ?? [],
            'statusVerifikasi' => (string)($row['status_verifikasi'] ?? 'MENUNGGU_VERIFIKASI'),
            'diverifikasiOleh' => (string)($row['diverifikasi_oleh'] ?? ''),
            'tanggalVerifikasi' => (string)($row['tanggal_verifikasi'] ?? ''),
            'catatanVerifikasi' => (string)($row['catatan_verifikasi'] ?? ''),
            'ppkValidasiPembayaran' => (bool)$row['ppk_validasi_pembayaran'],
            'ppkValidasiOleh' => (string)($row['ppk_validasi_oleh'] ?? ''),
            'ppkValidasiTanggal' => (string)($row['ppk_validasi_tanggal'] ?? ''),
            'bendaharaVerified' => (bool)$row['bendahara_verified'],
            'bendaharaVerifiedOleh' => (string)($row['bendahara_verified_oleh'] ?? ''),
            'bendaharaVerifiedTanggal' => (string)($row['bendahara_verified_tanggal'] ?? ''),
            'tanggalPembayaran' => (string)($row['tanggal_pembayaran'] ?? ''),
        ];
    }

    $result = [];
    foreach ($rows as $row) {
        $spdId = (int)$row['id'];
        $result[] = [
            'id' => app_state_map_react_id($pdo, 'perjalanan', $spdId, 'spd-'),
            'nomorSpd' => (string)$row['nomor_spd'],
            'nomorSuratTugas' => (string)$row['nomor_st'],
            'tanggalSuratTugas' => (string)($row['tanggal_st'] ?? ''),
            'lembarKe' => (string)($row['lembar_ke'] ?? 'I'),
            'kodeNo' => (string)($row['kode_no'] ?? ''),
            'tanggalSpd' => (string)$row['tanggal_spd'],
            'pegawaiId' => $pegawaiToReact[(int)$row['pegawai_id']] ?? '',
            'namaPegawai' => (string)($row['peg_nama'] ?? ''),
            'nip' => (string)($row['peg_nip'] ?? ''),
            'pangkatGolongan' => (string)($row['peg_pangkat'] ?? ''),
            'jabatan' => (string)($row['peg_jabatan'] ?? ''),
            'unitKerja' => (string)($row['peg_unit'] ?? ''),
            'tingkatBiaya' => (string)($row['tingkat_biaya'] ?? 'C'),
            'kelasPerjalanan' => (string)($row['kelas_perjalanan'] ?? 'Ekonomi'),
            'maksudTujuan' => (string)$row['maksud_tujuan'],
            'alatAngkutan' => (string)($row['alat_angkutan'] ?? ''),
            'dariKabKota' => (string)($row['dari_kab_kota'] ?? ''),
            'keKabKota' => (string)$row['ke_kab_kota'],
            'tanggalBerangkat' => (string)$row['tanggal_berangkat'],
            'tanggalKembali' => (string)$row['tanggal_kembali'],
            'lamaHari' => (int)$row['lama_hari'],
            'kodeSatker' => (string)($row['kode_satker'] ?? '416610'),
            'instansiPembeban' => (string)($row['instansi_pembeban'] ?? ''),
            'kodeAkun' => (string)($row['kode_akun'] ?? '524111'),
            'akunUangHarian' => (string)($row['akun_uang_harian'] ?? ''),
            'akunTransport' => (string)($row['akun_transport'] ?? ''),
            'akunPenginapan' => (string)($row['akun_penginapan'] ?? ''),
            'pembebananPerAkun' => app_state_json_decode($row['pembebanan_per_akun'] ?? null),
            'namaKegiatan' => (string)($row['nama_kegiatan'] ?? ''),
            'sumberAnggaran' => (string)($row['sumber_anggaran'] ?? ''),
            'ppkId' => $pejabatToReact[(int)$row['ppk_id']] ?? '',
            'namaPpk' => (string)($row['ppk_nama'] ?? ''),
            'nipPpk' => (string)($row['ppk_nip'] ?? ''),
            'jabatanPpk' => (string)($row['ppk_jabatan'] ?? ''),
            'kpaNama' => (string)($row['kpa_nama'] ?? ''),
            'kpaNip' => (string)($row['kpa_nip'] ?? ''),
            'bendaharaNama' => (string)($row['bendahara_nama'] ?? ''),
            'bendaharaNip' => (string)($row['bendahara_nip'] ?? ''),
            'penandatanganLembar2Id' => (string)($row['penandatangan_lembar2_id'] ?? ''),
            'penandatanganLembar2Nama' => (string)($row['penandatangan_lembar2_nama'] ?? ''),
            'penandatanganLembar2Nip' => (string)($row['penandatangan_lembar2_nip'] ?? ''),
            'penandatanganLembar2Jabatan' => (string)($row['penandatangan_lembar2_jabatan'] ?? ''),
            'isAnKepalaKantor' => (bool)$row['is_an_kepala_kantor'],
            'pengikut' => $pengikutBySpd[$spdId] ?? [],
            'keteranganLain' => (string)($row['catatan_lain'] ?? ''),
            'status' => (string)$row['status'],
            'suratUndanganNama' => (string)($row['surat_undangan_nama'] ?? ''),
            'suratUndanganDataUrl' => (string)($row['surat_undangan_data_url'] ?? ''),
            'suratUndanganUploadedAt' => (string)($row['surat_undangan_uploaded_at'] ?? ''),
            'nomorUndangan' => (string)($row['nomor_undangan'] ?? ''),
            'perihalUndangan' => (string)($row['perihal_undangan'] ?? ''),
            'suratTugasTteNama' => (string)($row['surat_tugas_tte_nama'] ?? ''),
            'suratTugasTteDataUrl' => (string)($row['surat_tugas_tte_data_url'] ?? ''),
            'suratTugasTteUploadedAt' => (string)($row['surat_tugas_tte_uploaded_at'] ?? ''),
            'laporan' => $laporanBySpd[$spdId] ?? null,
            'keuangan' => $keuanganBySpd[$spdId] ?? null,
            'createdAt' => app_state_iso($row['created_at'] ?? null),
            'updatedAt' => app_state_iso($row['updated_at'] ?? null),
        ];
    }
    return $result;
}

function app_state_relational_empty(PDO $pdo): bool
{
    $tables = ['users', 'unit_kerja', 'pegawai', 'pejabat', 'satuan_biaya', 'perjalanan_dinas'];
    $total = 0;
    foreach ($tables as $table) {
        $total += (int)$pdo->query('SELECT COUNT(*) FROM `' . $table . '`')->fetchColumn();
    }
    return $total === 0;
}

function app_state_load_state(PDO $pdo): ?array
{
    if (app_state_relational_empty($pdo)) {
        return null;
    }

    return [
        'unitKerja' => app_state_load_unit_kerja($pdo),
        'anggaran' => app_state_load_anggaran($pdo),
        'pegawai' => app_state_load_pegawai($pdo),
        'pejabat' => app_state_load_pejabat($pdo),
        'satuanBiaya' => app_state_load_satuan_biaya($pdo),
        'perjalananDinas' => app_state_load_perjalanan($pdo),
        'users' => app_state_load_users($pdo),
    ];
}

// ---------------------------------------------------------------------------
// SAVE: state React -> tabel
// ---------------------------------------------------------------------------

function app_state_write_row(PDO $pdo, string $table, array $data, ?int $id): int
{
    if ($data === []) {
        if ($id !== null) {
            return $id;
        }
        throw new RuntimeException('Data baris kosong untuk tabel ' . $table . '.');
    }

    if ($id !== null) {
        $sets = [];
        foreach (array_keys($data) as $column) {
            $sets[] = '`' . $column . '` = ?';
        }
        $values = array_values($data);
        $values[] = $id;
        $stmt = $pdo->prepare('UPDATE `' . $table . '` SET ' . implode(', ', $sets) . ' WHERE `id` = ?');
        $stmt->execute($values);

        if ($stmt->rowCount() > 0) {
            return $id;
        }

        $check = $pdo->prepare('SELECT COUNT(*) FROM `' . $table . '` WHERE `id` = ?');
        $check->execute([$id]);
        if ((int)$check->fetchColumn() > 0) {
            return $id;
        }
    }

    $columns = [];
    foreach (array_keys($data) as $column) {
        $columns[] = '`' . $column . '`';
    }
    $placeholders = implode(', ', array_fill(0, count($data), '?'));
    $stmt = $pdo->prepare(
        'INSERT INTO `' . $table . '` (' . implode(', ', $columns) . ') VALUES (' . $placeholders . ')'
    );
    $stmt->execute(array_values($data));
    return (int)$pdo->lastInsertId();
}

/**
 * @param array<int, int> $keepIds
 */
function app_state_delete_missing(PDO $pdo, string $table, array $keepIds): void
{
    $keepIds = array_values(array_unique(array_map('intval', $keepIds)));
    if ($keepIds === []) {
        $pdo->exec('DELETE FROM `' . $table . '`');
        return;
    }
    $placeholders = implode(', ', array_fill(0, count($keepIds), '?'));
    $stmt = $pdo->prepare('DELETE FROM `' . $table . '` WHERE `id` NOT IN (' . $placeholders . ')');
    $stmt->execute($keepIds);
}

/**
 * Bersihkan pemetaan lama yang baris MySQL-nya sudah tidak ada.
 */
function app_state_prune_maps(PDO $pdo, string $entity, string $table): void
{
    $stmt = $pdo->prepare(
        'DELETE m FROM `react_relational_map` m
         LEFT JOIN `' . $table . '` t ON t.`id` = m.`mysql_id`
         WHERE m.`entity_type` = ? AND t.`id` IS NULL'
    );
    $stmt->execute([$entity]);
}

/**
 * Ambil ID MySQL untuk setiap item React yang sudah pernah tersimpan.
 *
 * @param array<int, mixed> $items
 * @return array<int, int>
 */function app_state_existing_ids(PDO $pdo, array $items, string $entity): array
{
    $ids = [];
    foreach ($items as $item) {
        if (!is_array($item)) {
            continue;
        }
        $reactId = app_state_str($item['id'] ?? '');
        if ($reactId === '') {
            continue;
        }
        $mysqlId = app_state_map_get($pdo, $entity, $reactId);
        if ($mysqlId !== null) {
            $ids[] = $mysqlId;
        }
    }
    return $ids;
}

function app_state_password_needs_hash(string $password): bool
{
    $password = trim($password);
    return $password !== '' && $password !== APP_STATE_PASSWORD_MASK;
}

function app_state_sync_users(PDO $pdo, array $items): void
{
    foreach ($items as $item) {
        if (!is_array($item)) {
            continue;
        }
        $reactId = app_state_str($item['id'] ?? '');
        if ($reactId === '') {
            $reactId = 'usr-' . bin2hex(random_bytes(4));
        }
        $existing = app_state_map_get($pdo, 'user', $reactId);
        $role = app_state_str($item['role'] ?? 'pegawai');
        if (!in_array($role, ['admin', 'operator', 'ppk', 'bendahara', 'pegawai'], true)) {
            $role = 'pegawai';
        }

        $data = [
            'username' => app_state_str($item['username'] ?? ''),
            'nama_lengkap' => app_state_str($item['nama'] ?? ''),
            'nip' => app_state_str($item['nip'] ?? ''),
            'role' => $role,
            'jabatan' => app_state_str($item['jabatan'] ?? '') ?: 'Pengguna My SPD',
            'unit_kerja' => app_state_str($item['unitKerja'] ?? ''),
            'kode_satker' => app_state_str($item['kodeSatker'] ?? '') ?: '416610',
            'email' => app_state_str($item['email'] ?? '') ?: null,
            'telepon' => app_state_str($item['telepon'] ?? '') ?: null,
            'status_aktif' => app_state_bool($item['statusAktif'] ?? true),
            'tempat_lahir' => app_state_str($item['tempatLahir'] ?? '') ?: null,
            'tanggal_lahir' => app_state_date_value($item['tanggalLahir'] ?? null),
            'pangkat_golongan' => app_state_str($item['pangkatGolongan'] ?? '') ?: null,
            'foto_profil' => app_state_text($item['fotoProfil'] ?? '') ?: null,
        ];

        if ($data['username'] === '') {
            $data['username'] = $data['nip'] !== ''
                ? preg_replace('/\s+/', '', $data['nip'])
                : 'user' . bin2hex(random_bytes(3));
        }

        $password = (string)($item['password'] ?? '');
        if (app_state_password_needs_hash($password)) {
            $data['password'] = password_hash($password, PASSWORD_BCRYPT);
        } elseif ($existing === null) {
            $data['password'] = password_hash('123456', PASSWORD_BCRYPT);
        }

        $id = app_state_write_row($pdo, 'users', $data, $existing);
        app_state_map_set($pdo, 'user', $reactId, $id);
    }
}

function app_state_sync_unit_kerja(PDO $pdo, array $items): void
{
    foreach ($items as $item) {
        if (!is_array($item)) {
            continue;
        }
        $reactId = app_state_str($item['id'] ?? '');
        if ($reactId === '') {
            $reactId = 'uk-' . bin2hex(random_bytes(4));
        }
        $existing = app_state_map_get($pdo, 'unit_kerja', $reactId);
        $data = [
            'kode_unit' => app_state_str($item['kode'] ?? ''),
            'nama_unit' => app_state_str($item['nama'] ?? ''),
            'kode_satker' => app_state_str($item['kodeSatker'] ?? '') ?: '416610',
            'kepala_unit' => app_state_str($item['kepalaUnit'] ?? '') ?: null,
            'nip_kepala' => app_state_str($item['nipKepala'] ?? '') ?: null,
            'jabatan_kepala' => app_state_str($item['jabatanKepala'] ?? '') ?: null,
            'status_aktif' => app_state_bool($item['statusAktif'] ?? true),
        ];
        if ($data['kode_unit'] === '') {
            $data['kode_unit'] = 'UNIT-' . bin2hex(random_bytes(3));
        }
        if ($data['nama_unit'] === '') {
            $data['nama_unit'] = $data['kode_unit'];
        }

        $id = app_state_write_row($pdo, 'unit_kerja', $data, $existing);
        app_state_map_set($pdo, 'unit_kerja', $reactId, $id);
    }
}

function app_state_sync_anggaran(PDO $pdo, array $items): void
{
    foreach ($items as $item) {
        if (!is_array($item)) {
            continue;
        }
        $reactId = app_state_str($item['id'] ?? '');
        if ($reactId === '') {
            $reactId = 'ang-' . bin2hex(random_bytes(4));
        }
        $existing = app_state_map_get($pdo, 'anggaran', $reactId);
        $data = [
            'tahun_anggaran' => app_state_str($item['tahunAnggaran'] ?? '') ?: '2026',
            'kode_satker' => app_state_str($item['kodeSatker'] ?? '') ?: '416610',
            'nama_satker' => app_state_str($item['namaSatker'] ?? '') ?: 'Kemenag Kab. Lebak',
            'unit_kerja' => app_state_str($item['unitKerja'] ?? '') ?: 'Subbag TU',
            'nama_kegiatan' => app_state_str($item['namaKegiatan'] ?? '') ?: 'Pelaksanaan Tugas Kedinasan',
            'pagu_524111' => app_state_float($item['pagu524111'] ?? 0),
            'pagu_524113' => app_state_float($item['pagu524113'] ?? 0),
            'pagu_524114' => app_state_float($item['pagu524114'] ?? 0),
            'pagu_524119' => app_state_float($item['pagu524119'] ?? 0),
            'realisasi_manual' => app_state_float($item['realisasiManual'] ?? 0),
            'keterangan' => app_state_text($item['keterangan'] ?? '') ?: null,
        ];
        $id = app_state_write_row($pdo, 'anggaran_satker', $data, $existing);
        app_state_map_set($pdo, 'anggaran', $reactId, $id);
    }
}

function app_state_sync_pegawai(PDO $pdo, array $items): void
{
    foreach ($items as $item) {
        if (!is_array($item)) {
            continue;
        }
        $reactId = app_state_str($item['id'] ?? '');
        if ($reactId === '') {
            $reactId = 'peg-' . bin2hex(random_bytes(4));
        }
        $existing = app_state_map_get($pdo, 'pegawai', $reactId);

        $nip = preg_replace('/\s+/', '', app_state_str($item['nip'] ?? '')) ?: '';
        if ($nip === '') {
            $nip = 'TANPA-NIP-' . bin2hex(random_bytes(3));
        }
        $username = preg_replace('/\s+/', '', app_state_str($item['username'] ?? '')) ?: $nip;
        $status = app_state_str($item['status'] ?? 'Aktif');
        if (!in_array($status, ['Aktif', 'Menunggu Aktivasi', 'Non-Aktif', 'Cuti', 'Mutasi'], true)) {
            $status = 'Aktif';
        }

        $data = [
            'nama' => app_state_str($item['nama'] ?? ''),
            'nip' => $nip,
            'username' => $username,
            'tempat_lahir' => app_state_str($item['tempatLahir'] ?? '') ?: '-',
            'tanggal_lahir' => app_state_date_value($item['tanggalLahir'] ?? null) ?: '1990-01-01',
            'pangkat_golongan' => app_state_str($item['pangkatGolongan'] ?? '') ?: '-',
            'jabatan' => app_state_str($item['jabatan'] ?? '') ?: '-',
            'unit_kerja' => app_state_str($item['unitKerja'] ?? '') ?: 'Subbag TU',
            'kode_satker' => app_state_str($item['kodeSatker'] ?? '') ?: '416610',
            'status' => $status,
            'email' => app_state_str($item['email'] ?? '') ?: null,
            'telepon' => app_state_str($item['telepon'] ?? '') ?: null,
            'foto_profil' => app_state_text($item['fotoProfil'] ?? '') ?: null,
        ];

        $password = (string)($item['password'] ?? '');
        if (app_state_password_needs_hash($password)) {
            $data['password'] = password_hash($password, PASSWORD_BCRYPT);
        } elseif ($existing === null) {
            $data['password'] = password_hash('123456', PASSWORD_BCRYPT);
        }

        $id = app_state_write_row($pdo, 'pegawai', $data, $existing);
        app_state_map_set($pdo, 'pegawai', $reactId, $id);
    }
}

function app_state_sync_pejabat(PDO $pdo, array $items): void
{
    $allowed = ['KPA', 'Kepala Kantor', 'Kasubbag TU', 'Kepala Seksi', 'PPK', 'Bendahara Pengeluaran'];
    foreach ($items as $item) {
        if (!is_array($item)) {
            continue;
        }
        $reactId = app_state_str($item['id'] ?? '');
        if ($reactId === '') {
            $reactId = 'pej-' . bin2hex(random_bytes(4));
        }
        $existing = app_state_map_get($pdo, 'pejabat', $reactId);
        $jabatan = app_state_str($item['jabatan'] ?? '');
        if (!in_array($jabatan, $allowed, true)) {
            $jabatan = 'Kepala Seksi';
        }
        $data = [
            'nama' => app_state_str($item['nama'] ?? ''),
            'nip' => app_state_str($item['nip'] ?? ''),
            'pangkat_golongan' => app_state_str($item['pangkatGolongan'] ?? '') ?: '-',
            'jabatan' => $jabatan,
            'satuan_kerja' => app_state_str($item['satuanKerja'] ?? '') ?: 'Kantor Kementerian Agama Kab. Lebak',
            'kode_satker' => app_state_str($item['kodeSatker'] ?? '') ?: '416610',
            'status_aktif' => app_state_bool($item['statusAktif'] ?? true),
        ];
        if ($data['nama'] === '') {
            $data['nama'] = 'Pejabat Tanpa Nama';
        }
        if ($data['nip'] === '') {
            $data['nip'] = '-';
        }
        $id = app_state_write_row($pdo, 'pejabat', $data, $existing);
        app_state_map_set($pdo, 'pejabat', $reactId, $id);
    }
}

function app_state_sync_satuan_biaya(PDO $pdo, array $items): void
{
    foreach ($items as $item) {
        if (!is_array($item)) {
            continue;
        }
        $reactId = app_state_str($item['id'] ?? '');
        if ($reactId === '') {
            $reactId = 'sb-' . bin2hex(random_bytes(4));
        }
        $existing = app_state_map_get($pdo, 'satuan_biaya', $reactId);
        $jarak = $item['jarakKm'] ?? null;
        $data = [
            'kategori' => app_state_str($item['kategori'] ?? '') ?: 'Dalam Kota',
            'kota_tujuan' => app_state_str($item['kotaTujuan'] ?? '') ?: '-',
            'jarak_km' => $jarak === null || $jarak === '' ? null : app_state_int($jarak),
            'biaya_transport' => app_state_float($item['biayaTransport'] ?? 0),
            'uang_harian' => app_state_float($item['uangHarian'] ?? 0),
            'uang_harian_lumpsum' => app_state_float($item['uangHarianLumpsum'] ?? 0),
            'penginapan_standar' => app_state_float($item['penginapanStandar'] ?? 0),
            'penginapan_lumpsum_30' => app_state_float($item['penginapanLumpsum30'] ?? 0),
            'keterangan' => app_state_text($item['keterangan'] ?? '') ?: null,
        ];
        $id = app_state_write_row($pdo, 'satuan_biaya', $data, $existing);
        app_state_map_set($pdo, 'satuan_biaya', $reactId, $id);
    }
}

function app_state_first_id(PDO $pdo, string $table, string $where = ''): ?int
{
    $sql = 'SELECT `id` FROM `' . $table . '`' . ($where !== '' ? ' WHERE ' . $where : '') . ' ORDER BY `id` LIMIT 1';
    $value = $pdo->query($sql)->fetchColumn();
    return $value === false ? null : (int)$value;
}

function app_state_sync_perjalanan(PDO $pdo, array $items): void
{
    $statusAllowed = [
        'DRAFT', 'PERBAIKI_SPD', 'DIKEMBALIKAN', 'DITOLAK', 'DISETUJUI', 'BERJALAN',
        'SELESAI_LPJ', 'MENUNGGU_BENDAHARA', 'DISETUJUI_BENDAHARA', 'TERBAYAR',
    ];
    $penginapanAllowed = ['RIIL_HOTEL', 'LUMPSUM_30_PERSEN', 'TIDAK_MENGINAP'];
    $verifikasiAllowed = ['MENUNGGU_VERIFIKASI', 'TERVALIDASI', 'PERLU_REVISI'];

    $fallbackPegawai = app_state_first_id($pdo, 'pegawai');
    $fallbackPpk = app_state_first_id($pdo, 'pejabat', "`jabatan` = 'PPK'")
        ?? app_state_first_id($pdo, 'pejabat');

    foreach ($items as $item) {
        if (!is_array($item)) {
            continue;
        }
        $reactId = app_state_str($item['id'] ?? '');
        if ($reactId === '') {
            $reactId = 'spd-' . bin2hex(random_bytes(4));
        }
        $existing = app_state_map_get($pdo, 'perjalanan', $reactId);

        $pegawaiId = app_state_map_get($pdo, 'pegawai', app_state_str($item['pegawaiId'] ?? ''));
        if ($pegawaiId === null) {
            $nip = preg_replace('/\s+/', '', app_state_str($item['nip'] ?? ''));
            if ($nip !== '') {
                $stmt = $pdo->prepare('SELECT `id` FROM `pegawai` WHERE REPLACE(`nip`, \' \', \'\') = ? LIMIT 1');
                $stmt->execute([$nip]);
                $found = $stmt->fetchColumn();
                if ($found !== false) {
                    $pegawaiId = (int)$found;
                }
            }
        }
        $pegawaiId = $pegawaiId ?? $fallbackPegawai;

        $ppkId = app_state_map_get($pdo, 'pejabat', app_state_str($item['ppkId'] ?? ''));
        $ppkId = $ppkId ?? $fallbackPpk;

        if ($pegawaiId === null || $ppkId === null) {
            // Tidak ada master pegawai/pejabat: SPD tidak dapat disimpan tanpa relasi wajib.
            continue;
        }

        $status = app_state_str($item['status'] ?? 'DRAFT');
        if (!in_array($status, $statusAllowed, true)) {
            $status = 'DRAFT';
        }
        $tingkat = app_state_str($item['tingkatBiaya'] ?? 'C');
        if (!in_array($tingkat, ['A', 'B', 'C'], true)) {
            $tingkat = 'C';
        }

        $tanggalSpd = app_state_date_value($item['tanggalSpd'] ?? null) ?: date('Y-m-d');
        $tanggalBerangkat = app_state_date_value($item['tanggalBerangkat'] ?? null) ?: $tanggalSpd;
        $tanggalKembali = app_state_date_value($item['tanggalKembali'] ?? null) ?: $tanggalBerangkat;

        $data = [
            'nomor_spd' => app_state_str($item['nomorSpd'] ?? '') ?: '-',
            'nomor_st' => app_state_str($item['nomorSuratTugas'] ?? '') ?: '-',
            'tanggal_st' => app_state_date_value($item['tanggalSuratTugas'] ?? null),
            'lembar_ke' => app_state_str($item['lembarKe'] ?? '') ?: 'I',
            'kode_no' => app_state_str($item['kodeNo'] ?? ''),
            'tanggal_spd' => $tanggalSpd,
            'pegawai_id' => $pegawaiId,
            'tingkat_biaya' => $tingkat,
            'kelas_perjalanan' => app_state_str($item['kelasPerjalanan'] ?? '') ?: 'Ekonomi',
            'maksud_tujuan' => app_state_text($item['maksudTujuan'] ?? ''),
            'alat_angkutan' => app_state_str($item['alatAngkutan'] ?? '') ?: 'Angkutan Darat',
            'dari_kab_kota' => app_state_str($item['dariKabKota'] ?? '') ?: 'Rangkasbitung',
            'ke_kab_kota' => app_state_str($item['keKabKota'] ?? '') ?: '-',
            'tanggal_berangkat' => $tanggalBerangkat,
            'tanggal_kembali' => $tanggalKembali,
            'lama_hari' => max(1, app_state_int($item['lamaHari'] ?? 1)),
            'kode_satker' => app_state_str($item['kodeSatker'] ?? '') ?: '416610',
            'instansi_pembeban' => app_state_str($item['instansiPembeban'] ?? '') ?: 'Kantor Kementerian Agama Kab. Lebak',
            'nama_kegiatan' => app_state_str($item['namaKegiatan'] ?? '') ?: null,
            'kode_akun' => app_state_str($item['kodeAkun'] ?? '') ?: '524111',
            'akun_uang_harian' => app_state_str($item['akunUangHarian'] ?? '') ?: '524111',
            'akun_transport' => app_state_str($item['akunTransport'] ?? '') ?: '524111',
            'akun_penginapan' => app_state_str($item['akunPenginapan'] ?? '') ?: null,
            'pembebanan_per_akun' => app_state_json_encode_value($item['pembebananPerAkun'] ?? []),
            'sumber_anggaran' => app_state_str($item['sumberAnggaran'] ?? ''),
            'ppk_id' => $ppkId,
            'kpa_nama' => app_state_str($item['kpaNama'] ?? '') ?: null,
            'kpa_nip' => app_state_str($item['kpaNip'] ?? '') ?: null,
            'bendahara_nama' => app_state_str($item['bendaharaNama'] ?? '') ?: null,
            'bendahara_nip' => app_state_str($item['bendaharaNip'] ?? '') ?: null,
            'penandatangan_lembar2_id' => app_state_str($item['penandatanganLembar2Id'] ?? '') ?: null,
            'penandatangan_lembar2_nama' => app_state_str($item['penandatanganLembar2Nama'] ?? '') ?: null,
            'penandatangan_lembar2_nip' => app_state_str($item['penandatanganLembar2Nip'] ?? '') ?: null,
            'penandatangan_lembar2_jabatan' => app_state_str($item['penandatanganLembar2Jabatan'] ?? '') ?: null,
            'is_an_kepala_kantor' => app_state_bool($item['isAnKepalaKantor'] ?? false),
            'status' => $status,
            'catatan_lain' => app_state_text($item['keteranganLain'] ?? '') ?: null,
            'surat_undangan_nama' => app_state_str($item['suratUndanganNama'] ?? '') ?: null,
            'surat_undangan_data_url' => app_state_text($item['suratUndanganDataUrl'] ?? '') ?: null,
            'surat_undangan_uploaded_at' => app_state_str($item['suratUndanganUploadedAt'] ?? '') ?: null,
            'nomor_undangan' => app_state_str($item['nomorUndangan'] ?? '') ?: null,
            'perihal_undangan' => app_state_text($item['perihalUndangan'] ?? '') ?: null,
            'surat_tugas_tte_nama' => app_state_str($item['suratTugasTteNama'] ?? '') ?: null,
            'surat_tugas_tte_data_url' => app_state_text($item['suratTugasTteDataUrl'] ?? '') ?: null,
            'surat_tugas_tte_uploaded_at' => app_state_str($item['suratTugasTteUploadedAt'] ?? '') ?: null,
        ];

        $spdId = app_state_write_row($pdo, 'perjalanan_dinas', $data, $existing);
        app_state_map_set($pdo, 'perjalanan', $reactId, $spdId);

        // Anak-anak SPD ditulis ulang agar selalu sinkron dengan state React.
        $pdo->prepare('DELETE FROM `pengikut_spd` WHERE `spd_id` = ?')->execute([$spdId]);
        $pdo->prepare('DELETE FROM `laporan_perjalanan` WHERE `spd_id` = ?')->execute([$spdId]);
        $pdo->prepare('DELETE FROM `lpj_keuangan` WHERE `spd_id` = ?')->execute([$spdId]);

        foreach (($item['pengikut'] ?? []) as $pengikut) {
            if (!is_array($pengikut)) {
                continue;
            }
            $pengikutReactId = app_state_str($pengikut['id'] ?? '') ?: 'pgu-' . bin2hex(random_bytes(4));
            $stmt = $pdo->prepare(
                'INSERT INTO `pengikut_spd`
                    (`spd_id`, `nama`, `nip`, `tanggal_lahir`, `pangkat_golongan`, `keterangan`)
                 VALUES (?, ?, ?, ?, ?, ?)'
            );
            $stmt->execute([
                $spdId,
                app_state_str($pengikut['nama'] ?? '') ?: '-',
                app_state_str($pengikut['nip'] ?? '') ?: null,
                app_state_date_value($pengikut['tanggalLahir'] ?? null),
                app_state_str($pengikut['pangkatGolongan'] ?? '') ?: null,
                app_state_str($pengikut['keterangan'] ?? '') ?: null,
            ]);
            app_state_map_set($pdo, 'pengikut', $pengikutReactId, (int)$pdo->lastInsertId());
        }

        $laporan = $item['laporan'] ?? null;
        if (is_array($laporan) && $laporan !== []) {
            $stmt = $pdo->prepare(
                'INSERT INTO `laporan_perjalanan`
                    (`spd_id`, `dasar_hukum`, `maksud_tujuan`, `waktu_pelaksanaan`, `tempat_kegiatan`,
                     `pejabat_ditemui`, `hasil_pelaksanaan`, `hambatan_permasalahan`, `tindak_lanjut_saran`,
                     `tanggal_laporan`, `status_laporan`)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
            );
            $stmt->execute([
                $spdId,
                app_state_text($laporan['dasarHukum'] ?? ''),
                app_state_text($laporan['maksudTujuan'] ?? ''),
                app_state_str($laporan['waktuPelaksanaan'] ?? ''),
                app_state_str($laporan['tempatKegiatan'] ?? ''),
                app_state_str($laporan['pejabatDitemui'] ?? '') ?: null,
                app_state_text($laporan['hasilPelaksanaan'] ?? ''),
                app_state_text($laporan['hambatanPermasalahan'] ?? '') ?: null,
                app_state_text($laporan['tindakLanjutSaran'] ?? '') ?: null,
                app_state_date_value($laporan['tanggalLaporan'] ?? null) ?: date('Y-m-d'),
                app_state_str($laporan['statusLaporan'] ?? '') === 'DRAFT' ? 'DRAFT' : 'SELESAI',
            ]);
            $laporanId = (int)$pdo->lastInsertId();
            app_state_map_set($pdo, 'laporan', 'lap-' . $reactId, $laporanId);

            foreach (($laporan['fotoDokumentasi'] ?? []) as $foto) {
                if (!is_array($foto)) {
                    continue;
                }
                $fotoReactId = app_state_str($foto['id'] ?? '') ?: 'foto-' . bin2hex(random_bytes(4));
                $stmt = $pdo->prepare(
                    'INSERT INTO `foto_dokumentasi`
                        (`laporan_id`, `file_path`, `data_url`, `judul_foto`, `tanggal_foto`, `lokasi`)
                     VALUES (?, ?, ?, ?, ?, ?)'
                );
                $stmt->execute([
                    $laporanId,
                    '',
                    app_state_text($foto['url'] ?? '') ?: null,
                    app_state_str($foto['judul'] ?? '') ?: 'Dokumentasi',
                    app_state_date_value($foto['tanggal'] ?? null),
                    app_state_str($foto['lokasi'] ?? '') ?: null,
                ]);
                app_state_map_set($pdo, 'foto', $fotoReactId, (int)$pdo->lastInsertId());
            }
        }

        $keuangan = $item['keuangan'] ?? null;
        if (is_array($keuangan) && $keuangan !== []) {
            $daftarRiil = is_array($keuangan['daftarRiil'] ?? null) ? $keuangan['daftarRiil'] : [];
            $totalRiil = app_state_float($keuangan['totalRiil'] ?? 0);
            if ($totalRiil <= 0) {
                foreach ($daftarRiil as $riil) {
                    if (is_array($riil)) {
                        $totalRiil += app_state_float($riil['jumlah'] ?? 0);
                    }
                }
            }
            $jenisPenginapan = app_state_str($keuangan['jenisPenginapan'] ?? 'TIDAK_MENGINAP');
            if (!in_array($jenisPenginapan, $penginapanAllowed, true)) {
                $jenisPenginapan = 'TIDAK_MENGINAP';
            }
            $statusVerifikasi = app_state_str($keuangan['statusVerifikasi'] ?? 'MENUNGGU_VERIFIKASI');
            if (!in_array($statusVerifikasi, $verifikasiAllowed, true)) {
                $statusVerifikasi = 'MENUNGGU_VERIFIKASI';
            }

            $stmt = $pdo->prepare(
                'INSERT INTO `lpj_keuangan`
                    (`spd_id`, `nomor_kwitansi`, `tanggal_kwitansi`, `uang_harian_per_hari`,
                     `total_uang_harian`, `biaya_transport`, `jenis_penginapan`, `biaya_penginapan`,
                     `biaya_lain_lain`, `total_biaya`, `terbilang`, `akun_uang_harian`, `akun_transport`,
                     `akun_penginapan`, `pembebanan_per_akun`, `catatan_keuangan`, `status_verifikasi`,
                     `diverifikasi_oleh`, `tanggal_verifikasi`, `catatan_verifikasi`,
                     `ppk_validasi_pembayaran`, `ppk_validasi_oleh`, `ppk_validasi_tanggal`,
                     `bendahara_verified`, `bendahara_verified_oleh`, `bendahara_verified_tanggal`,
                     `tanggal_pembayaran`, `total_riil`)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
            );
            $stmt->execute([
                $spdId,
                app_state_str($keuangan['nomorKwitansi'] ?? '') ?: '-',
                app_state_date_value($keuangan['tanggalKwitansi'] ?? null) ?: date('Y-m-d'),
                app_state_float($keuangan['uangHarianPerHari'] ?? 0),
                app_state_float($keuangan['totalUangHarian'] ?? 0),
                app_state_float($keuangan['biayaTransport'] ?? 0),
                $jenisPenginapan,
                app_state_float($keuangan['biayaPenginapan'] ?? 0),
                app_state_float($keuangan['biayaLainLain'] ?? 0),
                app_state_float($keuangan['totalBiaya'] ?? 0),
                app_state_text($keuangan['terbilang'] ?? '') ?: '-',
                app_state_str($keuangan['akunUangHarian'] ?? '') ?: '524111',
                app_state_str($keuangan['akunTransport'] ?? '') ?: '524111',
                app_state_str($keuangan['akunPenginapan'] ?? '') ?: null,
                app_state_json_encode_value($keuangan['pembebananPerAkun'] ?? []),
                app_state_text($keuangan['catatanKeuangan'] ?? '') ?: null,
                $statusVerifikasi,
                app_state_str($keuangan['diverifikasiOleh'] ?? '') ?: null,
                app_state_date_value($keuangan['tanggalVerifikasi'] ?? null),
                app_state_text($keuangan['catatanVerifikasi'] ?? '') ?: null,
                app_state_bool($keuangan['ppkValidasiPembayaran'] ?? false),
                app_state_str($keuangan['ppkValidasiOleh'] ?? '') ?: null,
                app_state_date_value($keuangan['ppkValidasiTanggal'] ?? null),
                app_state_bool($keuangan['bendaharaVerified'] ?? false),
                app_state_str($keuangan['bendaharaVerifiedOleh'] ?? '') ?: null,
                app_state_date_value($keuangan['bendaharaVerifiedTanggal'] ?? null),
                app_state_date_value($keuangan['tanggalPembayaran'] ?? null),
                $totalRiil,
            ]);
            $lpjId = (int)$pdo->lastInsertId();
            app_state_map_set($pdo, 'lpj', 'lpj-' . $reactId, $lpjId);

            foreach (($keuangan['rincianPerPersonil'] ?? []) as $rincian) {
                if (!is_array($rincian)) {
                    continue;
                }
                $rincianReactId = app_state_str($rincian['id'] ?? '') ?: 'rpp-' . bin2hex(random_bytes(4));
                $peran = app_state_str($rincian['peran'] ?? 'PELAKSANA') === 'PENGIKUT' ? 'PENGIKUT' : 'PELAKSANA';
                $jenis = app_state_str($rincian['jenisPenginapan'] ?? 'TIDAK_MENGINAP');
                if (!in_array($jenis, $penginapanAllowed, true)) {
                    $jenis = 'TIDAK_MENGINAP';
                }
                $stmt = $pdo->prepare(
                    'INSERT INTO `rincian_biaya_personil`
                        (`spd_id`, `lpj_id`, `peran`, `nama`, `nip`, `pangkat_golongan`,
                         `jabatan_atau_keterangan`, `uang_harian_per_hari`, `lama_hari`, `total_uang_harian`,
                         `biaya_transport`, `jenis_penginapan`, `biaya_penginapan`, `biaya_lain_lain`,
                         `total_biaya`, `akun_uang_harian`, `akun_transport`, `akun_penginapan`)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
                );
                $stmt->execute([
                    $spdId,
                    $lpjId,
                    $peran,
                    app_state_str($rincian['nama'] ?? '') ?: '-',
                    app_state_str($rincian['nip'] ?? '') ?: null,
                    app_state_str($rincian['pangkatGolongan'] ?? '') ?: null,
                    app_state_str($rincian['jabatanAtauKeterangan'] ?? '') ?: null,
                    app_state_float($rincian['uangHarianPerHari'] ?? 0),
                    max(1, app_state_int($rincian['lamaHari'] ?? 1)),
                    app_state_float($rincian['totalUangHarian'] ?? 0),
                    app_state_float($rincian['biayaTransport'] ?? 0),
                    $jenis,
                    app_state_float($rincian['biayaPenginapan'] ?? 0),
                    app_state_float($rincian['biayaLainLain'] ?? 0),
                    app_state_float($rincian['totalBiaya'] ?? 0),
                    app_state_str($rincian['akunUangHarian'] ?? '') ?: '524111',
                    app_state_str($rincian['akunTransport'] ?? '') ?: '524111',
                    app_state_str($rincian['akunPenginapan'] ?? '') ?: null,
                ]);
                app_state_map_set($pdo, 'rincian', $rincianReactId, (int)$pdo->lastInsertId());
            }

            $noUrut = 0;
            foreach ($daftarRiil as $riil) {
                if (!is_array($riil)) {
                    continue;
                }
                $noUrut++;
                $riilReactId = app_state_str($riil['id'] ?? '') ?: 'priil-' . bin2hex(random_bytes(4));
                $stmt = $pdo->prepare(
                    'INSERT INTO `pengeluaran_riil` (`lpj_id`, `no_urut`, `uraian`, `jumlah`, `keterangan`)
                     VALUES (?, ?, ?, ?, ?)'
                );
                $stmt->execute([
                    $lpjId,
                    app_state_int($riil['no'] ?? $noUrut) ?: $noUrut,
                    app_state_str($riil['uraian'] ?? '') ?: '-',
                    app_state_float($riil['jumlah'] ?? 0),
                    app_state_str($riil['keterangan'] ?? '') ?: null,
                ]);
                app_state_map_set($pdo, 'riil', $riilReactId, (int)$pdo->lastInsertId());
            }
        }
    }
}

function app_state_state_list(array $state, string $key): array
{
    $value = $state[$key] ?? [];
    return is_array($value) ? $value : [];
}

function app_state_save_state(PDO $pdo, array $state): void
{
    $unitKerja = app_state_state_list($state, 'unitKerja');
    $anggaran = app_state_state_list($state, 'anggaran');
    $pegawai = app_state_state_list($state, 'pegawai');
    $pejabat = app_state_state_list($state, 'pejabat');
    $satuanBiaya = app_state_state_list($state, 'satuanBiaya');
    $perjalanan = app_state_state_list($state, 'perjalananDinas');
    $users = app_state_state_list($state, 'users');

    $pdo->beginTransaction();
    try {
        $keepSpd = app_state_existing_ids($pdo, $perjalanan, 'perjalanan');
        $keepPegawai = app_state_existing_ids($pdo, $pegawai, 'pegawai');
        $keepPejabat = app_state_existing_ids($pdo, $pejabat, 'pejabat');
        $keepUsers = app_state_existing_ids($pdo, $users, 'user');
        $keepUnit = app_state_existing_ids($pdo, $unitKerja, 'unit_kerja');
        $keepAnggaran = app_state_existing_ids($pdo, $anggaran, 'anggaran');
        $keepSatuan = app_state_existing_ids($pdo, $satuanBiaya, 'satuan_biaya');

        // 1. Hapus SPD yang sudah tidak ada di state React.
        app_state_delete_missing($pdo, 'perjalanan_dinas', $keepSpd);

        // 2. Pastikan tidak ada SPD yang menunjuk pegawai/pejabat yang akan dihapus.
        if ($keepSpd !== []) {
            if ($keepPegawai === [] || $keepPejabat === []) {
                $pdo->exec('DELETE FROM `perjalanan_dinas`');
            } else {
                $phPegawai = implode(', ', array_fill(0, count($keepPegawai), '?'));
                $stmt = $pdo->prepare(
                    'UPDATE `perjalanan_dinas` SET `pegawai_id` = ? WHERE `pegawai_id` NOT IN (' . $phPegawai . ')'
                );
                $stmt->execute(array_merge([$keepPegawai[0]], $keepPegawai));

                $phPejabat = implode(', ', array_fill(0, count($keepPejabat), '?'));
                $stmt = $pdo->prepare(
                    'UPDATE `perjalanan_dinas` SET `ppk_id` = ? WHERE `ppk_id` NOT IN (' . $phPejabat . ')'
                );
                $stmt->execute(array_merge([$keepPejabat[0]], $keepPejabat));
            }
        }

        // 3. Hapus master yang sudah tidak ada di state React.
        app_state_delete_missing($pdo, 'pegawai', $keepPegawai);
        app_state_delete_missing($pdo, 'pejabat', $keepPejabat);
        app_state_delete_missing($pdo, 'users', $keepUsers);
        app_state_delete_missing($pdo, 'unit_kerja', $keepUnit);
        app_state_delete_missing($pdo, 'anggaran_satker', $keepAnggaran);
        app_state_delete_missing($pdo, 'satuan_biaya', $keepSatuan);

        app_state_prune_maps($pdo, 'pegawai', 'pegawai');
        app_state_prune_maps($pdo, 'pejabat', 'pejabat');
        app_state_prune_maps($pdo, 'user', 'users');
        app_state_prune_maps($pdo, 'unit_kerja', 'unit_kerja');
        app_state_prune_maps($pdo, 'anggaran', 'anggaran_satker');
        app_state_prune_maps($pdo, 'satuan_biaya', 'satuan_biaya');

        // 4. Tulis ulang data master dari state React.
        app_state_sync_users($pdo, $users);
        app_state_sync_unit_kerja($pdo, $unitKerja);
        app_state_sync_anggaran($pdo, $anggaran);
        app_state_sync_pegawai($pdo, $pegawai);
        app_state_sync_pejabat($pdo, $pejabat);
        app_state_sync_satuan_biaya($pdo, $satuanBiaya);

        // 5. Terakhir SPD beserta tabel anaknya (butuh FK pegawai & pejabat).
        app_state_sync_perjalanan($pdo, $perjalanan);

        app_state_prune_maps($pdo, 'perjalanan', 'perjalanan_dinas');
        app_state_prune_maps($pdo, 'pengikut', 'pengikut_spd');
        app_state_prune_maps($pdo, 'laporan', 'laporan_perjalanan');
        app_state_prune_maps($pdo, 'foto', 'foto_dokumentasi');
        app_state_prune_maps($pdo, 'lpj', 'lpj_keuangan');
        app_state_prune_maps($pdo, 'rincian', 'rincian_biaya_personil');
        app_state_prune_maps($pdo, 'riil', 'pengeluaran_riil');

        $pdo->commit();
    } catch (Throwable $error) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $error;
    }
}
