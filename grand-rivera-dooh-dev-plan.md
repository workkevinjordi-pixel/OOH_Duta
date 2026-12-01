# Development Plan: Grand Rivera DOOH "Liat Dirimu di Depan Rumah Impian" (Uji Coba)

> File ini adalah brief kerja untuk Claude Code. Kerjakan per milestone, berurutan. Jangan lompat ke milestone berikutnya sebelum acceptance criteria milestone sekarang terpenuhi. Kalau ada keputusan yang ditandai **[KEPUTUSAN]** atau **[TANYA]**, berhenti dan tanyakan dulu ke Kevin.

---

## 1. Ringkasan

Campaign DOOH untuk properti Grand Rivera (dan nantinya Kamaya) di Makassar. Audiens scan QR di billboard DOOH milik client (area Car Free Day), isi data diri, upload foto, lalu sistem menempelkan **kepala** user ke template "pemilik rumah" di depan render rumah. Hasilnya dimoderasi manual, lalu tayang di DOOH. User dapat hasil gambar untuk dibagikan ke IG Story dan WhatsApp. Data yang diisi menjadi sumber leads.

Fokus dokumen ini adalah **uji coba**:

- **Fase 0:** tes internal kualitas pipeline dengan 30 sampai 50 foto. Syarat lanjut: minimal ~90% hasil layak tayang.
- **Fase 1:** live di 1 sesi CFD dengan moderasi manual, notifikasi WA manual, dan staf di lapangan.

---

## 2. Keputusan yang sudah dikunci

| # | Keputusan |
|---|---|
| D1 | Hasil foto **benar-benar tayang** di DOOH aktif milik client. |
| D2 | Hook campaign: **"Liat dirimu di depan rumah impian"**. |
| D3 | Pendekatan **head swap**, bukan face swap. Seluruh kepala user (wajah, rambut, hijab, kacamata) diambil dari foto, ditempel ke badan template. |
| D4 | **AI tidak boleh mengubah rumah atau background.** Semua piksel di luar area kepala harus identik 100% dengan template. |
| D5 | Template uji coba: **pria** dan **wanita**. Template hanya menampilkan kulit di area wajah/leher, tanpa tangan. Template pasangan ditunda. |
| D6 | Data diri diambil **sebelum** generate. Ada checkbox minat properti (tidak tercentang default). |
| D7 | 3 consent terpisah (lihat bagian 7). Age gate 17+. |
| D8 | Foto user dihapus dari server **X hari** setelah tayang. Default X = 7, bisa dikonfigurasi. |
| D9 | Moderasi **manual** oleh manusia untuk uji coba. Moderasi AI dipertimbangkan nanti. |
| D10 | Notifikasi WA sebelum tayang dikirim **manual** lewat WA Business (link `wa.me` dengan pesan terisi otomatis). |
| D11 | Short URL disediakan sebagai jalur cadangan selain QR. |
| D12 | Jam tayang, panjang loop, dan jumlah slot UGC **belum final** (menunggu diskusi bisnis). Semua dibuat sebagai konfigurasi, bukan hardcode. |

---

## 3. Pertanyaan terbuka (tanyakan sebelum milestone terkait)

- **[TANYA] Q1, sebelum M5:** Sistem CMS/player DOOH client apa? Bisa memutar **URL web** (fullscreen browser) atau hanya file gambar/video yang di-upload manual? Ini menentukan bentuk integrasi player.
- **[TANYA] Q2, sebelum M2:** Resolusi dan rasio layar DOOH (contoh asumsi: 1920x1080 landscape).
- **[TANYA] Q3, sebelum M3:** Provider AI untuk head swap. Diputuskan dari hasil benchmark Fase 0 (lihat M3).
- **[TANYA] Q4, sebelum M1:** Domain/short URL final dan akun hosting yang dipakai.
- **[TANYA] Q5, sebelum M6:** Siapa saja yang butuh akses admin (email moderator).

---

## 4. Tech stack (usulan, bisa diubah)

