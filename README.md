# SnapAI

Server HTTP ringan untuk mengirim pesan ke Snapchat My AI (Node.js + gRPC-Web + sidecar `curl_cffi` Chrome131 TLS impersonation). Total RAM runtime di container sekitar **145–175 MB**, latensi ~650–900 ms.

## Deploy di server

1. **Kredensial sesi:**
   File `.env` di repositori ini sudah berisi sesi Snapchat pada `SNAP_SESSION_B64`. `node_server.js` membaca file tersebut otomatis saat start, termasuk di dalam container. Repositori ini privat dan harus tetap privat karena isi `.env` memberi akses ke akun Snapchat.
   Jika sesi sudah tidak berlaku, ganti akun lewat halaman `GET /switch`. Halaman ini menyuruh browser engine (Chromium dengan CDP di `CDP_URL`, default `http://127.0.0.1:9333/json`) login ke web Snapchat, lalu mengambil cookie sesi dari browser itu dan menulis `SNAP_SESSION_B64` serta `SNAP_USER_ID` ke `.env`.

2. **Build & Deploy di server:**
   - Jenis build: **Dockerfile** (menggunakan `Dockerfile` di root repositori, arsitektur `linux/amd64`).
   - Port container: `3003` (protokol HTTP; dapat diubah lewat env `PORT`).
   - Environment variables:
     - `PORT=3003`
     - `SWITCH_PASSWORD=<sandi halaman /switch>` (jika kosong, server membuat sandi acak dan mencetaknya di log `READY`)
     - `SNAP_USER_ID=<uuid akun Snapchat>` (opsional jika sudah terisi di dalam `SNAP_SESSION_B64`)
     - `SNAP_SESSION_B64=<base64 JSON {uid, cookies}>`
     - `CDP_URL=http://127.0.0.1:9333/json` (browser engine yang dipakai `/switch` dan penjaga sesi)
     - `DISABLE_CDP_FALLBACK=1`
     - `SNAP_MYAI_CONV=<uuid percakapan My AI>` (opsional; ganti nilai ini di env atau `.env` jika akun baru memiliki ID percakapan My AI yang berbeda dari default)
3. Verifikasi dengan `GET /status` hingga `"status":"ready"` dan `"token_source":"browserless"`.

## Endpoint

- `GET /?q=halo`: mengirim pesan ke My AI dan mengembalikan balasannya.
- `GET /q=halo`: alternatif dengan fungsi yang sama.
- `GET /status`: status server, sumber token, umur token, dan RSS Node.
- `GET /switch`: halaman Ganti Akun (dilindungi `SWITCH_PASSWORD`) yang login ke web Snapchat lewat browser engine CDP, lalu menyimpan sesi baru ke `.env` dan memulai ulang bridge serta server.
- `POST /switch/auth`: membuka kunci halaman dengan sandi halaman.
- `POST /switch/login`: memulai login di browser engine dengan `identifier` dan `password`.
- `POST /switch/answer`: mengirim password, kode OTP/2FA/TOTP, atau jawaban captcha teks ke browser engine.
- `GET /switch/state`: status proses login untuk polling dari halaman (`pending`, `password`, `otp`, `tfa`, `totp`, `captcha`, `ok`, `error`).
- `POST /switch/reset`: membatalkan proses login yang sedang berjalan.

Contoh respons:

```json
{"status":true,"q":"halo","reply":"Halo! Ada yang bisa aku bantu?","ms":648}
```

Permintaan diproses secara berurutan melalui antrean serial.

## Mekanisme Refresh Token

- Setiap 7 menit (dan otomatis saat respons `401`/`403`/`gRPC 16`), sidecar `sazumi_cffi_bridge.py` memanggil `POST https://accounts.snapchat.com/accounts/sso?client_id=web-calling-corp--prod` memakai TLS fingerprint `chrome131` untuk mencetak token `snap-ws-auth` baru, dilanjutkan heartbeat `POST https://web.snapchat.com/web-chat-session/refresh?client_id=web-calling-corp--prod`.
- Refresh token dan pengiriman pesan My AI berjalan sepenuhnya lewat HTTP.
