# Spesifikasi aset template (untuk designer)

Satu template per jenis kelamin (pria, wanita) per properti. Setiap template satu folder berisi 4 file.

| File            | Isi                                                                                                  |
| --------------- | ---------------------------------------------------------------------------------------------------- |
| `base.png`      | Render rumah dan badan model **tanpa kepala**, sebesar resolusi master (minimal sebesar layar DOOH). |
| `head-mask.png` | Hitam putih. **Putih = area yang boleh diisi kepala user.** Sertakan leher secukupnya.               |
| `overlay.png`   | Layer di atas kepala: kerah baju, logo, teks, CTA. Transparan di luar elemen.                        |
| `template.json` | Posisi kepala dan ukuran output.                                                                     |

Semua gambar harus **persis berukuran sama** dengan `master_size`.

## Catatan desain

- Badan memakai baju **berkerah atau leher tinggi**, supaya kulit leher yang kelihatan minimal. Template hanya menampilkan kulit di area wajah dan leher, tanpa tangan.
- Kepala di layar DOOH harus cukup besar sehingga wajah jelas kalau dilihat dari trotoar.
- Tepi mask sebaiknya agak longgar di sekitar rambut dan hijab, karena kepala user bisa berbeda bentuk. Sistem melembutkan tepi mask (`mask_feather_px`).
- Apa pun di luar mask tidak akan pernah diubah oleh sistem. Elemen yang harus menimpa kepala (kerah yang naik ke leher, topi, teks) taruh di `overlay.png`.

## template.json

```json
{
  "id": "grand-rivera-male-01",
  "property": "grand-rivera",
  "gender": "male",
  "master_size": [1920, 1080],
  "head_anchor": { "cx": 1340, "cy": 380, "width": 300, "rotation_deg": 0 },
  "mask_feather_px": 6,
  "outputs": { "dooh": [1920, 1080], "story": [1080, 1920], "wa": [1080, 1350] },
  "crops": {
    "story": { "x": 1036, "y": 0, "w": 607, "h": 1080 },
    "wa": { "x": 908, "y": 0, "w": 864, "h": 1080 }
  }
}
```

- `head_anchor`: titik tengah kepala dan lebar kepala dalam piksel master.
- `crops`: area yang dipotong untuk versi story (9:16) dan WA (4:5). **Rasio crop harus sama dengan rasio output** (toleransi 2%), kalau tidak template ditolak. Contoh di atas: 607x1080 untuk 1080x1920, 864x1080 untuk 1080x1350.
- Rasio `outputs.dooh` harus sama dengan `master_size`. Sesuaikan ke resolusi layar asli (Q2).

## Cara cek sebelum dikirim

```bash
npm run template:check -- templates/<id-template>
```

Mengecek ukuran file, kepala berada di dalam mask, luas mask wajar, dan **background terkunci** (piksel di luar mask identik dengan template). Gambar contoh dengan kepala magenta ditulis ke `templates/<id>/_check/` untuk dilihat bersama.

Setelah lulus, set `TEMPLATE_PREFIX` di env sesuai awalan id (id template harus berbentuk `<prefix>-male-01` dan `<prefix>-female-01`).
