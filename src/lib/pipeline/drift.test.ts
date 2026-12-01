import path from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { loadTemplate } from "@/lib/template";
import { sceneDrift } from "./drift";

describe("sceneDrift", () => {
  it("0 untuk gambar yang sama dengan referensi", async () => {
    const t = await loadTemplate(path.resolve("templates/grand-rivera-male-01"));
    expect(await sceneDrift(t.reference!, t)).toBeCloseTo(0, 5);
  });

  it("tidak menghitung perubahan di area kepala", async () => {
    const t = await loadTemplate(path.resolve("templates/grand-rivera-male-01"));
    const { cx, cy } = t.config.head_anchor;
    const changed = await sharp(t.reference!)
      .composite([
        {
          input: await sharp({
            create: { width: 120, height: 120, channels: 3, background: "#00f" },
          })
            .png()
            .toBuffer(),
          left: cx - 60,
          top: cy - 60,
        },
      ])
      .jpeg()
      .toBuffer();
    expect(await sceneDrift(changed, t)).toBeLessThan(1);
  });

  it("besar kalau latar berubah total", async () => {
    const t = await loadTemplate(path.resolve("templates/grand-rivera-male-01"));
    const flat = await sharp({
      create: { width: 1600, height: 900, channels: 3, background: "#000" },
    })
      .jpeg()
      .toBuffer();
    expect(await sceneDrift(flat, t)).toBeGreaterThan(40);
  });
});
