import path from "node:path";
import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import { loadTemplate } from "@/lib/template";
import { createOpenAiEditProvider } from "./openai-edit";

async function setup() {
  const t = await loadTemplate(path.resolve("templates/grand-rivera-male-01"));
  const [W, H] = t.config.master_size;
  const templateBase = await sharp(t.base, { raw: { width: W, height: H, channels: 4 } })
    .png()
    .toBuffer();
  const headMask = await sharp(t.mask, { raw: { width: W, height: H, channels: 1 } })
    .png()
    .toBuffer();
  const userPhoto = await sharp({
    create: { width: 400, height: 500, channels: 3, background: "#c68e6a" },
  })
    .jpeg()
    .toBuffer();
  return { t, templateBase, headMask, userPhoto, W, H };
}

const generated = async (w: number, h: number) =>
  (
    await sharp({ create: { width: w, height: h, channels: 3, background: "#ff00ff" } })
      .png()
      .toBuffer()
  ).toString("base64");

describe("createOpenAiEditProvider", () => {
  it("mengirim dua gambar, mask transparan di area kepala, ukuran kelipatan 16, dan mengembalikan ukuran master", async () => {
    const { t, templateBase, headMask, userPhoto, W, H } = await setup();
    let sent: {
      url: string;
      headers: Record<string, string>;
      body: Record<string, unknown>;
    } | null = null;
    const fetchImpl = vi.fn(async (url: string, init: RequestInit) => {
      sent = {
        url,
        headers: init.headers as Record<string, string>,
        body: JSON.parse(init.body as string),
      };
      return new Response(
        JSON.stringify({
          data: [{ b64_json: await generated(1536, 864) }],
          usage: { total_tokens: 1 },
        }),
        { status: 200 },
      );
    });
    const p = createOpenAiEditProvider({
      apiKey: "k",
      model: "m",
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    const r = await p.generate({
      userPhoto,
      template: t.config,
      templateBase,
      headMask,
      face: { x: 0, y: 0, width: 1, height: 1 },
    });

    expect(sent!.url).toContain("/v1/images/edits");
    expect(sent!.headers.authorization).toBe("Bearer k");
    const body = sent!.body as {
      images: unknown[];
      size: string;
      model: string;
      mask: { image_url: string };
    };
    expect(body.images).toHaveLength(2);
    expect(body.model).toBe("m");
    const [w, h] = body.size.split("x").map(Number);
    expect(w % 16).toBe(0);
    expect(h % 16).toBe(0);

    // Mask: alpha 0 di pusat kepala (boleh diedit), 255 di pojok (dijaga)
    const maskBuf = Buffer.from(body.mask.image_url.split(",")[1], "base64");
    const { data, info } = await sharp(maskBuf).raw().toBuffer({ resolveWithObject: true });
    expect([info.width, info.height]).toEqual([w, h]);
    const at = (x: number, y: number) => data[(y * w + x) * 4 + 3];
    const s = w / W;
    expect(at(Math.round(t.config.head_anchor.cx * s), Math.round(290 * s))).toBe(0);
    expect(at(5, 5)).toBe(255);

    const meta = await sharp(r.image).metadata();
    expect([meta.width, meta.height]).toEqual([W, H]);
    expect(r.meta.approach).toBe("A");
  });

  it("melempar error dengan status API tanpa isi gambar", async () => {
    const { t, templateBase, headMask, userPhoto } = await setup();
    const fetchImpl = vi.fn(
      async () => new Response(JSON.stringify({ error: { message: "bad key" } }), { status: 401 }),
    );
    const p = createOpenAiEditProvider({
      apiKey: "k",
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    await expect(
      p.generate({
        userPhoto,
        template: t.config,
        templateBase,
        headMask,
        face: { x: 0, y: 0, width: 1, height: 1 },
      }),
    ).rejects.toThrow("openai 401: bad key");
  });

  it("gagal jelas kalau API key belum diisi", async () => {
    const { t, templateBase, headMask, userPhoto } = await setup();
    const saved = { a: process.env.HEADSWAP_API_KEY, b: process.env.OPENAI_API_KEY };
    delete process.env.HEADSWAP_API_KEY;
    delete process.env.OPENAI_API_KEY;
    try {
      const p = createOpenAiEditProvider();
      await expect(
        p.generate({
          userPhoto,
          template: t.config,
          templateBase,
          headMask,
          face: { x: 0, y: 0, width: 1, height: 1 },
        }),
      ).rejects.toThrow("HEADSWAP_API_KEY");
    } finally {
      if (saved.a) process.env.HEADSWAP_API_KEY = saved.a;
      if (saved.b) process.env.OPENAI_API_KEY = saved.b;
    }
  });
});