| Bagian | Pilihan | Alasan |
|---|---|---|
| Web app | Next.js (App Router) + TypeScript + Tailwind CSS | Satu repo untuk landing, admin, dan player. Deploy cepat. |
| Hosting | Vercel | Simpel untuk uji coba. |
| Database + Storage + Auth admin | Supabase (Postgres, Storage, Auth) | Cepat untuk prototipe, ada row level security dan signed URL. |
| Deteksi wajah di browser | MediaPipe Face Detection (web) | Validasi foto instan sebelum upload. |
| Image processing server | `sharp` | Resize, crop, compositing layer, export multi ukuran. |
| Head swap | **Provider-agnostic interface**, kandidat dievaluasi di M3 | Jangan kunci ke satu vendor sebelum benchmark. |
| Background job | Supabase queue / tabel job + worker route, atau Inngest | Proses generate bisa 10 sampai 60 detik, jangan di request utama. |
| Cron (hapus foto) | Vercel Cron atau Supabase scheduled function | Untuk D8. |

> Kalau Kevin punya preferensi stack lain, ikuti preferensinya. Arsitektur di bawah tetap berlaku.

---

## 5. Arsitektur

```
[QR / short URL]
      │  ?p=grand-rivera&loc=cfd-01&utm_...
      ▼
[Landing page (mobile)] ──► [Form data + consent] ──► [Upload foto + validasi di browser]
                                                              │
                                                              ▼
                                                  [API: buat submission + simpan foto]
                                                              │
                                                              ▼
                                                  [Worker: pipeline head swap]
                                                   1. normalisasi foto
                                                   2. generate kepala di area mask
                                                   3. composite: template terkunci + kepala
                                                   4. render 3 ukuran output
                                                              │
                                                              ▼
                                                  [Antrian moderasi (admin)]
                                                   approve / reject (+ alasan)
                                                              │
                                    ┌─────────────────────────┼──────────────────────┐
                                    ▼                         ▼                      ▼
                          [Halaman hasil user]      [Antrian tayang DOOH]    [Kirim WA manual]
                           download / share          player URL / export      wa.me link
                                                              │
                                                              ▼
                                                  [Cron: hapus foto X hari setelah tayang]
```

### Prinsip penting: background terkunci (D4)

Output akhir **wajib** dihasilkan dengan rumus:

```
final = template_base (di luar mask) + hasil_generate (hanya di dalam mask kepala) + template_overlay
```

Artinya walaupun model AI menghasilkan gambar penuh, sistem hanya mengambil piksel di dalam mask kepala. Semua piksel lain diambil langsung dari file template. Buat test otomatis yang membandingkan piksel di luar mask antara output dan template: harus identik (toleransi 0, kecuali area feather tepi mask yang didefinisikan).

---

## 6. Spesifikasi aset template (untuk graphic designer client)

Setiap template (pria, wanita) per properti terdiri dari:

| File | Isi |
|---|---|
| `base.png` | Render rumah + badan model **tanpa kepala**, resolusi master (minimal sebesar layar DOOH). |
| `head-mask.png` | Mask hitam/putih area kepala (putih = area yang boleh diisi kepala user). Sertakan area leher secukupnya. |
| `overlay.png` | Layer di atas kepala, misalnya kerah baju, logo, teks, CTA. Transparan di luar elemen. |
| `template.json` | Metadata posisi kepala. |

Contoh `template.json`:

```json
{
  "id": "grand-rivera-male-01",
  "property": "grand-rivera",
  "gender": "male",
  "master_size": [1920, 1080],
  "head_anchor": { "cx": 1340, "cy": 380, "width": 300, "rotation_deg": 0 },
  "mask_feather_px": 6,
  "outputs": {
    "dooh": [1920, 1080],
    "story": [1080, 1920],
    "wa": [1080, 1350]
  },
  "crops": {
    "story": { "x": 860, "y": 0, "w": 960, "h": 1080 },
    "wa": { "x": 900, "y": 60, "w": 860, "h": 1020 }
  }
}
```

Catatan untuk designer:
- Badan pakai baju **berkerah atau leher tinggi**, supaya kulit leher yang kelihatan minimal.
- Ukuran kepala di layar DOOH harus cukup besar sehingga wajah jelas kalau difoto dari trotoar.
- Siapkan satu versi **story** dan **wa** kalau crop otomatis tidak bagus secara komposisi (opsional, `crops` bisa diganti file terpisah).

---

## 7. Teks consent dan disclaimer (draft, review legal client)

Checkbox di form:

