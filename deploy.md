# Deploy My SPD ke VPS — Nginx + PHP 8.5 FPM (HTTP)

Panduan ini untuk men-deploy aplikasi ke domain **`myspd.kemenaglebak.com`**
menggunakan **Nginx** dan **PHP 8.5 FPM**, **tanpa SSL terlebih dahulu**
(HTTP port 80). SSL bisa ditambahkan belakangan (lihat bagian akhir).

Target struktur di server:

```
/var/www/myspd/
├── index.html
├── assets/
├── sw.js
├── workbox-*.js
├── manifest.webmanifest
├── pwa-*.png
└── php-mysql/
    ├── app_state.php
    ├── app_state_schema.php
    ├── app_state_store.php
    ├── .htaccess            (tidak dipakai Nginx, biarkan saja)
    ├── config/
    │   ├── koneksi.php
    │   └── db.local.php     (dibuat di server, jangan di-commit)
    └── database_sim_spd_kemenag_lebak.sql
```

> **Penting:** aplikasi harus disajikan di **root domain**. Build Vite memakai
> path absolut `/assets/...` dan manifest PWA memakai `scope: '/'`.

---

## 1. Prasyarat

- VPS Ubuntu 22.04/24.04 (contoh di bawah) atau Debian 12.
- Akses SSH dengan sudo.
- DNS: buat **A record** `myspd` → IP publik VPS.

Cek DNS dari komputer lokal:

```bash
dig +short myspd.kemenaglebak.com
```

Harus mengembalikan IP VPS Anda.

---

## 2. Install Nginx, PHP 8.5 FPM, dan MySQL

### Ubuntu

```bash
sudo apt update
sudo apt install -y software-properties-common
sudo add-apt-repository -y ppa:ondrej/php
sudo apt update

sudo apt install -y nginx \
  php8.5-fpm php8.5-mysql php8.5-mbstring php8.5-curl php8.5-xml

sudo apt install -y mysql-server
sudo mysql_secure_installation
```

### Debian 12

PPA Ondrej hanya untuk Ubuntu. Di Debian gunakan repo Sury:

```bash
sudo apt install -y apt-transport-https lsb-release ca-certificates curl
sudo curl -sSLo /usr/share/keyrings/deb.sury.org-php.gpg https://packages.sury.org/php/apt.gpg
echo "deb [signed-by=/usr/share/keyrings/deb.sury.org-php.gpg] https://packages.sury.org/php/ $(lsb_release -sc) main" \
  | sudo tee /etc/apt/sources.list.d/sury-php.list
sudo apt update
sudo apt install -y nginx php8.5-fpm php8.5-mysql php8.5-mbstring php8.5-curl php8.5-xml mysql-server
```

### RHEL / Alma / Rocky

Gunakan repo Remi, lalu sesuaikan path socket FPM menjadi
`/run/php-fpm/www.sock`:

```bash
sudo dnf install -y https://rpms.remirepo.net/enterprise/remi-release-9.rpm
sudo dnf module reset php -y
sudo dnf install -y nginx php85-php-fpm php85-php-mysqlnd php85-php-mbstring
sudo systemctl enable --now php-fpm nginx
```

Cek versi dan service:

```bash
php -v
sudo systemctl status php8.5-fpm --no-pager
```

Cari path socket FPM yang benar:

```bash
grep -R "^listen" /etc/php/8.5/fpm/pool.d/www.conf
# contoh: listen = /run/php/php8.5-fpm.sock
```

---

## 3. Build aplikasi di komputer lokal

```bash
npm ci
npm run build
```

Hasil build ada di folder `dist/`.

---

## 4. Upload ke server

```bash
# buat folder
ssh user@SERVER_IP 'sudo mkdir -p /var/www/myspd && sudo chown -R $USER:www-data /var/www/myspd'

# upload frontend (tanpa menghapus folder php-mysql)
rsync -avz --delete --exclude 'php-mysql' dist/ user@SERVER_IP:/var/www/myspd/

# upload backend
rsync -avz --exclude 'config/db.local.php' php-mysql/ user@SERVER_IP:/var/www/myspd/php-mysql/
```

