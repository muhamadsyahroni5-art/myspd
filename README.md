# My SPD — Kemenag Kab. Lebak

Aplikasi React (Vite + TypeScript + PWA) dengan backend PHP dan database
MySQL untuk pengelolaan Surat Perjalanan Dinas (SPD) dan LPJ.

## Menjalankan Lokal (Laragon)

**Prasyarat:** Node.js 20+, PHP 8.1+ (`pdo_mysql`, `mbstring`), MySQL 8 /
MariaDB 10.4+.

1. `npm install`
2. Import `php-mysql/database_sim_spd_kemenag_lebak.sql` ke MySQL. Buat
   database `sim_spd_kemenag_lebak` lebih dulu bila belum ada.
3. Sesuaikan kredensial DB di `php-mysql/config/koneksi.php` atau lewat
   environment variable `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASS`, `DB_NAME`.
   Alternatif: buat `php-mysql/config/db.local.php` yang mengisi variabel
   `$db_host`, `$db_port`, `$db_user`, `$db_pass`, `$db_name`.
4. `npm run dev`, lalu buka `http://localhost:5173`.
   Vite mem-proxy `/php-mysql/app_state.php` ke Laragon
   (`http://localhost/<nama-folder>`). Jika nama folder proyek berbeda, set
   `PHP_PROXY_TARGET` dan `PHP_PROXY_PREFIX` sebelum menjalankan Vite.

Akun seed: `admin` / `admin123`. **Ganti password ini segera setelah login
pertama** (menu Profil atau Manajemen User).

## Penyimpanan MySQL

Seluruh data aplikasi disimpan di tabel relasional database
`sim_spd_kemenag_lebak`: `users`, `unit_kerja`, `anggaran_satker`, `pegawai`,
`pejabat`, `satuan_biaya`, `perjalanan_dinas`, `pengikut_spd`,
`lpj_keuangan`, `rincian_biaya_personil`, `pengeluaran_riil`,
`laporan_perjalanan`, dan `foto_dokumentasi`. Tidak ada data aplikasi yang
disimpan di localStorage browser (hanya preferensi UI seperti status sidebar).

Pemetaan ID React ke ID numerik MySQL disimpan di `react_relational_map`.
Endpoint `php-mysql/app_state.php` membaca state React dari tabel (GET) dan
menulis perubahan kembali ke tabel (PUT) dalam satu transaksi. Data yang
dihapus di aplikasi juga dihapus dari tabel terkait.

Login dan sesi pengguna dikelola di server: password diperiksa dengan bcrypt
dari tabel `users`/`pegawai`, sesi disimpan di PHP session, dan daftar user
aktif dicatat di tabel `user_presence` (idle timeout 30 menit). Tabel
`react_relational_map`, `user_presence`, `login_throttle`, serta kolom
tambahan dibuat otomatis saat endpoint pertama kali dipanggil.

Database **tidak** di-seed otomatis dari frontend. Jika tabel masih kosong,
import file SQL di atas; aplikasi akan menampilkan pesan agar database
di-import.

## Deploy ke Hosting

> Panduan khusus VPS **Nginx + PHP 8.5 FPM** untuk domain
> `myspd.kemenaglebak.com` (HTTP tanpa SSL): lihat [`deploy.md`](deploy.md).

1. Build frontend:
   `npm run build` → folder `dist/`.
2. Salin **isi** `dist/` ke document root domain (mis.
   `public_html/`), lalu salin folder `php-mysql/` ke root yang sama:
   ```
   public_html/
   ├── index.html, assets/, sw.js, ...
   └── php-mysql/
       ├── app_state.php
       ├── app_state_schema.php
       ├── app_state_store.php
       ├── .htaccess
       ├── config/koneksi.php
       └── database_sim_spd_kemenag_lebak.sql
   ```
3. Import `database_sim_spd_kemenag_lebak.sql` lewat phpMyAdmin atau CLI,
   lalu hapus/unduh file SQL dari server bila tidak diperlukan lagi
   (`.htaccess` sudah memblokir akses HTTP ke file `.sql`).
4. Isi kredensial DB produksi (env var atau `config/db.local.php`).
5. Aktifkan HTTPS. Cookie sesi otomatis memakai flag `Secure` saat HTTPS.
6. Login `admin` / `admin123`, lalu **ganti password** dan password akun seed
   pegawai.

### Konfigurasi server

Apache: pastikan `AllowOverride All` (atau minimal `AllowOverride Limit
AuthConfig`) agar `php-mysql/.htaccess` aktif. File `.htaccess` tersebut:

- memblokir unduhan `.sql`, `.db`, `.log`, `.bak`, `.md`, dll.;
- memblokir akses langsung `app_state_schema.php` dan `app_state_store.php`;
- mematikan directory listing.

Nginx (tanpa `.htaccess`) tambahkan di dalam `server {}`:

```nginx
location ~* \.(sql|sqlite|sqlite3|db|log|ini|bak|old|md|json|lock)$ { deny all; }
location ~ ^/php-mysql/(app_state_schema|app_state_store)\.php$ { deny all; }
location = /php-mysql/database_sim_spd_kemenag_lebak.sql { deny all; }
```

Batasan PHP/MySQL yang disarankan (foto/PDF dikirim base64 dalam JSON):

- `post_max_size = 32M`, `upload_max_filesize = 32M`
- `memory_limit = 256M`
- `max_execution_time = 120`
- MySQL `max_allowed_packet = 32M` atau lebih

### Catatan path

Build memakai path aset absolut (`/assets/...`) dan manifest PWA memakai
`scope: '/'`, jadi aplikasi harus disajikan di **root domain**. Untuk deploy
di subfolder, ubah `base` di `vite.config.ts` serta `start_url`/`scope`/`id`
manifest PWA.

Service worker PWA melakukan auto-update; setelah deploy versi baru, lakukan
hard refresh (Ctrl+Shift+R) atau tutup-buka tab agar cache lama terpakai.

## Keamanan Endpoint

- `GET/POST/PUT app_state.php` (data aplikasi) **wajib sesi login** (401 bila
  tidak ada sesi).
- `?resource=presence&action=list` hanya untuk role `admin`.
- `?resource=units` publik (hanya nama unit + kode satker) untuk form
  registrasi.
- `?resource=register` publik, akun selalu dibuat berstatus
  "Menunggu Aktivasi" dan dibatasi 12 pendaftaran / 15 menit per IP.
- Login dibatasi 8 percobaan gagal / 15 menit per kombinasi username + IP
  (respons 429).
- Detail error database hanya ditulis ke log server; browser menerima pesan
  umum + kode referensi.
- Semua query memakai prepared statement PDO.

Tetap disarankan: pasang HTTPS, batasi akses `/php-mysql/` bila aplikasi
hanya dipakai internal, dan lakukan backup database berkala.
