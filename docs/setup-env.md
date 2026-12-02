# Setup environment lokal

Project Supabase: https://supabase.com/dashboard/project/ynovwctdjgdidotzobiv
Repo: https://github.com/workkevinjordi-pixel/OOH_Duta

## 1. Buat `.env.local`

```bash
cp .env.example .env.local
```

`.env.local` sudah di-ignore git. `.env.example` yang boleh di-commit, tanpa secret.

## 2. Ambil key Supabase

Buka Dashboard > Project Settings > API Keys:

1. `NEXT_PUBLIC_SUPABASE_URL` sudah terisi dari `.env.example`.
2. `NEXT_PUBLIC_SUPABASE_ANON_KEY`: salin key **anon / publishable**.
3. `SUPABASE_SERVICE_ROLE_KEY`: salin key **service_role / secret**. Ini melewati RLS, jangan dibagikan atau ditaruh di chat dan commit.

## 3. Generate token player

```bash
openssl rand -hex 32
```

Tempel hasilnya ke `PLAYER_TOKEN`.

## 4. Isi sisanya

- `ADMIN_EMAIL_ALLOWLIST`: email moderator, pisah koma (daftar final menunggu Q5).
- `RETENTION_DAYS=7` dan `PUBLIC_BASE_URL=http://localhost:3000` biarkan default.
- `HEADSWAP_PROVIDER` dan `HEADSWAP_API_KEY` kosongkan sampai M3.

## 5. Apply migration ke Supabase

Cara A, CLI:

```bash
supabase login
supabase link --project-ref ynovwctdjgdidotzobiv
supabase db push --remote
```

Cara B, tanpa CLI: buka Dashboard > SQL Editor, tempel isi
`supabase/migrations/20261201000000_init.sql`, lalu Run.

Cek di Dashboard > Table Editor ada 4 tabel (`submissions`, `events`, `moderation_log`, `settings`), dan di Storage ada bucket `uploads`, `outputs`, `templates` (semua private).

## 6. Jalankan

```bash
npm install
npm run dev
```

Buka http://localhost:3000.

## Akun moderator (admin)

Login admin memakai email dan password Supabase Auth.

1. Dashboard Supabase > Authentication > Users > Add user > Create new user. Isi email dan password, centang Auto Confirm User.
2. Tambahkan email yang sama ke `ADMIN_EMAIL_ALLOWLIST` di `.env.local` (dan di Vercel). Akun yang tidak ada di daftar ini ditolak walau login berhasil.
3. Buka http://localhost:3000/admin.

## Pengaturan awal lewat admin

Tab Pengaturan: isi interval slot, slot UGC per loop, dan iklan reguler setelah bisnis memutuskan. Selama kosong, player memakai default sementara (3 slot, 10 detik).

## Cron retensi dan rate limit

Generate dua rahasia, lalu isi `CRON_SECRET` dan `IP_HASH_SALT`:

```bash
openssl rand -hex 32
openssl rand -hex 16
```

- Cron penghapusan media berjalan harian lewat `vercel.json` (`/api/cron/retention`). Di Vercel, tambahkan `CRON_SECRET` sebagai Environment Variable, Vercel mengirimnya otomatis sebagai Bearer token.
- Tes manual: `curl -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/retention`
- Migration tambahan (`20261201010000_rate_limit.sql` dan `20261201020000_wipe_personal.sql`) menambah kolom `ip_hash` dan mengizinkan nama dan nomor WA dikosongkan. Jalankan `supabase db push --remote` lagi.
- Setelah masa retensi, submission yang **tidak** mencentang minat dihapus foto, output, nama, dan nomor WA-nya. Yang mencentang minat hanya dihapus medianya, datanya tetap untuk leads.
- Batas kiriman per nomor WA dan per IP bisa diubah di admin, tab Pengaturan.

## Load test (staging)

Naikkan batas rate limit di admin dulu, lalu:

```bash
npm run loadtest -- --base https://<staging> --photo ./eval/photos/selfie.jpg --count 50 --minutes 10
```

## 7. Env di Vercel (nanti)

Project Settings > Environment Variables, isi semua variabel yang sama. Beda di:

- `PUBLIC_BASE_URL` = domain Vercel / domain final.
- Tandai `SUPABASE_SERVICE_ROLE_KEY`, `HEADSWAP_API_KEY`, `PLAYER_TOKEN` sebagai Sensitive.
- Pisahkan nilai Preview dan Production kalau pakai project Supabase berbeda.

## Provider head swap (keputusan pilihan 1)

