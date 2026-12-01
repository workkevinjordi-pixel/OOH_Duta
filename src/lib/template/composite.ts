import sharp from "sharp";
import type { LoadedTemplate } from "./load";

/**
 * Alpha blend per piksel (1 channel, 0..255) untuk area kepala.
 *
 * Nilai 0 di mana pun di luar zona feather, jadi piksel di sana PASTI sama dengan base.
 * Zona feather = area mask (nilai > 0) diperlebar `mask_feather_px` piksel.
 */
export async function computeBlendAlpha(t: LoadedTemplate): Promise<Buffer> {
  const { width, height, mask } = t;
  const feather = t.config.mask_feather_px;
  if (feather === 0) return Buffer.from(mask);

  const rawIn = { raw: { width, height, channels: 1 as const } };
  const blurred = await sharp(mask, rawIn)
    .blur(Math.max(0.3, feather / 3))
    .toColourspace("b-w")
    .raw()
    .toBuffer();
  const zone = await sharp(mask, rawIn)
    .threshold(1)
    .dilate(feather)
    .toColourspace("b-w")
    .raw()
    .toBuffer();
  if (blurred.length !== width * height || zone.length !== width * height) {
    throw new Error("hasil blur/dilate bukan 1 channel, ukuran buffer tidak sesuai");
  }

  const alpha = Buffer.alloc(width * height);
  for (let i = 0; i < alpha.length; i++) {
    alpha[i] = zone[i] > 0 ? blurred[i] : 0;
  }
  return alpha;
}

/**
 * Rumus terkunci (plan bagian 5):
 *   final = base (di luar mask) + layer generate (hanya di dalam mask) + overlay
 *
 * `layer` = RGBA mentah ukuran master. Hanya piksel di dalam mask yang diambil,
 * sisanya selalu dari base. Hasil: RGBA mentah ukuran master.
 */
export async function compositeMaster(t: LoadedTemplate, layer: Buffer): Promise<Buffer> {
  const { width, height, base, overlay } = t;
  const px = width * height;
  if (layer.length !== px * 4) {
    throw new Error("layer harus RGBA mentah dengan ukuran sama dengan master");
  }

  const alpha = await computeBlendAlpha(t);
  const out = Buffer.from(base);

  for (let i = 0; i < px; i++) {
    const a = Math.round((alpha[i] * layer[i * 4 + 3]) / 255);
    if (a === 0) continue;
    const o = i * 4;
    if (a === 255) {
      out[o] = layer[o];
      out[o + 1] = layer[o + 1];
      out[o + 2] = layer[o + 2];
    } else {
      const inv = 255 - a;
      out[o] = Math.round((layer[o] * a + base[o] * inv) / 255);
      out[o + 1] = Math.round((layer[o + 1] * a + base[o + 1] * inv) / 255);
      out[o + 2] = Math.round((layer[o + 2] * a + base[o + 2] * inv) / 255);
    }
  }

  if (!overlay) return out;

  return sharp(out, { raw: { width, height, channels: 4 } })
    .composite([{ input: overlay, raw: { width, height, channels: 4 } }])
    .raw()
    .toBuffer();
}
