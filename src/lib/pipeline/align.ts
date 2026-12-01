import sharp from "sharp";
import type { FaceBox } from "./types";

/**
 * Selaraskan gambar utuh hasil provider ke template: skala dan geser supaya wajah di hasil
 * menempati kotak wajah target (posisi wajah model di template). Hasil: RGBA mentah ukuran master,
 * transparan di area yang tidak tertutup gambar hasil (di sana composite memakai base).
 */
export async function alignToTarget(
  generated: Buffer,
  size: [number, number],
  src: FaceBox,
  dst: FaceBox,
): Promise<Buffer> {
  const [W, H] = size;
  const s = dst.width / src.width;
  const sw = Math.round(W * s);
  const sh = Math.round(H * s);
  const left = Math.round(dst.x + dst.width / 2 - s * (src.x + src.width / 2));
  const top = Math.round(dst.y + dst.height / 2 - s * (src.y + src.height / 2));

  const scaled = await sharp(generated)
    .resize(sw, sh, { fit: "fill" })
    .ensureAlpha()
    .png()
    .toBuffer();

  const x0 = Math.max(0, left);
  const y0 = Math.max(0, top);
  const x1 = Math.min(W, left + sw);
  const y1 = Math.min(H, top + sh);
  const canvas = sharp({
    create: { width: W, height: H, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  });
  if (x1 <= x0 || y1 <= y0) return canvas.raw().toBuffer();

  const visible = await sharp(scaled)
    .extract({ left: x0 - left, top: y0 - top, width: x1 - x0, height: y1 - y0 })
    .png()
    .toBuffer();
  return canvas
    .composite([{ input: visible, left: x0, top: y0 }])
    .raw()
    .toBuffer();
}

export function largestFace(faces: FaceBox[]): FaceBox | null {
  return faces.reduce<FaceBox | null>(
    (best, f) => (!best || f.width * f.height > best.width * best.height ? f : best),
    null,
  );
}
