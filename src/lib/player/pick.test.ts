import { describe, expect, it } from "vitest";
import { newPickState, pickNext } from "./pick";

const cfg = { ugcSlotsPerLoop: 2, ugcSlotSeconds: 8 };
const ad = { url: "a.jpg", seconds: 15 };
const u = (id: string) => ({ id, url: `${id}.jpg` });

describe("pickNext", () => {
  it("foto baru langsung dipilih, bukan menunggu iklan", () => {
    const s = newPickState();
    expect(pickNext(s, { ads: [ad], ugc: [u("1")] }, cfg)).toMatchObject({
      kind: "ugc",
      id: "1",
      seconds: 8,
    });
  });

  it("setelah slot penuh, iklan disisipkan lalu foto berikutnya lanjut", () => {
    const s = newPickState();
    const data = { ads: [ad], ugc: [u("1"), u("2"), u("3")] };
    const kinds = [1, 2, 3, 4].map(() => pickNext(s, data, cfg)?.kind);
    expect(kinds).toEqual(["ugc", "ugc", "ad", "ugc"]);
  });

  it("foto yang sudah tayang tidak diulang walau API masih mengembalikannya", () => {
    const s = newPickState();
    const data = { ads: [ad], ugc: [u("1")] };
    expect(pickNext(s, data, cfg)?.kind).toBe("ugc");
    expect(pickNext(s, data, cfg)?.kind).toBe("ad");
  });

  it("iklan berputar bergiliran", () => {
    const s = newPickState();
    const ads = [
      { url: "a", seconds: 5 },
      { url: "b", seconds: 5 },
    ];
    const urls = [1, 2, 3].map(() => (pickNext(s, { ads, ugc: [] }, cfg) as { url: string }).url);
    expect(urls).toEqual(["a", "b", "a"]);
  });

  it("tanpa iklan, foto terus diputar tanpa batas slot", () => {
    const s = newPickState();
    const data = { ads: [], ugc: [u("1"), u("2"), u("3")] };
    expect([1, 2, 3].map(() => pickNext(s, data, cfg)?.kind)).toEqual(["ugc", "ugc", "ugc"]);
  });

  it("null kalau tidak ada apa pun (layar cadangan)", () => {
    expect(pickNext(newPickState(), { ads: [], ugc: [] }, cfg)).toBeNull();
  });
});