1. **(Wajib)** Saya setuju foto saya diproses dan ditampilkan di billboard digital Grand Rivera pada periode campaign. Foto saya akan dihapus dari server paling lambat {X} hari setelah ditayangkan dan tidak digunakan untuk keperluan lain.
2. **(Opsional, tidak tercentang)** Saya tertarik dengan properti Grand Rivera dan bersedia dihubungi melalui WhatsApp.
3. **(Wajib)** Saya berusia 17 tahun ke atas dan foto yang saya unggah adalah foto saya sendiri.

Simpan di database: versi teks consent, timestamp, dan nilai tiap checkbox. Teks consent disimpan sebagai konstanta berversi (`CONSENT_VERSION`), bukan string lepas.

---

## 8. Alur user dan layar

Semua layar mobile first. Bahasa Indonesia santai. Hindari em dash di semua copy.

1. **Landing**
   - Headline: "Liat dirimu di depan rumah impian"
   - Penjelasan singkat 3 langkah (isi data, upload foto, tunggu tayang)
   - CTA: "Mulai"
   - Baca parameter `p` (properti) dan `loc` (lokasi) dari URL, simpan di session.
2. **Data diri**
   - Nama, nomor WhatsApp (validasi format Indonesia: `08xx` atau `+628xx`, normalisasi ke `628xx`)
   - Pilih template: Pria / Wanita
   - 3 checkbox consent (bagian 7)
3. **Panduan foto + upload**
   - Panduan visual: wajah lurus ke depan, cahaya dari depan, satu orang saja, tanpa filter.
   - Ambil dari kamera atau galeri.
   - Validasi di browser (MediaPipe): tepat 1 wajah, ukuran wajah minimal ~20% lebar foto, tidak terlalu gelap/blur. Kalau gagal, tampilkan alasan spesifik dan minta foto ulang.
4. **Proses**
   - Status loading dengan copy yang jujur ("Lagi kami proses, sekitar 30 detik").
   - Polling status submission.
5. **Preview + menunggu moderasi**
   - Tampilkan hasil (versi story) dengan watermark "Preview".
   - Info: "Foto kamu lagi dicek tim kami sebelum tayang. Kami kabari lewat WhatsApp sebelum muncul di billboard."
   - Estimasi waktu tayang (berdasarkan posisi antrian x interval slot dari konfigurasi). Kalau konfigurasi belum ada, sembunyikan estimasi.
6. **Hasil final** (setelah approved)
   - Tombol "Bagikan" pakai Web Share API dengan file (fallback: download).
   - Tombol "Simpan ke galeri".
   - Jangan menjanjikan "langsung post ke IG Story". Copy: "Simpan lalu upload ke Story kamu".
7. **Ditolak**
   - Pesan sopan dan alasan umum (foto kurang jelas, dll), ajakan coba lagi.

Halaman status bisa dibuka ulang lewat link unik (token) yang juga dikirim via WA.

---

## 9. Model data (Postgres)

```sql
submissions (
  id uuid pk,
  public_token text unique,        -- untuk link status user
  property text,                   -- 'grand-rivera' | 'kamaya'
  location text,                   -- dari QR, mis. 'cfd-01'
  template_id text,
  name text,
  phone_wa text,                   -- format 628xx
  interested boolean,              -- checkbox minat
  consent_display boolean,
  consent_age boolean,
  consent_version text,
  status text,                     -- lihat state machine
  reject_reason text null,
  photo_path text null,            -- storage, dihapus oleh cron
  output_dooh_path text null,
  output_story_path text null,
  output_wa_path text null,
  queue_position int null,
  scheduled_air_at timestamptz null,
  aired_at timestamptz null,
  wa_notified_at timestamptz null,
  deleted_media_at timestamptz null,
  utm jsonb,
  created_at timestamptz,
  updated_at timestamptz
)

events (
  id bigserial pk,
  submission_id uuid null,
  session_id text,
  name text,                       -- lihat daftar event analytics
  props jsonb,
  created_at timestamptz
)

moderation_log (
  id bigserial pk,
  submission_id uuid,
  moderator_email text,
  action text,                     -- approve | reject | skip | requeue
  reason_code text null,
  note text null,
  created_at timestamptz
)

settings (
  key text pk,
  value jsonb                      -- slot_interval_sec, ugc_slots_per_loop, loop_sec, retention_days, submissions_open
)
```

### State machine `submissions.status`

```
submitted → processing → generated → pending_review → approved → queued → aired → media_deleted
                    └──► failed                  └──► rejected → media_deleted
```

