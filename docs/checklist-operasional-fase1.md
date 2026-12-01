# Checklist operasional Fase 1 (1 sesi CFD)

## Peran

| Peran          | Jumlah             | Tugas                                                                                 |
| -------------- | ------------------ | ------------------------------------------------------------------------------------- |
| Moderator      | 1                  | Duduk dengan laptop di `/admin`, tab Review. Approve dan reject.                      |
| Staf lapangan  | 1 sampai 2         | Mengajak orang scan, membantu foto dan upload, menjaga QR tetap terlihat.             |
| Operator layar | 1 (bisa merangkap) | Memastikan layar dan player menyala. Kalau opsi 2, mengunggah file ke Viplex Express. |

## H-14 sampai H-7

- [ ] Domain final dan hosting Vercel terpasang (Q4). `PUBLIC_BASE_URL` diisi domain final.
- [ ] Semua env terisi di Vercel (lihat `docs/setup-env.md`), termasuk `CRON_SECRET`, `IP_HASH_SALT`, `PLAYER_TOKEN`, `ADMIN_EMAIL_ALLOWLIST`.
- [ ] Migration ter-apply di Supabase production (`supabase db push --remote`).
- [ ] Akun moderator dibuat dan bisa login ke `/admin`.
- [ ] Template final dari designer terpasang di `templates/`, lulus `npm run template:check`. `TEMPLATE_PREFIX` diperbarui.
- [ ] Keputusan provider head swap (hasil benchmark Fase 0, gate sekitar 90% layak). `HEADSWAP_PROVIDER` diisi.
- [ ] Konfirmasi ke client: perangkat layar (multimedia player atau sending card), widget Web Page di Viplex Express, resolusi layar (Q2). Tentukan opsi 1 (player URL) atau opsi 2 (unggah file).
- [ ] Bisnis memutuskan interval slot, slot UGC per loop, dan iklan reguler. Isi di admin, tab Pengaturan.
- [ ] Review legal client untuk teks consent. Kalau teks berubah, naikkan `CONSENT_VERSION` di `src/lib/consent.ts`.
- [ ] Naikkan batas rate limit per IP (CFD: banyak orang satu jaringan seluler).

## H-7 sampai H-1

- [ ] Generate QR: `npm run qr -- --base https://<domain-final> --code cfd`. Cetak dari file SVG.
- [ ] Tes QR dari **jarak sebenarnya** di lokasi, dengan beberapa HP (iPhone Safari dan Android Chrome), siang hari dan kalau perlu terkena silau. Aturan praktis: jarak pindai sekitar 10 kali ukuran QR.
- [ ] Short link cadangan (`/r/cfd`) tertulis jelas di dekat QR atau di layar.
- [ ] Cek tampilan hasil di layar DOOH asli: wajah terbaca dari trotoar, tidak terpotong.
- [ ] Player: buka `/player?token=...` di perangkat layar, pastikan fallback tampil kalau token salah dan layar tidak pernah kosong.
- [ ] Load test di staging: `npm run loadtest` (50 submission dalam 10 menit, hasil LULUS).
- [ ] Cron retensi tes manual: `curl -H "Authorization: Bearer $CRON_SECRET" https://<domain>/api/cron/retention`.

## Dry run di lokasi (acceptance M8)

Lakukan **5 submission end to end** dengan staf sebagai penguji, dari HP berbeda.

- [ ] Scan QR dari jarak sebenarnya, form terisi, foto terupload.
- [ ] Hasil jadi sekitar 30 detik, preview ber-watermark tampil.
- [ ] Moderator approve (tombol A), item masuk antrian tayang.
- [ ] Tombol Kirim WA membuka WhatsApp dengan pesan terisi, link status bisa dibuka.
- [ ] Item tampil di layar DOOH asli, status otomatis menjadi `aired` (opsi 1) atau ditandai manual (opsi 2).
- [ ] Halaman hasil: Bagikan dan Simpan ke galeri jalan di iPhone dan Android.
- [ ] Minimal 1 foto sengaja ditolak (reject) dan halaman penolakan tampil sopan.
- [ ] Skip darurat dicoba sekali: item hilang dari layar di putaran berikutnya.

## Hari H

Bawa: laptop moderator, HP dengan WA Business, HP cadangan dengan hotspot (koneksi internet cadangan), power bank, kabel, QR cadangan tercetak.

- [ ] Layar dan player menyala, fallback terlihat.
- [ ] `submissions_open` aktif (tab Pengaturan, Pendaftaran dibuka).
- [ ] Halaman Review terbuka di laptop moderator, pintasan A dan R dicoba.
- [ ] Moderator memantau tab Antrian tayang. Jangan biarkan antrian lebih panjang dari yang bisa tayang. Kalau penuh, matikan Pendaftaran dibuka.
- [ ] Kirim WA ke tiap orang yang mau tayang, sebelum fotonya muncul.

## Sesudah acara

- [ ] Export leads CSV (tab Pengaturan).
- [ ] Catat angka tab Dashboard: scan, submit, generate sukses, approved, tayang, konversi, persen reject per alasan, rata-rata waktu generate dan daftar sampai tayang, persen centang minat, jumlah share dan download.
- [ ] Pastikan cron retensi berjalan dan media terhapus sesuai `retention_days`.
