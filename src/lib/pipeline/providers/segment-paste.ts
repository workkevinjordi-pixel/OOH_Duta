import sharp from "sharp";
import type { HeadSwapProvider } from "../types";

/**
 * Pendekatan B (plan bagian 10): tanpa generative.
 * Potong area kepala dari foto user di sekitar kotak wajah, beri tepi elips lembut,
 * skala ke head_anchor. Cepat dan murah, tapi bisa terlihat "tempelan".
 * Segmentasi rambut/hijab yang presisi belum ada, jadi pakai potongan elips yang diperluas.
 */
export function createSegmentPasteProvider(): HeadSwapProvider {
  return {
    name: "segment-paste",
    async generate({ userPhoto, template, face }) {
      const [W, H] = template.master_size;
      const { cx, cy, width, rotation_deg } = template.head_anchor;

      const meta = await sharp(userPhoto).metadata();
      const pw = meta.width ?? 0;
      const ph = meta.height ?? 0;

      // Perluas kotak wajah supaya rambut/hijab ikut, lalu jepit ke batas foto.
      const grow = 1.7;
      const side = Math.round(Math.max(face.width, face.height) * grow);
      const fcx = face.x + face.width / 2;
      const fcy = face.y + face.height / 2 - face.height * 0.1;
      const left = Math.max(0, Math.round(fcx - side / 2));
      const top = Math.max(0, Math.round(fcy - side / 2));
      const cw = Math.min(side, pw - left);
      const ch = Math.min(side, ph - top);

      const crop = await sharp(userPhoto)
        .extract({ left, top, width: cw, height: ch })
        .resize({ width: Math.round(width), height: Math.round((width * ch) / cw) })
        .ensureAlpha()
        .toBuffer({ resolveWithObject: true });

      const ellipse = Buffer.from(
        `<svg xmlns="http://www.w3.org/2000/svg" width="${crop.info.width}" height="${crop.info.height}">
          <defs><radialGradient id="g"><stop offset="75%" stop-color="#fff"/><stop offset="100%" stop-color="#000"/></radialGradient></defs>
          <ellipse cx="50%" cy="50%" rx="50%" ry="50%" fill="url(#g)"/></svg>`,
      );
      const soft = await sharp(crop.data)
        .composite([{ input: ellipse, blend: "dest-in" }])
        .rotate(rotation_deg, { background: { r: 0, g: 0, b: 0, alpha: 0 } })
        .png()
        .toBuffer({ resolveWithObject: true });

      const x = Math.round(cx - soft.info.width / 2);
      const y = Math.round(cy - soft.info.height / 2);
      const image = await sharp({
        create: { width: W, height: H, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
      })
        .composite([{ input: soft.data, left: Math.max(0, x), top: Math.max(0, y) }])
        .png()
        .toBuffer();
      return { image, meta: { approach: "B", grow } };
    },
  };
}