### Reason code moderasi (wajib dipilih saat reject)

- `quality_face_distorted`
- `quality_blur_dark`
- `quality_wrong_crop`
- `content_inappropriate`
- `content_not_own_photo`
- `content_minor`
- `other`

Data ini penting untuk membedakan masalah input foto vs masalah model.

---

## 10. Pipeline head swap (spesifikasi)

Buat interface yang tidak terikat vendor:

```ts
interface HeadSwapProvider {
  name: string;
  generate(input: {
    userPhoto: Buffer;
    template: TemplateConfig;
    templateBase: Buffer;
    headMask: Buffer;
  }): Promise<{ image: Buffer; meta: Record<string, unknown> }>;
}
```

Langkah:

1. **Normalisasi:** perbaiki orientasi EXIF, hapus metadata EXIF (termasuk lokasi), resize sisi terpanjang ke ~1536 px.
2. **Deteksi ulang di server:** pastikan 1 wajah. Kalau gagal, status `failed` dengan alasan.
3. **Generate:** panggil provider dengan instruksi menempatkan kepala user (termasuk rambut/hijab/kacamata apa adanya) pada posisi `head_anchor`, menyesuaikan cahaya dan warna dengan scene.
4. **Composite terkunci:** ambil hanya piksel area mask (dengan feather), tempel di atas `base.png`, lalu tumpuk `overlay.png`.
5. **Export:** 3 ukuran sesuai `template.json`, format JPEG kualitas tinggi (DOOH bisa PNG jika diminta CMS).
6. **Simpan** ke storage privat, akses hanya lewat signed URL.

Kandidat pendekatan untuk dievaluasi di M3 (pilih berdasarkan data, bukan asumsi):
- **A.** Model image editing berbasis instruksi yang menerima 2 gambar (foto user + template) lalu hasilnya di-composite ulang dengan mask.
- **B.** Segmentasi kepala (wajah + rambut + hijab) dari foto user, lalu transform ke `head_anchor` + color matching, tanpa generative. Paling cepat dan murah, tapi bisa terlihat "tempelan".
- **C.** Kombinasi B lalu harmonisasi cahaya/tepi dengan model generative hanya di area mask.

Simpan nama provider dan parameter di `meta` setiap hasil untuk perbandingan.

---

## 11. Admin dan moderasi (`/admin`)

Akses: Supabase Auth, allowlist email moderator.

Fitur:
- **Antrian review:** daftar `pending_review`, tampilkan foto asli kecil + hasil besar berdampingan. Tombol Approve / Reject (wajib pilih reason code). Shortcut keyboard (A = approve, R = reject) supaya cepat saat CFD.
- **Antrian tayang:** urutan `approved/queued`, bisa geser urutan, tombol **Skip darurat**, tombol tandai "Sudah tayang".
- **Notif WA manual:** tombol "Kirim WA" membuka `https://wa.me/{phone}?text={pesan}` dengan pesan terisi. Setelah diklik, isi `wa_notified_at`.
  - Contoh pesan: "Halo {nama}! Foto kamu bakal muncul di billboard Grand Rivera sekitar jam {jam}. Siapin kamera ya! Lihat hasilnya di sini: {link_status}"
- **Toggle `submissions_open`:** untuk menutup pendaftaran kalau antrian penuh. Landing menampilkan pesan "Antrian lagi penuh, coba lagi minggu depan".
- **Settings:** slot interval, jumlah slot UGC per loop, retention days.
- **Export leads (CSV):** hanya submission dengan `interested = true`, kolom: nama, nomor WA, properti, lokasi, waktu daftar.
- **Dashboard funnel:** angka dari tabel `events` (bagian 13).

Semua aksi moderator dicatat di `moderation_log`.

---

## 12. Player DOOH

Tergantung jawaban Q1.

- **Opsi 1 (CMS bisa putar URL):** route `/player?token=...` yang fullscreen, memutar playlist: konten iklan reguler + item `queued` sesuai `settings`. Polling API tiap beberapa detik. Saat item tampil, otomatis tandai `aired`. Ada fallback gambar statis kalau API gagal (jangan pernah layar kosong/error).
- **Opsi 2 (CMS hanya file):** admin punya tombol "Download untuk tayang" (file DOOH dengan nama berurutan) dan moderator/operator upload manual ke CMS, lalu tandai "Sudah tayang" di admin.