Alternatif tanpa rsync: zip `dist/` dan `php-mysql/`, upload lewat SFTP, lalu
extract di `/var/www/myspd`.

---

## 5. Import database

File SQL sudah membuat database `sim_spd_kemenag_lebak` sendiri.

```bash
scp php-mysql/database_sim_spd_kemenag_lebak.sql user@SERVER_IP:/tmp/
ssh user@SERVER_IP
sudo mysql -u root -p < /tmp/database_sim_spd_kemenag_lebak.sql
```

Buat user database khusus (jangan pakai root untuk aplikasi):

```bash
sudo mysql -u root -p
```

```sql
CREATE USER 'myspd'@'localhost' IDENTIFIED BY 'GANTI_PASSWORD_KUAT';
GRANT ALL PRIVILEGES ON sim_spd_kemenag_lebak.* TO 'myspd'@'localhost';
FLUSH PRIVILEGES;
EXIT;
```

> Aplikasi butuh `CREATE`, `ALTER`, dan `INDEX` karena skema pendukung
> (`react_relational_map`, `user_presence`, `login_throttle`, kolom tambahan)
> dibuat/di-`ALTER` otomatis saat endpoint dipanggil. `GRANT ALL` pada schema
> tersebut sudah cukup.

Verifikasi:

```bash
mysql -u myspd -p -e "USE sim_spd_kemenag_lebak; SELECT COUNT(*) AS users FROM users;"
```

---

## 6. Konfigurasi kredensial database

Cara paling aman di server: buat `php-mysql/config/db.local.php` (tidak ikut
ter-upload dan tidak di-commit).

```bash
sudo nano /var/www/myspd/php-mysql/config/db.local.php
```

Isi:

```php
<?php
$db_host = '127.0.0.1';
$db_port = '3306';
$db_user = 'myspd';
$db_pass = 'GANTI_PASSWORD_KUAT';
$db_name = 'sim_spd_kemenag_lebak';
```

Amankan permission:

```bash
sudo chown www-data:www-data /var/www/myspd/php-mysql/config/db.local.php
sudo chmod 640 /var/www/myspd/php-mysql/config/db.local.php
```

> Alternatif: environment variable `DB_HOST`, `DB_USER`, `DB_PASS`, `DB_NAME`.
> Untuk PHP-FPM, env dari shell tidak otomatis diteruskan — perlu
> `clear_env = no` di pool FPM atau `env[DB_PASS] = ...`. Cara `db.local.php`
> lebih sederhana.

---

## 7. Konfigurasi PHP 8.5 FPM

Edit `php.ini` FPM (bukan CLI):

```bash
sudo nano /etc/php/8.5/fpm/php.ini
```

Sesuaikan (foto/PDF dikirim base64 di dalam JSON):

```ini
post_max_size = 40M
upload_max_filesize = 40M
memory_limit = 256M
max_execution_time = 120
max_input_time = 120
```

Di pool FPM (`/etc/php/8.5/fpm/pool.d/www.conf`), pastikan:

```ini
user = www-data
group = www-data
listen = /run/php/php8.5-fpm.sock
listen.owner = www-data
listen.group = www-data
listen.mode = 0660
request_terminate_timeout = 120s
```

Restart FPM:

```bash
sudo systemctl restart php8.5-fpm
```

Sesuaikan juga MySQL agar bisa menerima baris besar:

```bash
sudo nano /etc/mysql/mysql.conf.d/mysqld.cnf
```

```ini
[mysqld]
max_allowed_packet = 64M
```

```bash
sudo systemctl restart mysql
```

---

## 8. Konfigurasi Nginx

Buat file site:

```bash
sudo nano /etc/nginx/sites-available/myspd.kemenaglebak.com.conf
```

Isi:

```nginx
server {
    listen 80;
    listen [::]:80;
    server_name myspd.kemenaglebak.com;

    root /var/www/myspd;
    index index.html;

    charset utf-8;
    client_max_body_size 40m;

    access_log /var/log/nginx/myspd.access.log;
    error_log  /var/log/nginx/myspd.error.log;

    gzip on;
    gzip_min_length 1024;
    gzip_types text/plain text/css application/javascript application/json image/svg+xml;

    # ---------------------------------------------------------------
    # Keamanan: Nginx TIDAK membaca .htaccess, jadi aturan deny
    # harus ditulis di sini. Blokir file sensitif & file include.
    # ---------------------------------------------------------------
    location ~* \.(sql|sqlite|sqlite3|db|log|ini|bak|old|md|json|lock)$ {
        deny all;
    }

    location ~ ^/php-mysql/(app_state_schema|app_state_store)\.php$ {
        deny all;
    }

    location ^~ /php-mysql/config/ {
        deny all;
    }

    # blokir dotfile, kecuali ACME (untuk SSL nanti)
    location ~ /\.(?!well-known) {
        deny all;
    }

    # ---------------------------------------------------------------
    # Hanya app_state.php yang boleh dieksekusi.
    # ---------------------------------------------------------------
    location ~ ^/php-mysql/app_state\.php$ {
        include fastcgi_params;
        fastcgi_param SCRIPT_FILENAME $document_root$fastcgi_script_name;
        fastcgi_param SCRIPT_NAME     $fastcgi_script_name;
        fastcgi_param DOCUMENT_ROOT   $document_root;

        fastcgi_pass unix:/run/php/php8.5-fpm.sock;
        fastcgi_read_timeout 120s;
        fastcgi_buffers 16 16k;
        fastcgi_buffer_size 32k;
    }

    # Tidak ada file PHP lain yang boleh diakses.
    location ~ \.php$ {
        return 404;
    }

    # ---------------------------------------------------------------
    # Asset statis
    # ---------------------------------------------------------------
    location /assets/ {
        expires 1y;
        add_header Cache-Control "public, immutable";
        try_files $uri =404;
    }

    # HTML & service worker jangan di-cache lama agar update cepat terpakai
    location = /index.html {
        expires -1;
    }

    location = /sw.js {
        expires -1;
    }

    # ---------------------------------------------------------------
    # SPA (React) — fallback ke index.html
    # ---------------------------------------------------------------
    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

Aktifkan site:

```bash
sudo ln -sf /etc/nginx/sites-available/myspd.kemenaglebak.com.conf \
            /etc/nginx/sites-enabled/myspd.kemenaglebak.com.conf
```

Di RHEL/Alma/Rocky, simpan langsung sebagai
`/etc/nginx/conf.d/myspd.kemenaglebak.com.conf` (tanpa symlink) dan ganti path
socket menjadi `/run/php-fpm/www.sock`.

Nonaktifkan default site bila bentrok:

```bash
sudo rm -f /etc/nginx/sites-enabled/default
```

Test dan reload:

```bash
sudo nginx -t
sudo systemctl reload nginx
```

---

## 9. Permission file

```bash
sudo chown -R www-data:www-data /var/www/myspd
sudo find /var/www/myspd -type d -exec chmod 755 {} \;
sudo find /var/www/myspd -type f -exec chmod 644 {} \;
sudo chmod 640 /var/www/myspd/php-mysql/config/db.local.php
```

Jika memakai SELinux (RHEL/Alma/Rocky):

```bash
sudo chcon -R -t httpd_sys_content_t /var/www/myspd
sudo setsebool -P httpd_can_network_connect_db 1
```

---

## 10. Firewall

```bash
sudo ufw allow 'Nginx Full'
sudo ufw status
```

Minimal port 80 harus terbuka. Port 3306 **jangan** dibuka ke publik.

---

## 11. Verifikasi

```bash
# 1. Halaman utama
curl -I http://myspd.kemenaglebak.com/

# 2. API tanpa sesi harus 401 (bukan 200 berisi data)
curl -i http://myspd.kemenaglebak.com/php-mysql/app_state.php

# 3. File SQL harus 403
curl -o /dev/null -s -w '%{http_code}\n' \
  http://myspd.kemenaglebak.com/php-mysql/database_sim_spd_kemenag_lebak.sql

# 4. File include harus 403
curl -o /dev/null -s -w '%{http_code}\n' \
  http://myspd.kemenaglebak.com/php-mysql/app_state_schema.php

