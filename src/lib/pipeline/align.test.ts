import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { alignToTarget, largestFace } from "./align";

describe("alignToTarget", () => {
  it("memindahkan pusat wajah ke pusat target dan menskalakan sesuai lebar wajah", async () => {
    // Gambar berukuran master 400x200: kotak merah (wajah) di (80,60) ukuran 20x20, sisanya putih
    const img = await sharp({
      create: { width: 400, height: 200, channels: 3, background: "#fff" },
    })
      .composite([
        {
          input: await sharp({ create: { width: 20, height: 20, channels: 3, background: "#f00" } })
            .png()
            .toBuffer(),
          left: 80,
          top: 60,
        },
      ])
      .png()
      .toBuffer();
    // Wajah di gambar = kotak merah; target: kotak 40x40 di (100,40) pada kanvas 400x200 (skala 2x)
    const raw = await alignToTarget(
      img,
      [400, 200],
      { x: 80, y: 60, width: 20, height: 20 },
      { x: 100, y: 40, width: 40, height: 40 },
    );
    const px = (x: number, y: number) => [
      raw[(y * 400 + x) * 4],
      raw[(y * 400 + x) * 4 + 1],
      raw[(y * 400 + x) * 4 + 2],
    ];
    expect(px(120, 60)).toEqual([255, 0, 0]); // pusat target
    expect(px(101, 41)).toEqual([255, 0, 0]); // sudut kotak
    expect(px(98, 41)).toEqual([255, 255, 255]); // di luar kotak, latar putih
  });

  it("area yang tidak tertutup gambar tetap transparan", async () => {
    const img = await sharp({
      create: { width: 200, height: 200, channels: 3, background: "#0f0" },
    })
      .png()
      .toBuffer();
    const raw = await alignToTarget(
      img,
      [200, 200],
      { x: 20, y: 20, width: 10, height: 10 },
      { x: 150, y: 150, width: 10, height: 10 },
    );
    expect(raw[3]).toBe(0); // pojok kiri atas kanvas tidak tertutup
  });
});

describe("largestFace", () => {
  it("memilih wajah terbesar, null kalau kosong", () => {
    expect(largestFace([])).toBeNull();
    expect(
      largestFace([
        { x: 0, y: 0, width: 10, height: 10 },
        { x: 5, y: 5, width: 30, height: 30 },
      ])?.width,
    ).toBe(30);
  });
});