Player diakses dengan token rahasia di env, bukan publik.

---

## 13. Analytics (event funnel)

Catat ke tabel `events`:

| Event | Kapan |
|---|---|
| `landing_view` | Landing dibuka (dengan `utm`, `loc`) |
| `form_start` | User mulai isi form |
| `form_submit` | Form valid terkirim |
| `photo_validation_fail` | Validasi browser gagal (dengan alasan) |
| `upload_success` | Foto terupload |
| `generate_success` / `generate_fail` | Hasil pipeline (dengan durasi ms dan provider) |
| `moderation_approve` / `moderation_reject` | Dengan reason code |
| `aired` | Tayang di DOOH |
| `wa_notified` | Tombol kirim WA diklik |
| `share_click` / `download_click` | Di halaman hasil |

Dashboard admin menampilkan: jumlah per tahap, conversion antar tahap, rata-rata waktu generate, rata-rata waktu submit sampai tayang, % reject per reason code, % centang minat.

---

## 14. Retensi data dan keamanan

- **Cron harian:** hapus `photo_path` dan semua file output untuk submission yang `aired_at` atau waktu reject sudah lewat `retention_days`. Isi `deleted_media_at`, ubah status ke `media_deleted`. Data teks (nama, WA, consent) tetap untuk leads yang centang minat. Untuk yang tidak centang minat, **[KEPUTUSAN]** apakah data teks juga dihapus (rekomendasi: hapus nomor WA juga, simpan agregat saja).
- Storage bucket **privat**, semua akses lewat signed URL berumur pendek.
- Hapus EXIF dari foto saat normalisasi.
- Rate limit: maksimal 3 submission per nomor WA per hari dan per IP per jam (konfigurasi).
- Batas upload: 10 MB, hanya JPEG/PNG/HEIC (konversi HEIC ke JPEG).
- Jangan log foto atau nomor WA ke console/log provider.
- Secret (API key provider, token player) hanya di environment variable.

---

## 15. Milestone dan task

### M0. Setup project
- [ ] Init Next.js + TypeScript + Tailwind, ESLint, Prettier.
- [ ] Setup Supabase project, migration untuk tabel di bagian 9.
- [ ] Storage bucket privat: `uploads`, `outputs`, `templates`.
- [ ] `.env.example` lengkap (lihat bagian 17).
- [ ] README singkat cara run lokal.

**Acceptance:** `npm run dev` jalan, migration ter-apply, bisa koneksi ke Supabase.

### M1. Template system
- [ ] Loader `template.json` + validasi schema (zod).
- [ ] Siapkan **template dummy** (placeholder base, mask, overlay) supaya development tidak menunggu designer.
- [ ] Fungsi composite terkunci (bagian 5) dengan `sharp`.
- [ ] Test otomatis: piksel di luar mask identik dengan `base.png`.
- [ ] Export 3 ukuran output.

**Acceptance:** dengan input kepala dummy, output 3 ukuran keluar dan test background terkunci lulus.

### M2. Pipeline head swap + adapter provider
- [ ] Interface `HeadSwapProvider`.
- [ ] Implementasi minimal 2 kandidat pendekatan (bagian 10).
- [ ] Normalisasi + deteksi wajah server.
- [ ] Worker job dengan status update dan retry 1x saat error provider.

**Acceptance:** satu foto masuk, hasil final keluar lewat worker, status berpindah dengan benar, durasi tercatat.

### M3. Harness evaluasi Fase 0
- [ ] Script CLI: `npm run eval -- --input ./eval/photos --provider <name>`.
- [ ] Jalankan semua foto uji ke semua provider kandidat.
- [ ] Hasilkan **contact sheet HTML** (foto asli | hasil per provider) + `results.csv` (file, provider, durasi, biaya estimasi, kolom skor kosong).
- [ ] Form penilaian sederhana di contact sheet: Layak / Tidak + alasan, export ke CSV.
- [ ] Ringkasan: % layak per provider, rata-rata durasi, estimasi biaya per 1000 generate.

**Acceptance:** Kevin bisa menilai semua hasil dan memilih provider. **Gate:** lanjut ke Fase 1 hanya jika provider terpilih mencapai ~90% layak tayang. **[KEPUTUSAN]** pilihan provider final.

