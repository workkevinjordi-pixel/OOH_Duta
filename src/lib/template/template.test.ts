import path from "node:path";
import { mkdtemp, cp, writeFile } from "node:fs/promises";
import os from "node:os";
import sharp from "sharp";
import { beforeAll, describe, expect, it } from "vitest";
import {
  compositeMaster,
  exportOutputs,
  loadTemplate,
  placeHeadLayer,
  templateSchema,
  type LoadedTemplate,
} from "./index";

const TEMPLATE_DIR = path.resolve("templates/dummy-male-01");

/** Dilasi Chebyshev (persegi) separable: true kalau ada mask>0 dalam radius r. */
function dilate(mask: Buffer, w: number, h: number, r: number): Uint8Array {
  const tmp = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let on = 0;
      for (let dx = -r; dx <= r && !on; dx++) {
        const xx = x + dx;
        if (xx >= 0 && xx < w && mask[y * w + xx] > 0) on = 1;
      }
      tmp[y * w + x] = on;
    }
  }
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let on = 0;
      for (let dy = -r; dy <= r && !on; dy++) {
        const yy = y + dy;
        if (yy >= 0 && yy < h && tmp[yy * w + x]) on = 1;
      }
      out[y * w + x] = on;
    }
  }
  return out;
}

function solidLayer(w: number, h: number, rgb: [number, number, number]): Buffer {
  const buf = Buffer.alloc(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    buf[i * 4] = rgb[0];
    buf[i * 4 + 1] = rgb[1];
    buf[i * 4 + 2] = rgb[2];
    buf[i * 4 + 3] = 255;
  }
  return buf;
}

