# snapai

[English](README.md) | [Bahasa Indonesia](README.id.md)

snapai adalah server HTTP kecil untuk ngobrol dengan Snapchat My AI dari aplikasi kamu sendiri. Kamu kirim pertanyaan lewat HTTP, lalu snapai meneruskannya ke My AI memakai akun Snapchat biasa, menunggu balasannya, dan mengembalikannya dalam bentuk JSON. Pertanyaan juga bisa disertai gambar supaya My AI bisa melihat isinya.

Proyek ini tidak resmi dan sama sekali tidak berafiliasi dengan Snap Inc.

## Fitur

- API HTTP sederhana, cukup panggil `GET /?q=halo` dan balasannya langsung keluar dalam JSON
- Kirim gambar (PNG, JPG, atau GIF) bersama pertanyaan lewat `POST /`
- Token diperbarui sendiri setiap 7 menit tanpa browser
- Ada halaman `/switch` untuk login ke akun Snapchat dan menyimpan sesinya
- Bisa memakai proxy HTTP untuk proses login
- Ringan, biasanya sekitar 150 MB RAM dengan balasan di bawah satu detik
- Permintaan diproses lewat satu antrean supaya balasan tidak tertukar

## Cara kerjanya

Ada dua proses. `node_server.js` adalah server HTTP yang berbicara dengan protokol chat web Snapchat (gRPC Web). Server ini menjalankan `sazumi_cffi_bridge.py`, layanan Python kecil yang memakai curl_cffi supaya request terlihat seperti Chrome, karena Snapchat membutuhkannya untuk token login dan refresh sesi. Kamu cukup menjalankan server Node, bridge-nya diurus otomatis.

## Kebutuhan

- Node.js 22 atau lebih baru
- Python 3.10 atau lebih baru dengan paket dari `requirements.txt` (kalau belum terpasang, server akan memakai `uv run` bila uv tersedia)
- Akun Snapchat yang sudah punya My AI
- Chromium atau Google Chrome, hanya dibutuhkan saat login lewat `/switch`

## Instalasi

```bash
git clone https://github.com/SazumiVicky/snapai.git
cd snapai
pip install -r requirements.txt
cp .env.example .env
```

Tidak ada dependensi npm, jadi tidak perlu menjalankan `npm install`.

## Konfigurasi

Semua pengaturan ada di `.env`. Server membacanya saat start, dan juga menulis sesi ke file itu setelah login atau refresh token, jadi pastikan file tersebut bisa ditulis.

| Variabel | Default | Fungsi |
| --- | --- | --- |
| `PORT` | `3003` | Port HTTP |
| `BRIDGE_PORT` | `9456` | Port internal untuk bridge Python |
| `PYTHON_BIN` | `python3` | Perintah Python untuk menjalankan bridge |
| `SNAP_SESSION_B64` | kosong | Sesi Snapchat, diisi oleh `/switch` |
| `SNAP_USER_ID` | kosong | UUID akun Snapchat, diisi oleh `/switch` |
| `SNAP_MYAI_CONV` | kosong | UUID percakapan My AI milik akun |
| `SWITCH_PASSWORD` | acak | Password halaman `/switch` |
| `CDP_URL` | port lokal 9333 | Endpoint DevTools Chromium yang dipakai `/switch` |
| `DISABLE_CDP_FALLBACK` | kosong | Isi `1` supaya refresh token tidak mencoba lewat browser |
| `SWITCH_PROXY_HOST` | kosong | Host proxy untuk proses login |
| `SWITCH_PROXY_PORT` | kosong | Port proxy |
| `SWITCH_PROXY_USER` | kosong | Username proxy |
| `SWITCH_PROXY_PASS` | kosong | Password proxy |
| `SNAP_HOST_LABEL` | hostname | Nama yang tampil di halaman `/switch` |
| `SNAP_ENV_PATH` | `./.env` | Lokasi lain untuk file env yang dibaca dan diperbarui bridge |
| `SYNC_ENV_PATH` | kosong | File env lain yang ikut menerima sesi baru setelah login |

Kalau `SWITCH_PASSWORD` dibiarkan kosong, server membuat password acak setiap kali start dan mencetaknya di baris log `READY`.

Perlakukan `.env` seperti password. Siapa pun yang memegang `SNAP_SESSION_B64` kamu bisa memakai akun Snapchat kamu, jadi jangan pernah di-commit atau dibagikan.

## Mendapatkan sesi

Cara paling gampang adalah lewat halaman `/switch`. Halaman ini mengendalikan Chromium sungguhan lewat protokol DevTools, login ke Snapchat web, lalu menyimpan cookie-nya ke `.env`.

1. Jalankan Chromium dengan remote debugging

```bash
chromium --headless=new --remote-debugging-port=9333 --user-data-dir=/tmp/snapai-chrome
```

2. Pastikan `CDP_URL` di `.env` mengarah ke port itu, lalu jalankan server dengan `npm start`
3. Buka `/switch` di server lewat browser dan buka kuncinya dengan `SWITCH_PASSWORD`
4. Masukkan username atau email Snapchat dan password. Kalau Snapchat meminta kode, captcha, atau pengecekan "Confirm It's You", halaman akan memberi tahu langkahnya. Untuk pengecekan lewat email, cukup buka tautan yang dikirim Snapchat
5. Setelah halaman bilang login berhasil, sesi tersimpan dan server restart sendiri

