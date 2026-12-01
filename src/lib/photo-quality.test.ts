import { describe, expect, it } from "vitest";
import { analyzeQuality } from "./photo-quality";
import { normalizeWaNumber } from "./phone";

function img(w: number, h: number, f: (x: number, y: number) => number) {
  const d = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const v = f(x, y);
      const i = (y * w + x) * 4;
      d[i] = d[i + 1] = d[i + 2] = v;
      d[i + 3] = 255;
    }
  return d;
}

describe("analyzeQuality", () => {
  it("menolak foto gelap", () => {
    expect(
      analyzeQuality(
        img(64, 64, () => 10),
        64,
        64,
      ).code,
    ).toBe("dark");
  });
  it("menolak foto buram (halus)", () => {
    expect(
      analyzeQuality(
        img(64, 64, (x) => 100 + x),
        64,
        64,
      ).code,
    ).toBe("blur");
  });
  it("menerima foto terang dan tajam", () => {
    const r = analyzeQuality(
      img(64, 64, (x, y) => ((x + y) % 2 ? 220 : 80)),
      64,
      64,
    );
    expect(r.ok).toBe(true);
  });
});

describe("normalizeWaNumber", () => {
  it.each([
    ["08123456789", "628123456789"],
    ["+62 812-3456-789", "628123456789"],
    ["628123456789", "628123456789"],
    ["(0812) 3456 789", "628123456789"],
  ])("menormalkan %s", (i, o) => expect(normalizeWaNumber(i)).toBe(o));

  it.each(["0712345678", "08123", "abc", "", "+6281234567890123", "6221555"])("menolak %s", (i) =>
    expect(normalizeWaNumber(i)).toBeNull(),
  );
});
