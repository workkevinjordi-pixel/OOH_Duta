import sharp from "sharp";
import type { LoadedTemplate } from "./load";

export type OutputKind = "dooh" | "story" | "wa";

export interface ExportOptions {
  /** Format file DOOH, JPEG kecuali CMS minta PNG */
  doohFormat?: "jpeg" | "png";
  jpegQuality?: number;
}

export interface ExportedImage {
  buffer: Buffer;
  width: number;
  height: number;
  contentType: "image/jpeg" | "image/png";
}

/** Render 3 ukuran output (dooh, story, wa) dari master RGBA mentah. */
export async function exportOutputs(
  t: LoadedTemplate,
  master: Buffer,
  opts: ExportOptions = {},
): Promise<Record<OutputKind, ExportedImage>> {
  const quality = opts.jpegQuality ?? 92;
  const { width, height, config } = t;

  const render = async (kind: OutputKind): Promise<ExportedImage> => {
    const [ow, oh] = config.outputs[kind];
    let pipeline = sharp(master, { raw: { width, height, channels: 4 } }).removeAlpha();
    if (kind !== "dooh") {
      const c = config.crops[kind];
      pipeline = pipeline.extract({ left: c.x, top: c.y, width: c.w, height: c.h });
    }
    pipeline = pipeline.resize(ow, oh, { fit: "cover" });

    const usePng = kind === "dooh" && opts.doohFormat === "png";
    const buffer = usePng
      ? await pipeline.png().toBuffer()
      : await pipeline.jpeg({ quality, mozjpeg: true }).toBuffer();
    return {
      buffer,
      width: ow,
      height: oh,
      contentType: usePng ? "image/png" : "image/jpeg",
    };
  };

  const [dooh, story, wa] = await Promise.all([render("dooh"), render("story"), render("wa")]);
  return { dooh, story, wa };
}
