import sharp from "sharp";
import type { HeadSwapProvider } from "../types";

/** Provider palsu untuk test dan development. Mengisi seluruh gambar dengan warna solid. */
export function createMockProvider(
  opts: { fail?: (attempt: number) => boolean } = {},
): HeadSwapProvider {
  let attempt = 0;
  return {
    name: "mock",
    async generate({ template }) {
      attempt += 1;
      if (opts.fail?.(attempt)) throw new Error("mock provider error");
      const [width, height] = template.master_size;
      const image = await sharp({
        create: { width, height, channels: 3, background: { r: 224, g: 160, b: 112 } },
      })
        .png()
        .toBuffer();
      return { image, meta: { attempt } };
    },
  };
}
