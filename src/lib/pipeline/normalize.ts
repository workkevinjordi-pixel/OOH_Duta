import sharp from "sharp";

export const MAX_PHOTO_SIDE = 1536;

/**
 * Normalisasi foto user: putar sesuai EXIF, buang semua metadata (termasuk lokasi),
 * resize sisi terpanjang ke MAX_PHOTO_SIDE, simpan sebagai JPEG.
 * sharp membuang metadata secara default selama withMetadata() tidak dipanggil.
 */
export async function normalizePhoto(input: Buffer): Promise<{
  buffer: Buffer;
  width: number;
  height: number;
}> {
  const { data, info } = await sharp(input)
    .rotate()
    .resize({
      width: MAX_PHOTO_SIDE,
      height: MAX_PHOTO_SIDE,
      fit: "inside",
      withoutEnlargement: true,
    })
    .jpeg({ quality: 92 })
    .toBuffer({ resolveWithObject: true });
  return { buffer: data, width: info.width, height: info.height };
}
