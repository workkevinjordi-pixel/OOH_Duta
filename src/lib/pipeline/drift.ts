import sharp from "sharp";
import type { LoadedTemplate } from "@/lib/template";

const SW = 192;
const SH = 108;

/**
 * Seberapa jauh gambar utuh hasil AI menyimpang dari desain asli di LUAR area kepala.
 * Rata-rata selisih mutlak per channel (0 sampai 255) pada versi kecil kedua gambar.
 * Pengaman karena aturan "rumah dan teks identik" (D4) dilonggarkan: hasil yang berubah banyak ditolak.
 */
export async function sceneDrift(generated: Buffer, template: LoadedTemplate): Promise<number> {
  const { width: W, height: H } = template;
  const refSource =
    template.reference ??
    (await sharp(template.base, { raw: { width: W, height: H, channels: 4 } })
      .png()
      .toBuffer());

  const small = (img: Buffer) =>
    sharp(img).removeAlpha().resize(SW, SH, { fit: "fill" }).raw().toBuffer();
  const [a, b] = await Promise.all([small(generated), small(refSource)]);

  // Area kepala (mask scene bila ada, kalau tidak mask kepala), diperlebar supaya perubahan wajah tidak ikut dihitung
  const headMask = template.sceneMask ?? template.mask;
  const m = await sharp(headMask, { raw: { width: W, height: H, channels: 1 } })
    .resize(SW, SH, { fit: "fill" })
    .threshold(1)
    .dilate(3)
    .toColourspace("b-w")
    .raw()
    .toBuffer();

  let sum = 0;
  let n = 0;
  for (let i = 0; i < SW * SH; i++) {
    if (m[i] > 0) continue;
    for (let c = 0; c < 3; c++) sum += Math.abs(a[i * 3 + c] - b[i * 3 + c]);
    n += 3;
  }
  return n ? sum / n : 0;
}

/** Batas skor penyimpangan, sementara. Sampel: hasil bagus 7,4; hasil ChatGPT yang disetujui client 28,8; hasil rusak (garis bingkai) 35,5. Atur lewat HEADSWAP_MAX_DRIFT dan kalibrasi ulang dengan lebih banyak foto. */
export const DEFAULT_MAX_DRIFT = 25;
