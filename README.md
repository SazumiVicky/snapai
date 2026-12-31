# SnapAI

Server HTTP ringan untuk mengirim pesan ke Snapchat My AI (Node.js + gRPC-Web + sidecar `curl_cffi` Chrome131 TLS impersonation). Total RAM runtime di container sekitar **145–175 MB**, latensi ~650–900 ms.

## Deploy di server

1. **Kredensial sesi:**
   File `.env` di repositori ini sudah berisi sesi Snapchat pada `SNAP_SESSION_B64`. `node_server.js` membaca file tersebut otomatis saat start, termasuk di dalam container. Repositori ini privat dan harus tetap privat karena isi `.env` memberi akses ke akun Snapchat.
   Jika sesi sudah tidak berlaku, ganti akun lewat halaman `GET /switch` atau buat ulang `.env` memakai `sazumi_export_session.py`:

```bash
(umask 077; {
  printf 'SNAP_SESSION_B64='
  python3 sazumi_export_session.py <path ke Cookies> <SNAP_USER_ID>
  printf 'PORT=3003\nDISABLE_CDP_FALLBACK=1\n'
} > .env)
```

2. **Build & Deploy di server:**
   - Jenis build: **Dockerfile** (menggunakan `Dockerfile` di root repositori, arsitektur `linux/amd64`).
   - Port container: `3003` (protokol HTTP; dapat diubah lewat env `PORT`).
   - Environment variables:
     - `PORT=3003`
     - `SWITCH_PASSWORD=<sandi halaman /switch>` (jika kosong, server membuat sandi acak dan mencetaknya di log `READY`)
     - `SNAP_USER_ID=<uuid akun Snapchat>` (opsional jika sudah terisi di dalam `SNAP_SESSION_B64` / `SNAP_SESSION_FILE`)
     - `SNAP_SESSION_B64=<base64>` **atau** `SNAP_SESSION_FILE=/data/snap_session.json`
     - `DISABLE_CDP_FALLBACK=1`
     - `SNAP_MYAI_CONV=<uuid percakapan My AI>` (opsional; ganti nilai ini di env atau `.env` jika akun baru memiliki ID percakapan My AI yang berbeda dari default)
3. Verifikasi dengan `GET /status` hingga `"status":"ready"` dan `"token_source":"browserless"`.

## Endpoint

- `GET /?q=halo`: mengirim pesan ke My AI dan mengembalikan balasannya.
- `GET /q=halo`: alternatif dengan fungsi yang sama.
- `GET /status`: status server, sumber token, umur token, dan RSS Node.
- `GET /switch`: halaman Ganti Akun (dilindungi `SWITCH_PASSWORD`) untuk login Snapchat lewat RPC gRPC-Web `WebLogin` dan memperbarui `.env` secara langsung.

Contoh respons:

```json
{"status":true,"q":"halo","reply":"Halo! Ada yang bisa aku bantu?","ms":648}
```

Permintaan diproses secara berurutan melalui antrean serial.

## Mekanisme Refresh Token

- Setiap 7 menit (dan otomatis saat respons `401`/`403`/`gRPC 16`), sidecar `sazumi_cffi_bridge.py` memanggil `POST https://accounts.snapchat.com/accounts/sso?client_id=web-calling-corp--prod` memakai TLS fingerprint `chrome131` untuk mencetak token `snap-ws-auth` baru, dilanjutkan heartbeat `POST https://web.snapchat.com/web-chat-session/refresh?client_id=web-calling-corp--prod`.
- Refresh token dan pengiriman pesan My AI berjalan sepenuhnya lewat HTTP.
