# Runbook hari H

Prinsip: layar DOOH tidak boleh kosong atau menampilkan konten bermasalah. Kalau ragu, cabut item dan biarkan layar memutar iklan reguler atau layar cadangan.

## Konten bermasalah tayang

1. Admin > Antrian tayang > **Skip darurat** pada item itu (ada konfirmasi). Item dicabut dari playlist untuk putaran berikutnya. Player menyusun daftar di awal tiap putaran, jadi item itu masih bisa tampil sampai putaran yang sedang berjalan selesai.
2. Kalau harus hilang saat itu juga: opsi 1, muat ulang halaman player di perangkat layar (daftar disusun ulang tanpa item itu). Opsi 2, hapus file dari program di Viplex Express lalu kirim ulang.
3. Catat alasan (Skip darurat otomatis tercatat di log moderasi). Kalau polanya berulang, perketat review dan catat reason code.

## Provider head swap down atau error

Tanda: banyak submission berstatus `failed`, atau dashboard menunjukkan generate gagal naik. Pengguna melihat "Ada kendala saat memproses".

1. Setiap job sudah mencoba ulang 1 kali otomatis.
2. Matikan **Pendaftaran dibuka** di Pengaturan supaya orang tidak terus gagal. Landing menampilkan pesan antrian penuh.
3. Cek status layanan provider. Kalau lama, pindah ke provider cadangan: ubah `HEADSWAP_PROVIDER` (mis. `segment-paste`) di Vercel lalu redeploy.
4. Item `submitted` yang macet dijalankan ulang otomatis oleh sweep selama halaman Review admin terbuka. `processing` lebih dari 10 menit otomatis ditandai failed.
5. Nyalakan pendaftaran lagi setelah satu tes sukses.

## Antrian penuh

- Matikan **Pendaftaran dibuka**. Yang sudah masuk tetap diproses.
- Tambah slot UGC per loop atau kurangi iklan reguler hanya kalau bisnis setuju.
- Jangan menjanjikan jam tayang kalau interval slot belum diisi.

## Internet di lokasi mati

- Layar (opsi 1): player memakai daftar terakhir yang berhasil diambil, lalu layar cadangan. Tidak ada layar kosong.
- Pindah ke hotspot HP cadangan untuk laptop moderator.
- Pengunjung memakai data seluler sendiri, jadi pendaftaran tidak terganggu selama server hidup.

## Layar kosong atau player tidak berubah

1. Muat ulang `/player?token=...` di perangkat layar.
2. Kalau token tertolak, layar menampilkan layar cadangan. Cek `PLAYER_TOKEN` di Vercel dan URL di widget Web Page.
3. Kalau perangkat layar tidak bisa membuka URL: pakai opsi 2. Admin > Antrian tayang > Download tiap item, unggah ke Viplex Express, lalu **Sudah tayang**.

## Orang melaporkan tidak bisa mengirim

- "Antrian lagi penuh": pendaftaran sedang dimatikan, nyalakan kalau sudah siap.
- "Terlalu banyak kiriman dari jaringan ini": batas per IP kena (banyak orang satu jaringan). Naikkan batas di Pengaturan.
- "Nomor ini sudah mengirim beberapa foto hari ini": batas per nomor kena, memang disengaja. Naikkan di Pengaturan kalau perlu.
- Foto ditolak validasi: ikuti pesannya (terang, wajah lurus, satu orang, dekatkan kamera).
- Foto HEIC: minta pakai kamera langsung (Ambil foto) atau foto JPEG.

## Hasil jelek tapi lolos generate

- Reject dengan reason code yang tepat (`quality_face_distorted`, `quality_wrong_crop`, dll.). Pengguna melihat pesan sopan dan diajak coba lagi.
- Pola jelek di jenis foto tertentu (hijab, kacamata, foto gelap) dicatat untuk keputusan provider atau moderasi AI.

## Salah kirim WA atau butuh menghubungi pengguna

- Tombol Kirim WA hanya membuka WhatsApp dengan pesan terisi, kamu yang menekan kirim. Kalau salah, minta maaf lewat chat itu juga.
- Pengguna yang meminta fotonya dihapus: catat id submission, hapus manual di Supabase (Storage `uploads` dan `outputs`, lalu kosongkan path di baris submission), dan tandai `media_deleted`.

## Setelah kejadian

Catat waktu, penyebab, dan apa yang dilakukan. Perbarui runbook ini kalau ada langkah baru.
