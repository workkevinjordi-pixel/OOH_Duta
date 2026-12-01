import sharp from "sharp";
import type { TemplateConfig } from "./schema";

/**
 * Taruh gambar kepala (PNG/JPEG, boleh transparan) di kanvas ukuran master sesuai `head_anchor`.
 * Hasil: RGBA mentah ukuran master, transparan di luar kepala.
 */
export async function placeHeadLayer(head: Buffer, config: TemplateConfig): Promise<Buffer> {
  const [W, H] = config.master_size;
  const { cx, cy, width, rotation_deg } = config.head_anchor;

  const resized = await sharp(head)
    .ensureAlpha()
    .resize({ width: Math.round(width) })
    .rotate(rotation_deg, { background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer({ resolveWithObject: true });
  const tw = resized.info.width;
  const th = resized.info.height;

  const left = Math.round(cx - tw / 2);
  const top = Math.round(cy - th / 2);
  const x0 = Math.max(0, left);
  const y0 = Math.max(0, top);
  const x1 = Math.min(W, left + tw);
  const y1 = Math.min(H, top + th);

  const canvas = sharp({
    create: { width: W, height: H, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  });
  if (x1 <= x0 || y1 <= y0) return canvas.raw().toBuffer();

  const visible = await sharp(resized.data)
    .extract({ left: x0 - left, top: y0 - top, width: x1 - x0, height: y1 - y0 })
    .png()
    .toBuffer();

  return canvas
    .composite([{ input: visible, left: x0, top: y0 }])
    .raw()
    .toBuffer();
}