async function dummyHead(): Promise<Buffer> {
  return sharp(
    Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="500">
      <ellipse cx="200" cy="250" rx="190" ry="240" fill="#ff00ff"/>
      <circle cx="140" cy="200" r="20" fill="#000"/><circle cx="260" cy="200" r="20" fill="#000"/>
    </svg>`),
  )
    .png()
    .toBuffer();
}

describe("templateSchema", () => {
  const valid = {
    id: "t",
    property: "grand-rivera",
    gender: "male",
    master_size: [1920, 1080],
    head_anchor: { cx: 1340, cy: 380, width: 300 },
    outputs: { dooh: [1920, 1080], story: [1080, 1920], wa: [1080, 1350] },
    crops: {
      story: { x: 1036, y: 0, w: 607, h: 1080 },
      wa: { x: 908, y: 0, w: 864, h: 1080 },
    },
  };

  it("menerima template valid dan mengisi default", () => {
    const r = templateSchema.parse(valid);
    expect(r.mask_feather_px).toBe(6);
    expect(r.head_anchor.rotation_deg).toBe(0);
  });

  it("menolak crop yang keluar dari master", () => {
    const bad = { ...valid, crops: { ...valid.crops, wa: { x: 1500, y: 0, w: 864, h: 1080 } } };
    expect(templateSchema.safeParse(bad).success).toBe(false);
  });

  it("menolak rasio crop yang tidak cocok dengan output", () => {
    const bad = { ...valid, crops: { ...valid.crops, story: { x: 860, y: 0, w: 960, h: 1080 } } };
    expect(templateSchema.safeParse(bad).success).toBe(false);
  });

  it("menolak gender di luar male/female", () => {
    expect(templateSchema.safeParse({ ...valid, gender: "x" }).success).toBe(false);
  });
});

describe("loadTemplate", () => {
  it("memuat template dummy", async () => {
    const t = await loadTemplate(TEMPLATE_DIR);
    expect(t.width).toBe(1920);
    expect(t.base.length).toBe(1920 * 1080 * 4);
    expect(t.mask.length).toBe(1920 * 1080);
    expect(t.overlay).not.toBeNull();
  });

  it("gagal kalau ukuran base tidak sama dengan master_size", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "tpl-"));
    await cp(TEMPLATE_DIR, dir, { recursive: true });
    await sharp({
      create: { width: 100, height: 100, channels: 3, background: "#fff" },
    })
      .png()
      .toFile(path.join(dir, "base.png"));
    await expect(loadTemplate(dir)).rejects.toThrow(/base\.png/);
  });

  it("gagal kalau template.json tidak valid", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "tpl-"));
    await writeFile(path.join(dir, "template.json"), "{}");
    await expect(loadTemplate(dir)).rejects.toThrow(/tidak valid/);
  });
});

describe("composite terkunci (D4)", () => {
  let t: LoadedTemplate;
  let reference: Buffer;
  let zone: Uint8Array;

  beforeAll(async () => {
    t = await loadTemplate(TEMPLATE_DIR);
    // Referensi = base + overlay tanpa kepala sama sekali
    reference = await sharp(t.base, { raw: { width: t.width, height: t.height, channels: 4 } })
      .composite([{ input: t.overlay!, raw: { width: t.width, height: t.height, channels: 4 } }])
      .raw()
      .toBuffer();
    zone = dilate(t.mask, t.width, t.height, t.config.mask_feather_px);
  });

  function countDiffOutside(out: Buffer): number {
    let diff = 0;
    for (let i = 0; i < t.width * t.height; i++) {
      if (zone[i]) continue;
      for (let c = 0; c < 4; c++) {
        if (out[i * 4 + c] !== reference[i * 4 + c]) {
          diff++;
          break;
        }
      }
    }
    return diff;
  }

  it("piksel di luar mask identik walau model menghasilkan gambar penuh", async () => {
    const layer = solidLayer(t.width, t.height, [255, 0, 255]);
    const out = await compositeMaster(t, layer);
    expect(countDiffOutside(out)).toBe(0);
  });

  it("piksel di luar mask identik dengan kepala dummy hasil placeHeadLayer", async () => {
    const layer = await placeHeadLayer(await dummyHead(), t.config);
    const out = await compositeMaster(t, layer);
    expect(countDiffOutside(out)).toBe(0);
  });

  it("kepala muncul di dalam mask", async () => {
    const layer = solidLayer(t.width, t.height, [255, 0, 255]);
    const out = await compositeMaster(t, layer);
    const { cx, cy } = t.config.head_anchor;
    const o = (cy * t.width + cx) * 4;
    expect([out[o], out[o + 1], out[o + 2]]).toEqual([255, 0, 255]);
  });

  it("layer transparan tidak mengubah apa pun", async () => {
    const layer = Buffer.alloc(t.width * t.height * 4);
    const out = await compositeMaster(t, layer);
    expect(out.equals(reference)).toBe(true);
  });

  it("feather 0 tidak membuat piksel di luar mask berubah sama sekali", async () => {
    const hard: LoadedTemplate = { ...t, config: { ...t.config, mask_feather_px: 0 } };
    const layer = solidLayer(t.width, t.height, [255, 0, 255]);
    const out = await compositeMaster(hard, layer);
    for (let i = 0; i < t.width * t.height; i++) {
      if (t.mask[i] > 0) continue;
      for (let c = 0; c < 4; c++) {
        if (out[i * 4 + c] !== reference[i * 4 + c]) {
          throw new Error(`piksel ${i} berubah di luar mask`);
        }
      }
    }
  });

  it("menolak layer dengan ukuran salah", async () => {
    await expect(compositeMaster(t, Buffer.alloc(10))).rejects.toThrow();
  });
});

describe("exportOutputs", () => {
  it("menghasilkan 3 ukuran sesuai template.json", async () => {
    const t = await loadTemplate(TEMPLATE_DIR);
    const layer = await placeHeadLayer(await dummyHead(), t.config);
    const master = await compositeMaster(t, layer);
    const out = await exportOutputs(t, master);

    for (const kind of ["dooh", "story", "wa"] as const) {
      const meta = await sharp(out[kind].buffer).metadata();
      expect([meta.width, meta.height]).toEqual(t.config.outputs[kind]);
      expect(meta.format).toBe("jpeg");
    }
  });

  it("bisa mengeluarkan dooh sebagai PNG", async () => {
    const t = await loadTemplate(TEMPLATE_DIR);
    const master = await compositeMaster(t, Buffer.alloc(t.width * t.height * 4));
    const out = await exportOutputs(t, master, { doohFormat: "png" });
    expect((await sharp(out.dooh.buffer).metadata()).format).toBe("png");
  });
});