Panduan dataset uji (30 sampai 50 foto): campuran pria/wanita, berhijab, berkacamata, kulit gelap dan terang, foto gelap, foto miring sedikit, selfie dekat, foto setengah badan.

### M4. Landing page dan alur user
- [ ] Layar 1 sampai 7 di bagian 8.
- [ ] Validasi foto di browser (MediaPipe).
- [ ] Polling status, halaman status via `public_token`.
- [ ] Web Share API dengan fallback download.
- [ ] Event analytics di setiap tahap.
- [ ] Tampilan "antrian penuh" saat `submissions_open = false`.

**Acceptance:** alur end to end jalan di iPhone Safari dan Android Chrome, termasuk upload dari kamera, share, dan kasus foto ditolak validasi.

### M5. Player DOOH
- [ ] Sesuai jawaban Q1 (opsi 1 atau 2 di bagian 12).
- [ ] Fallback aman jika API gagal.

**Acceptance:** item approved muncul di player sesuai urutan dan otomatis/ manual tertandai `aired`.

### M6. Admin dan moderasi
- [ ] Auth + allowlist.
- [ ] Antrian review dengan shortcut keyboard.
- [ ] Antrian tayang, skip darurat, tandai tayang.
- [ ] Tombol kirim WA manual.
- [ ] Settings, toggle submissions, export CSV leads.
- [ ] Dashboard funnel.

**Acceptance:** moderator bisa memproses 1 submission dari review sampai tayang dalam kurang dari 30 detik kerja.

### M7. Retensi, keamanan, hardening
- [ ] Cron penghapusan media.
- [ ] Rate limit, batas file, konversi HEIC.
- [ ] Error state yang ramah di semua layar.
- [ ] Load test ringan: 50 submission dalam 10 menit tanpa job hilang.

**Acceptance:** cron terbukti menghapus file di environment staging, load test lulus.

### M8. Persiapan live Fase 1 (1 sesi CFD)
- [ ] QR dan short URL dengan UTM khusus uji coba, dites dari jarak sebenarnya di lokasi.
- [ ] Template final dari designer sudah terpasang dan lulus test background terkunci.
- [ ] Cek tampilan hasil di layar DOOH asli (keterbacaan wajah dari trotoar).
- [ ] Checklist operasional: 1 moderator, 1 sampai 2 staf lapangan, HP dengan WA Business, koneksi internet cadangan.
- [ ] Runbook singkat: apa yang dilakukan jika provider down, antrian penuh, atau ada konten bermasalah tayang.

**Acceptance:** dry run internal di lokasi berhasil 5 submission end to end sebelum hari H.

---

## 16. Definisi sukses uji coba (baseline, bukan target)

Setelah 1 sesi CFD, laporkan:
- Jumlah scan, submit, generate sukses, approved, tayang.
- Conversion per tahap.
- % reject dan distribusi reason code.
- Rata-rata waktu generate dan waktu submit sampai tayang.
- % centang minat properti (kualitas leads).
- Jumlah share/download.

Angka ini jadi dasar keputusan bisnis untuk jam tayang, kapasitas slot, dan apakah perlu template pasangan serta moderasi AI.

---

## 17. Environment variables

```
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
HEADSWAP_PROVIDER=            # nama provider terpilih
HEADSWAP_API_KEY=
PLAYER_TOKEN=
ADMIN_EMAIL_ALLOWLIST=        # dipisah koma
RETENTION_DAYS=7
PUBLIC_BASE_URL=
```

---

## 18. Di luar scope uji coba

- Template pasangan.
- Moderasi AI otomatis.
- Notifikasi WA otomatis (WhatsApp Business API).
- Integrasi CRM sales.
- Multi lokasi DOOH dan properti Kamaya (struktur data sudah siap, aset belum).
- Penjadwalan jam tayang berbasis aturan bisnis (menunggu diskusi client).

---

## 19. Aturan kerja untuk Claude Code

- Kerjakan per milestone, commit per task dengan pesan yang jelas.
- Tulis test untuk logika kritis: composite terkunci, state machine, validasi nomor WA, cron retensi.
- Jangan pernah mengirim foto user ke layanan pihak ketiga selain provider head swap yang sudah disetujui.
- Semua copy UI dalam Bahasa Indonesia santai, tanpa em dash.
- Berhenti dan tanya untuk setiap **[TANYA]** dan **[KEPUTUSAN]**.
