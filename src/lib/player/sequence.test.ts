import { describe, expect, it } from "vitest";
import { buildSequence, tokenMatches } from "./sequence";

const cfg = { ugcSlotsPerLoop: 2, ugcSlotSeconds: 8 };

describe("buildSequence", () => {
  it("iklan dulu, lalu UGC dibatasi jumlah slot per loop", () => {
    const seq = buildSequence(
      [{ url: "a.jpg", seconds: 10 }],
      [
        { id: "1", url: "u1" },
        { id: "2", url: "u2" },
        { id: "3", url: "u3" },
      ],
      cfg,
    );
    expect(seq.map((s) => s.kind)).toEqual(["ad", "ugc", "ugc"]);
    expect(seq[1]).toMatchObject({ id: "1", seconds: 8 });
  });

  it("kosong kalau tidak ada iklan dan UGC (player pakai fallback)", () => {
    expect(buildSequence([], [], cfg)).toEqual([]);
  });

  it("tetap memutar UGC walau tanpa iklan", () => {
    expect(buildSequence([], [{ id: "1", url: "u" }], cfg)).toHaveLength(1);
  });
});

describe("tokenMatches", () => {
  it("cocok hanya untuk token yang sama persis", () => {
    expect(tokenMatches("abc", "abc")).toBe(true);
    expect(tokenMatches("abd", "abc")).toBe(false);
    expect(tokenMatches("ab", "abc")).toBe(false);
  });
  it("menolak kalau token kosong atau env belum diisi", () => {
    expect(tokenMatches(null, "abc")).toBe(false);
    expect(tokenMatches("abc", undefined)).toBe(false);
    expect(tokenMatches("", "")).toBe(false);
  });
});
