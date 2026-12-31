# SnapAI

Server HTTP untuk mengirim pesan ke Snapchat My AI menggunakan Chromium headless dan Chrome DevTools Protocol.

## Deploy di server

1. Buat build service dari repositori ini dengan jenis build Dockerfile, menggunakan `Dockerfile` di root repositori.
2. Buat deployment service bertipe persistent/long-running dari image tersebut, dengan satu instance dan arsitektur linux/amd64.
3. Tambahkan port container `3002` dengan protokol HTTP. Variabel `PORT` dapat diubah jika menggunakan port lain.
4. Jalankan service dan periksa endpoint status.

## Endpoint

- `GET /?q=halo`: mengirim pesan ke My AI dan mengembalikan balasannya.
- `GET /q=halo`: alternatif dengan fungsi yang sama.
- `GET /status`: menampilkan status login dan server.

Contoh respons:

```json
{"status":true,"q":"halo","reply":"Halo! Ada yang bisa aku bantu?"}
```

Permintaan diproses satu per satu melalui antrean.

## Sesi login

Folder `profile` berisi sesi Snapchat yang sudah login, termasuk cookie, data penyimpanan browser, dan kunci enkripsi Fidelius, sehingga container dapat langsung berjalan tanpa login ulang. Pertahankan repositori ini dalam keadaan private karena isi profil memberi akses ke akun. Lindungi juga port service jika dipublikasikan.

Jika suatu saat sesi logout, login kembali melalui browser dengan profil tersebut, salin profil terbaru ke repositori ini tanpa cache dan file lock, lalu push dan rebuild di server.

## Versi Chromium

Image menggunakan Chromium 161.0.8219.4, sama dengan versi yang membuat profil ini, agar profil tidak dibuka oleh Chromium versi lebih lama.
