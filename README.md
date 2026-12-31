# SnapAI

Server HTTP ringan untuk mengirim pesan ke Snapchat My AI (Node.js + gRPC-Web + sidecar `curl_cffi` Chrome131 TLS impersonation). Total RAM runtime di container sekitar **145–175 MB**, latensi ~650–900 ms.

## Deploy di server

1. **Siapkan kredensial sesi (JANGAN commit ke git):**
   Ekspor kredensial sekali di mesin lokal:
   - Opsi A (Secret env, tanpa volume):
     ```bash
     python3 sazumi_export_session.py <path ke Cookies> <SNAP_USER_ID>
     ```
     Salin output base64 ke secret environment variable `SNAP_SESSION_B64` di server.
   - Opsi B (Persistent Volume, direkomendasikan agar cookie rotasi ikut tersimpan):
     ```bash
     python3 sazumi_export_session.py <path ke Cookies> <SNAP_USER_ID> ./snap_session.json
     ```
     Upload `snap_session.json` ke volume (misalnya `/data/snap_session.json`) dan set `SNAP_SESSION_FILE=/data/snap_session.json`.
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
- Jika suatu saat cookie sesi kedaluwarsa di sisi Snapchat (HTTP non-200 dari `accounts/sso`), ekspor ulang kredensial lalu perbarui `SNAP_SESSION_B64` / `SNAP_SESSION_FILE`.

