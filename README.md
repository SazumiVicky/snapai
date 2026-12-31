# SnapAI

Server HTTP ringan untuk mengirim pesan ke Snapchat My AI (Node.js + gRPC-Web + sidecar `curl_cffi` Chrome131 TLS impersonation). Total RAM runtime di container sekitar **145–175 MB**, latensi ~650–900 ms.

## Deploy di server

1. **Kredensial sesi:**
   File `.env` di repositori ini sudah berisi sesi Snapchat pada `SNAP_SESSION_B64`. `node_server.js` membaca file tersebut otomatis saat start, termasuk di dalam container. Repositori ini privat dan harus tetap privat karena isi `.env` memberi akses ke akun Snapchat.
   Jika sesi sudah tidak berlaku:
   - Login kembali ke Snapchat Web melalui Chrome di mesin lokal.
   - Buat ulang `.env` tanpa mencetak nilainya:

```bash
(umask 077; {
  printf 'SNAP_SESSION_B64='
  python3 sazumi_export_session.py <path ke Cookies> <SNAP_USER_ID>
  printf 'PORT=3003\nDISABLE_CDP_FALLBACK=1\n'
} > .env)
```

   Skrip ekspor membutuhkan `cryptography`. Setelah itu commit dan push `.env`, lalu rebuild di server.
   Alternatif: isi `SNAP_SESSION_B64` sebagai secret environment variable di server, atau gunakan `SNAP_SESSION_FILE=/data/snap_session.json` pada volume. Variabel environment yang sudah diatur saat proses berjalan lebih diutamakan daripada isi `.env`. Jika `SNAP_SESSION_B64` tidak ada, server mencari file sesi lalu `profile/Default/Cookies`.
2. **Build & Deploy di server:**
   - Jenis build: **Dockerfile** (menggunakan `Dockerfile` di root repositori, arsitektur `linux/amd64`).
   - Port container: `3003` (protokol HTTP; dapat diubah lewat env `PORT`).
   - Environment variables:
     - `PORT=3003`
     - `SNAP_USER_ID=<uuid akun Snapchat>` (opsional jika sudah terisi di dalam `SNAP_SESSION_B64` / `SNAP_SESSION_FILE`)
     - `SNAP_SESSION_B64=<base64>` **atau** `SNAP_SESSION_FILE=/data/snap_session.json`
     - `DISABLE_CDP_FALLBACK=1`
     - `SNAP_MYAI_CONV=REDACTED_SNAP_MYAI_CONV` (opsional, default My AI)
3. Verifikasi dengan `GET /status` hingga `"status":"ready"` dan `"token_source":"browserless"`.

## Endpoint

- `GET /?q=halo`: mengirim pesan ke My AI dan mengembalikan balasannya.
- `GET /q=halo`: alternatif dengan fungsi yang sama.
- `GET /status`: status server, sumber token, umur token, dan RSS Node.

Contoh respons:

```json
{"status":true,"q":"halo","reply":"Halo! Ada yang bisa aku bantu?","ms":648}
```

Permintaan diproses secara berurutan melalui antrean serial.

## Mekanisme Refresh Token

- Setiap 7 menit (dan otomatis saat respons `401`/`403`/`gRPC 16`), sidecar `sazumi_cffi_bridge.py` memanggil `POST https://accounts.snapchat.com/accounts/sso?client_id=web-calling-corp--prod` memakai TLS fingerprint `chrome131` untuk mencetak token `snap-ws-auth` baru, dilanjutkan heartbeat `POST https://web.snapchat.com/web-chat-session/refresh?client_id=web-calling-corp--prod`.
- Refresh token dan pengiriman pesan My AI berjalan sepenuhnya lewat HTTP.
- Jika suatu saat cookie sesi kedaluwarsa di sisi Snapchat (HTTP non-200 dari `accounts/sso`), buat ulang `.env` memakai `sazumi_export_session.py` seperti langkah di atas.

