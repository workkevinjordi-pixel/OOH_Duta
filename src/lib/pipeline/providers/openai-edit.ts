import sharp from "sharp";
import type { HeadSwapProvider } from "../types";

/**
 * Pendekatan A (plan bagian 10): model image editing OpenAI dengan mask.
 * Foto template (base) dan foto user dikirim sebagai dua gambar, mask menandai area kepala.
 * Hasilnya TETAP di-composite ulang dengan mask template, jadi piksel di luar mask tidak pernah berubah (D4).
 *
 * Catatan dokumentasi API yang masih perlu dibuktikan dengan panggilan nyata:
 * - arti alpha mask: diasumsikan alpha 0 = area yang diedit (konvensi OpenAI)
 * - bentuk body: mengikuti halaman referensi (JSON dengan data URL). Kalau ditolak, coba multipart.
 */
const ENDPOINT = "https://api.openai.com/v1/images/edits";
const DEFAULT_MODEL = "gpt-image-2.6-sunburst";
const LONG_SIDE = 1536;

const round16 = (n: number) => Math.max(16, Math.round(n / 16) * 16);

const PROMPT = [
  "Image 1 is an advertisement. Image 2 is a photo of a real person.",
  "Replace ONLY the head of the man in image 1 (inside the masked area) with the head of the person in image 2.",
  "Keep the identity of the person in image 2 exactly: face, hairstyle, hair color, facial hair, glasses or hijab, and skin tone.",
  "Match the lighting direction, warm orange color grading and sharpness of image 1 so the head looks naturally photographed in that scene.",
  "The neck must connect naturally to the shirt collar. Do not change anything outside the masked area.",
].join(" ");

const SCENE_PROMPT = [
  "Image 1 is an advertisement showing a man holding house keys. Image 2 is a photo of a real person.",
  "Replace the head of the man in image 1 with the head of the person in image 2.",
  "Keep the identity of the person in image 2 exactly: face, hairstyle, hair color, facial hair, glasses or hijab, and skin tone.",
  "Match the lighting and warm color grading of image 1 so the head looks naturally photographed in that scene.",
  "Keep everything else in image 1 exactly as it is: the house, the text, the logo, the pose, the hand and keys, the clothes and the composition.",
].join(" ");

export interface OpenAiEditOptions {
  /** mask: edit hanya area kepala. scene: gambar utuh digambar ulang, lalu diselaraskan oleh pipeline. */
  mode?: "mask" | "scene";
  apiKey?: string;
  model?: string;
  fetchImpl?: typeof fetch;
}

const dataUrl = (buf: Buffer, mime: string) => `data:${mime};base64,${buf.toString("base64")}`;

export function createOpenAiEditProvider(opts: OpenAiEditOptions = {}): HeadSwapProvider {
  const mode = opts.mode ?? "mask";
  return {
    name: mode === "scene" ? "openai-scene" : "openai-edit",
    async generate({ userPhoto, template, templateBase, headMask, templateReference }) {
      const apiKey = opts.apiKey ?? process.env.HEADSWAP_API_KEY ?? process.env.OPENAI_API_KEY;
      if (!apiKey) throw new Error("HEADSWAP_API_KEY belum diisi");
      const model = opts.model ?? (process.env.HEADSWAP_MODEL || DEFAULT_MODEL);
      const doFetch = opts.fetchImpl ?? fetch;

      const [W, H] = template.master_size;
      // Model baru menerima ukuran bebas (kelipatan 16). chatgpt-image-latest dan gpt-image-1.x hanya
      // 1536x1024, 1024x1536, 1024x1024: gambar diberi bingkai lalu dipotong lagi setelah hasil kembali.
      const fixedSizes = /^(chatgpt-image|gpt-image-1)/.test(model);
      let w: number, h: number, iw: number, ih: number;
      if (fixedSizes) {
        const landscape = W >= H;
        [w, h] = landscape ? [1536, 1024] : [1024, 1536];
        iw = landscape ? w : Math.round((W * h) / H);
        ih = landscape ? Math.round((H * w) / W) : h;
      } else {
        const scale = LONG_SIDE / Math.max(W, H);
        w = iw = round16(W * scale);
        h = ih = round16(H * scale);
      }
      const offX = Math.floor((w - iw) / 2);
      const offY = Math.floor((h - ih) / 2);
      const pad = { top: offY, bottom: h - ih - offY, left: offX, right: w - iw - offX };

      const baseSource = mode === "scene" && templateReference ? templateReference : templateBase;
      const base = await sharp(baseSource)
        .resize(iw, ih, { fit: "fill" })
        .extend({ ...pad, extendWith: "copy" })
        .jpeg({ quality: 92 })
        .toBuffer();

      let mask: Buffer | null = null;
      if (mode === "mask") {
        // Mask: alpha 0 (transparan) = area yang boleh diedit. Sedikit diperlebar supaya rambut muat,
        // karena hasil akhir tetap dipotong oleh mask template. Bingkai selalu dijaga (alpha 255).
        const grow = Math.max(4, Math.round(14 * (iw / W)));
        const inner = await sharp(headMask)
          .resize(iw, ih, { fit: "fill" })
          .greyscale()
          .threshold(128)
          .dilate(grow)
          .negate()
          .toColourspace("b-w")
          .raw()
          .toBuffer();
        if (inner.length !== iw * ih) throw new Error("mask bukan 1 channel");
        const rgba = Buffer.alloc(w * h * 4);
        for (let i = 3; i < rgba.length; i += 4) rgba[i] = 255;
        for (let y = 0; y < ih; y++) {
          for (let x = 0; x < iw; x++)
            rgba[((y + offY) * w + x + offX) * 4 + 3] = inner[y * iw + x];
        }
        mask = await sharp(rgba, { raw: { width: w, height: h, channels: 4 } })
          .png()
          .toBuffer();
      }

      const res = await doFetch(ENDPOINT, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({
          model,
          prompt: mode === "scene" ? (template.scene_prompt ?? SCENE_PROMPT) : PROMPT,
          images: [
            { image_url: dataUrl(base, "image/jpeg") },
            { image_url: dataUrl(userPhoto, "image/jpeg") },
          ],
          ...(mask ? { mask: { image_url: dataUrl(mask, "image/png") } } : {}),
          size: `${w}x${h}`,
          quality: process.env.HEADSWAP_QUALITY || "medium",
          output_format: "png",
          n: 1,
        }),
      });

      if (!res.ok) {
        // Hanya status dan pesan API, tidak pernah isi gambar
        const body = (await res.json().catch(() => null)) as {
          error?: { message?: string };
        } | null;
        throw new Error(`openai ${res.status}: ${body?.error?.message ?? "gagal"}`.slice(0, 300));
      }
      const json = (await res.json()) as {
        data?: { b64_json?: string }[];
        usage?: Record<string, unknown>;
      };
      const b64 = json.data?.[0]?.b64_json;
      if (!b64) throw new Error("openai: respons tanpa gambar");

      const image = await sharp(Buffer.from(b64, "base64"))
        .resize(W, H, { fit: "fill" })
        .png()
        .toBuffer();
      return {
        image,
        meta: {
          approach: "A",
          mode,
          fullScene: mode === "scene",
          model,
          size: `${w}x${h}`,
          quality: process.env.HEADSWAP_QUALITY || "medium",
          usage: json.usage,
        },
      };
    },
  };
}