Sesudah itu Chromium boleh dimatikan. Jangan buka sesi akun yang sama di browser lain secara bersamaan, karena Snapchat memutar cookie dan sesi yang tersimpan bisa mati.

Kalau halaman tidak menemukan percakapan My AI, isi `SNAP_MYAI_CONV` sendiri. Caranya buka chat My AI di Snapchat web, UUID percakapannya ada di address bar.

## Menjalankan di lokal

```bash
npm start
```

Kalau semuanya siap, di log akan muncul baris seperti ini

```
READY {"port":3003,"bridge_port":9456,"token_source":"browserless","cred_source":"env","conv_version":"0","switch_password":"..."}
```

Supaya tetap jalan di background, pakai pm2, systemd, screen, atau apa pun yang biasa kamu pakai.

## Menjalankan dengan Docker

Image ini bisa dijalankan di host Docker, VPS, atau PaaS mana pun yang bisa build Dockerfile. Chromium tidak ikut di dalam image, jadi cara paling mudah adalah ambil sesi dulu di komputer sendiri lalu berikan `.env` ke container.

```bash
docker build -t snapai .
docker run -d --name snapai -p 3003:3003 -v "$(pwd)/.env:/app/.env" snapai
```

Mount `.env` sebagai file lebih disarankan daripada `--env-file`, karena server menulis cookie hasil refresh ke file itu sehingga tetap ada setelah restart. Kalau platform kamu cuma bisa mengatur environment variable, masukkan nilai dari `.env` ke sana. Tetap jalan, hanya saja `SNAP_SESSION_B64` harus diganti manual kalau sesinya mati.

## API

Semua respons berbentuk JSON. Permintaan diproses satu per satu sesuai urutan.

### Bertanya

```bash
curl "http://localhost:3003/?q=halo"
```

```json
{"status":true,"q":"halo","reply":"Halo! Ada yang bisa aku bantu?","ms":648}
```

`GET /q=halo` juga bisa dipakai kalau kamu tidak bisa memakai query string.

### Mengirim gambar

Pakai `POST /` dengan body JSON. `media` bisa berupa URL gambar, string base64, atau data URI.

```bash
curl -X POST http://localhost:3003/ \
  -H "Content-Type: application/json" \
  -d '{"q":"ini gambar apa?","media":"https://example.com/kucing.jpg"}'
```

Atau unggah file lewat multipart form data dengan field `q` dan `media`.

```bash
curl -X POST http://localhost:3003/ \
  -F "q=ini gambar apa?" \
  -F "media=@kucing.jpg"
```

```json
{"status":true,"q":"ini gambar apa?","reply":"Itu kucing oranye yang sedang tidur di sofa.","ms":2140}
```

Body teks biasa yang dikirim sebagai `text/plain` juga diterima dan dianggap sebagai pertanyaan. Batas ukuran body 25 MB.

### Error

```json
{"status":false,"error":"empty query"}
```

Status 400 berarti permintaan kosong atau salah format, 413 berarti body terlalu besar, dan 500 berarti Snapchat gagal menjawab.

### Status

```bash
curl http://localhost:3003/status
```

```json
{"status":"ready","mode":"node_grpc_cffi","token_source":"browserless","credential_source":"env","port":3003,"bridge_port":9456,"uid_loaded":true,"token_age_sec":42,"conv_version":"1234","node_rss_mb":61.3}
```

`status` tetap `initializing` sampai token pertama siap.

### Halaman switch

`GET /switch` menampilkan halaman login. Halaman ini memanggil `/switch/auth`, `/switch/meta`, `/switch/login`, `/switch/answer`, `/switch/state`, dan `/switch/reset`. Biasanya kamu tidak perlu memanggilnya manual.

## Troubleshooting

### Semua permintaan gagal dengan error token

Kemungkinan besar sesinya kedaluwarsa atau ter-logout. Login ulang lewat `/switch` atau tempel `SNAP_SESSION_B64` yang baru ke `.env` lalu restart.

### Sesi mati beberapa menit setelah login

Ada yang memakai cookie yang sama, biasanya browser yang dipakai login atau salinan server lain. Jalankan satu instance saja per akun dan tutup browser login.

### Muncul `SNAP_MYAI_CONV missing` di log

ID percakapan masih kosong. Isi sesuai penjelasan di bagian mendapatkan sesi.

### `bridge startup timeout`

Bridge Python gagal jalan. Cek apakah paket dari `requirements.txt` sudah terpasang untuk Python di `PYTHON_BIN` dan `BRIDGE_PORT` tidak sedang dipakai.

### `/switch` tidak bisa terhubung ke browser

Chromium belum jalan atau `CDP_URL` salah port. Buka alamat `CDP_URL` sendiri dan pastikan hasilnya JSON.

### My AI tidak membaca gambar

Yang didukung hanya PNG, JPG, dan GIF. Video dan audio tidak diterima Snapchat web untuk My AI.

## Lisensi

Dirilis dengan lisensi MIT. Teks lengkapnya ada di [LICENSE](LICENSE).
