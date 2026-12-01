import { readFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { templateSchema, type TemplateConfig } from "./schema";

export interface LoadedTemplate {
  config: TemplateConfig;
  /** RGBA mentah (4 channel) ukuran master */
  base: Buffer;
  /** Greyscale mentah (1 channel) ukuran master, 255 = area kepala */
  mask: Buffer;
  /** RGBA mentah ukuran master, atau null kalau tidak ada overlay */
  overlay: Buffer | null;
  /** reference.jpg (encoded): gambar asli lengkap dengan kepala model, bahan untuk provider gambar utuh */
  reference: Buffer | null;
  /** head-mask-scene.png (1 channel): mask lebih lebar untuk mode gambar utuh */
  sceneMask: Buffer | null;
  width: number;
  height: number;
}

async function readRgba(file: string, w: number, h: number, label: string): Promise<Buffer> {
  const { data, info } = await sharp(file)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  if (info.width !== w || info.height !== h) {
    throw new Error(`${label} berukuran ${info.width}x${info.height}, harus ${w}x${h}`);
  }
  return data;
}

/** Baca dan validasi folder template (template.json, base.png, head-mask.png, overlay.png). */
export async function loadTemplate(dir: string): Promise<LoadedTemplate> {
  const raw = JSON.parse(await readFile(path.join(dir, "template.json"), "utf8"));
  const parsed = templateSchema.safeParse(raw);
  if (!parsed.success) {
    throw new Error(`template.json tidak valid di ${dir}: ${parsed.error.message}`);
  }
  const config = parsed.data;
  const [width, height] = config.master_size;

  const base = await readRgba(path.join(dir, "base.png"), width, height, "base.png");

  const { data: mask, info } = await sharp(path.join(dir, "head-mask.png"))
    .removeAlpha()
    .greyscale()
    .raw()
    .toBuffer({ resolveWithObject: true });
  if (info.width !== width || info.height !== height) {
    throw new Error(
      `head-mask.png berukuran ${info.width}x${info.height}, harus ${width}x${height}`,
    );
  }

  let overlay: Buffer | null = null;
  try {
    overlay = await readRgba(path.join(dir, "overlay.png"), width, height, "overlay.png");
  } catch (err) {
    if (
      (err as NodeJS.ErrnoException).code !== "ENOENT" &&
      !/Input file is missing/.test(String(err))
    ) {
      throw err;
    }
  }

  let reference: Buffer | null = null;
  try {
    reference = await readFile(path.join(dir, "reference.jpg"));
  } catch {
    // opsional
  }

  let sceneMask: Buffer | null = null;
  try {
    const sm = await sharp(path.join(dir, "head-mask-scene.png"))
      .removeAlpha()
      .greyscale()
      .raw()
      .toBuffer({ resolveWithObject: true });
    if (sm.info.width !== width || sm.info.height !== height) {
      throw new Error(`head-mask-scene.png harus ${width}x${height}`);
    }
    sceneMask = sm.data;
  } catch (err) {
    if (/harus \d+x\d+/.test(String(err))) throw err;
  }

  return { config, base, mask, overlay, reference, sceneMask, width, height };
}
