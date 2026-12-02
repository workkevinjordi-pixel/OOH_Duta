import { describe, expect, it } from "vitest";
import { newPickState, pickNext } from "./pick";

const cfg = { ugcSlotsPerLoop: 2, ugcSlotSeconds: 8 };
const ad = { url: "a.jpg", seconds: 15 };
const u = (id: string, fresh = false) => ({ id, url: `${id}.jpg`, fresh });
const run = (s: ReturnType<typeof newPickState>, data: Parameters<typeof pickNext>[1], n: number) =>
  Array.from({ length: n }, () => {
    const i = pickNext(s, data, cfg);
    return i ? (i.kind === "ad" ? "ad" : (i as { id: string }).id) : null;
  });

describe("pickNext", () => {
  it("slide pertama iklan, slide kedua foto yang siap", () => {
    expect(run(newPickState(), { ads: [ad], ugc: [u("1")] }, 2)).toEqual(["ad", "1"]);
  });

  it("slideshow berulang: iklan, foto-foto (maks slot), iklan, foto-foto lagi", () => {
    const data = { ads: [ad], ugc: [u("1"), u("2"), u("3")] };
    expect(run(newPickState(), data, 7)).toEqual(["ad", "1", "2", "ad", "1", "2", "ad"]);
  });

  it("kurang foto dari slot: semua foto tayang lalu iklan", () => {
    expect(run(newPickState(), { ads: [ad], ugc: [u("1")] }, 5)).toEqual([
      "ad",
      "1",
      "ad",
      "1",
      "ad",
    ]);
  });

  it("iklan chain langsung disambung iklan berikutnya, jadi iklan QR ada di setiap putaran", () => {
    const qr = { url: "qr", seconds: 15 };
    const ads = [
      qr,
      { url: "promo", seconds: 10, chain: true },
      qr,
      { url: "kamaya", seconds: 10, chain: true },
    ];
    const s = newPickState();
    const urls = Array.from(
      { length: 9 },
      () => pickNext(s, { ads, ugc: [u("1"), u("2")] }, cfg)!.url,
    );
    expect(urls).toEqual(["qr", "1.jpg", "2.jpg", "promo", "qr", "1.jpg", "2.jpg", "kamaya", "qr"]);
  });

  it("iklan berputar bergiliran", () => {
    const ads = [
      { url: "a", seconds: 5 },
      { url: "b", seconds: 5 },
    ];
    const s = newPickState();
    const urls = [1, 2, 3].map(() => (pickNext(s, { ads, ugc: [] }, cfg) as { url: string }).url);
    expect(urls).toEqual(["a", "b", "a"]);
  });

  it("tanpa iklan, foto diputar bergantian tanpa batas slot", () => {
    expect(run(newPickState(), { ads: [], ugc: [u("1"), u("2"), u("3")] }, 5)).toEqual([
      "1",
      "2",
      "3",
      "1",
      "2",
    ]);
  });

  it("foto yang baru disetujui masuk di putaran berikutnya", () => {
    const s = newPickState();
    expect(run(s, { ads: [ad], ugc: [] }, 2)).toEqual(["ad", "ad"]);
    expect(run(s, { ads: [ad], ugc: [u("9", true)] }, 2)).toEqual(["9", "ad"]);
  });

  it("null kalau tidak ada apa pun (layar cadangan)", () => {
    expect(pickNext(newPickState(), { ads: [], ugc: [] }, cfg)).toBeNull();
  });

  it("membawa penanda fresh untuk pelaporan aired", () => {
    const s = newPickState();
    pickNext(s, { ads: [ad], ugc: [u("1", true)] }, cfg);
    expect(pickNext(s, { ads: [ad], ugc: [u("1", true)] }, cfg)).toMatchObject({
      kind: "ugc",
      fresh: true,
    });
  });
});
