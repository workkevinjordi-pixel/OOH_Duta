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

import { parseQrSlot } from "./qr-slot";

describe("parseQrSlot", () => {
  it("membaca format x,y,ukuran,lebar,tinggi", () => {
    expect(parseQrSlot("1130,405,444,2000,1125")).toEqual({
      x: 1130,
      y: 405,
      size: 444,
      w: 2000,
      h: 1125,
    });
  });
  it("undefined untuk format salah atau nilai tidak valid", () => {
    expect(parseQrSlot("1,2,3")).toBeUndefined();
    expect(parseQrSlot("a,b,c,d,e")).toBeUndefined();
    expect(parseQrSlot("0,1,1,1,1")).toBeUndefined();
    expect(parseQrSlot(undefined)).toBeUndefined();
  });
  it("slot ikut terbawa ke urutan putar", () => {
    const qr = parseQrSlot("1,1,1,10,10")!;
    const seq = buildSequence([{ url: "a.jpg", seconds: 5, qr }], [], {
      ugcSlotsPerLoop: 1,
      ugcSlotSeconds: 5,
    });
    expect(seq[0]).toMatchObject({ kind: "ad", qr });
  });
});