# 5. Endpoint publik unit kerja harus 200 JSON
curl -s http://myspd.kemenaglebak.com/php-mysql/app_state.php?resource=units
```

Ekspektasi:

| URL | Status |
|---|---|
| `/` | 200 (HTML aplikasi) |
| `/php-mysql/app_state.php` | 401 JSON "Sesi login tidak ditemukan..." |
| `/php-mysql/database_sim_spd_kemenag_lebak.sql` | 403 |
| `/php-mysql/app_state_schema.php` | 403 |
| `?resource=units` | 200 JSON daftar unit |

Terakhir, buka di browser: `http://myspd.kemenaglebak.com/`

- Login `admin` / `admin123`.
- **Segera ganti password** lewat menu Profil / Manajemen User.
- Coba tambah/edit satu data, refresh halaman → data harus tetap ada (tersimpan
  di MySQL).

---

## 12. Update aplikasi berikutnya

```bash
# di lokal
npm run build

# upload frontend saja; php-mysql/config/db.local.php tetap aman
rsync -avz --delete --exclude 'php-mysql' dist/ user@SERVER_IP:/var/www/myspd/

# jika ada perubahan backend
rsync -avz --exclude 'config/db.local.php' php-mysql/ user@SERVER_IP:/var/www/myspd/php-mysql/

# di server
sudo chown -R www-data:www-data /var/www/myspd
```

Setelah update, lakukan hard refresh (Ctrl+Shift+R) di browser karena service
worker PWA menyimpan cache.

---

## 13. Catatan penting: HTTP vs HTTPS

Karena tahap ini **tanpa SSL**:

- Aplikasi tetap berfungsi normal sebagai website.
- **PWA tidak bisa di-install / service worker tidak aktif** di domain HTTP.
  Service worker hanya berjalan di HTTPS (atau `localhost`). Tombol "Install"
  akan gagal sampai SSL dipasang.
- Password login dikirim **tanpa enkripsi** di jaringan. Gunakan HTTP hanya
  untuk uji coba awal; pasang SSL sebelum dipakai pengguna nyata.

Jika siap pasang SSL (Let's Encrypt, gratis):

```bash
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d myspd.kemenaglebak.com
```

Certbot akan menambahkan blok `listen 443 ssl` dan redirect HTTP → HTTPS.
Setelah HTTPS aktif, cookie sesi otomatis memakai flag `Secure` (sudah diatur
di `config/koneksi.php`), dan PWA bisa di-install.

---

## 14. Troubleshooting

| Gejala | Penyebab umum | Solusi |
|---|---|---|
| **502 Bad Gateway** | Socket FPM salah / FPM mati | `ls /run/php/`, cocokkan `fastcgi_pass`, `systemctl restart php8.5-fpm` |
| **403** di halaman utama | Permission / SELinux | `chown -R www-data:www-data`, cek `error_log`, `chcon` untuk SELinux |
| **500** saat login | Kredensial DB salah / tabel belum di-import | Cek `/var/log/nginx/myspd.error.log` dan log PHP; uji `mysql -u myspd -p` |
| **413 Request Entity Too Large** | Upload foto/PDF besar | Naikkan `client_max_body_size` (Nginx) dan `post_max_size` (PHP) |
| **404** di `app_state.php` | Location regex / path salah | Pastikan file ada di `/var/www/myspd/php-mysql/` dan blok PHP memakai `^/php-mysql/app_state\.php$` |
| **Halaman blank / CSS tidak load** | Deploy di subfolder | Deploy di root domain, atau ubah `base` Vite + `start_url/scope` manifest |
| **Login gagal padahal password benar** | Database kosong / seed belum di-import | Import ulang `database_sim_spd_kemenag_lebak.sql` |
| **"Akun sedang aktif di perangkat lain" (409)** | Sesi lama masih tercatat | Tunggu ±5 menit (stale timeout) atau logout dari perangkat lama |
| **PWA tidak bisa di-install** | Masih HTTP | Pasang SSL (lihat bagian 13) |
| **Perubahan tidak muncul setelah deploy** | Cache service worker | Hard refresh / tutup semua tab aplikasi |

Cek log:

```bash
sudo tail -f /var/log/nginx/myspd.error.log
sudo tail -f /var/log/php8.5-fpm.log
sudo journalctl -u php8.5-fpm -n 100 --no-pager
```