Aturan D4 ("semua piksel di luar kepala identik 100% dengan template") dilonggarkan untuk provider `openai-scene`: AI menggambar ulang seluruh gambar dan hasilnya dipakai langsung. Hasilnya jauh lebih menyatu, tapi rumah dan teks bisa sedikit berbeda dari desain asli.

Pengamannya:

- Skor penyimpangan otomatis di luar area kepala. Hasil yang berubah terlalu banyak ditolak (batas sementara 25, atur lewat `HEADSWAP_MAX_DRIFT`).
- Moderator memeriksa rumah, logo, dan teks promo di tab Review sebelum tayang.

Env untuk mengaktifkan:

```
HEADSWAP_PROVIDER=openai-scene
HEADSWAP_QUALITY=high
HEADSWAP_API_KEY=<key OpenAI>
```

Jangan pakai `HEADSWAP_MODEL=chatgpt-image-latest`: modelnya hanya menerima ukuran tetap, sehingga bingkai tambahan ikut digambar dan wajah terlalu dihaluskan. Biarkan kosong (model default).

`openai-edit` (mask ketat, D4 terjaga) dan `segment-paste` tetap tersedia sebagai cadangan.

## Layar display DOOH

Alamat layar yang ditampilkan di DOOH: `https://<domain>/display?token=<PLAYER_TOKEN>` (sama dengan `/player`). Tautannya juga tersedia di admin, tab Antrian tayang, tombol Buka layar display.

Semuanya otomatis setelah moderator approve:

1. Foto yang disetujui masuk antrian tayang.
2. Layar mengambil daftar terbaru di setiap pergantian slide, jadi foto yang baru disetujui masuk setelah slide yang sedang tampil selesai.
3. Setelah tayang, status berubah menjadi `aired` dan event `aired` tercatat.
4. Urutan slideshow: iklan (slide 1), lalu foto yang siap (slide 2 dan seterusnya, maksimal `ugc_slots_per_loop`), lalu iklan lagi. Foto tetap berputar di slideshow selama `ugc_window_minutes` (default 60 menit) setelah pertama tayang. Tanpa iklan, foto diputar bergantian terus.
5. Layar memenuhi seluruh area. Sisa layar di sisi gambar diisi salinan gambar yang dibuat buram, tidak ada pita hitam atau berwarna. Tekan F atau klik dua kali untuk layar penuh di browser biasa (perangkat kiosk atau widget CMS biasanya sudah penuh).

Tidak ada foto dan tidak ada iklan: layar cadangan statis tampil. Layar tidak pernah kosong.

## Auto approve (uji coba)

Ada dua jenis layar. `/display` untuk 16:9 dan `/display-21` untuk 2:1 (gambar 2:1 memenuhi layar; resolusi default 1536x768, ganti lewat `&screen=WxH`; `&area=768x384` mengecilkan gambar ke tengah dengan sisa hitam). Iklan tiap layar diatur terpisah di admin, tab Pengaturan: "Iklan reguler di layar 16:9" dan "Iklan reguler di layar 2:1". Kalau iklan 2:1 di admin dan env kosong, `/display-21` memakai `public/demo/ad-21-scan.jpg` dan `ad-21-promo.jpg`. Default lewat env: `DEFAULT_AD_URL`/`DEFAULT_AD_QR` (16:9) dan `DEFAULT_AD_URL_21`/`DEFAULT_AD_QR_21` (2:1). Foto pengunjung masih satu versi (16:9); di `/display-21` foto dipotong sedikit di atas dan bawah supaya memenuhi layar (`FILL_Y` di `src/components/player.tsx`).

### Grand Kamaya (template kedua dari foto yang sama)

Setiap foto pria diproses dua kali lewat OpenAI: versi Grand Rivera dan versi Grand Kamaya (`templates/grand-kamaya-male-01`, 2:1). Versi Kamaya hanya tayang di `/display-21`, tepat setelah versi Rivera, dan disimpan di `outputs/<id>/dooh-extra.jpg`. Kegagalannya tidak menggagalkan hasil utama (event `generate_extra_fail`). Hanya dibuat untuk consent `2026-12-v2` ke atas, karena v1 hanya menyebut Grand Rivera. Matikan dengan env `EXTRA_TEMPLATE_MALE=off`.

Selama `AUTO_APPROVE=true` (atau saklar Auto approve di admin menyala), foto yang selesai diproses langsung disetujui, masuk antrian tayang, dan muncul di `/display` tanpa review moderator. Persetujuannya tercatat sebagai `system:auto-approve` di `moderation_log`.

**Sebelum go-public:** matikan saklar di admin (tab Pengaturan) dan ubah `AUTO_APPROVE` di Vercel menjadi `false`, supaya moderator memeriksa foto sebelum tayang.
