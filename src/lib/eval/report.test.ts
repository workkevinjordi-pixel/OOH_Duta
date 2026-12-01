import { describe, expect, it } from "vitest";
import { buildContactSheetHtml, buildResultsCsv, summarize, type EvalRow } from "./report";

const row = (over: Partial<EvalRow>): EvalRow => ({
  file: "a.jpg",
  provider: "p1",
  template: "t",
  ok: true,
  reason: "",
  duration_ms: 1000,
  est_cost_usd: 0.04,
  story_path: "img/a.jpg",
  dooh_path: "img/a-d.jpg",
  ...over,
});

describe("summarize", () => {
  const rows = [
    row({ file: "a.jpg", duration_ms: 1000 }),
    row({ file: "b.jpg", duration_ms: 3000 }),
    row({ file: "c.jpg", ok: false, reason: "no_face", duration_ms: 50 }),
  ];

  it("menghitung persen layak dari seluruh foto, gagal generate dihitung tidak layak", () => {
    const [s] = summarize(rows, { "a.jpg::p1": true, "b.jpg::p1": false });
    expect(s).toMatchObject({
      total: 3,
      generated: 2,
      failed: 1,
      layak: 1,
      tidak: 2,
      belumDinilai: 0,
    });
    expect(s.pctLayak).toBeCloseTo(33.33, 1);
    expect(s.avgDurationMs).toBe(2000);
    expect(s.costPer1000Usd).toBeCloseTo(40);
  });

  it("persen null selama masih ada yang belum dinilai", () => {
    const [s] = summarize(rows, { "a.jpg::p1": true });
    expect(s.belumDinilai).toBe(1);
    expect(s.pctLayak).toBeNull();
  });

  it("biaya null kalau provider tidak punya estimasi", () => {
    const [s] = summarize([row({ est_cost_usd: null })], {});
    expect(s.costPer1000Usd).toBeNull();
  });
});

describe("buildResultsCsv", () => {
  it("meng-escape koma dan tanda kutip, kolom skor kosong", () => {
    const csv = buildResultsCsv([row({ file: 'a,"b".jpg', ok: false, reason: "no_face" })]);
    const [head, line] = csv.trim().split("\n");
    expect(head).toBe(
      "file,provider,template,status,reason,duration_ms,est_cost_usd,layak,alasan_tidak_layak",
    );
    expect(line).toBe('"a,""b"".jpg",p1,t,fail,no_face,1000,0.04,,');
  });
});

describe("buildContactSheetHtml", () => {
  it("memuat data run dan tidak membocorkan </script>", () => {
    const html = buildContactSheetHtml({
      generatedAt: "2026-12-01T00:00:00Z",
      photos: [{ file: "</script>.jpg", thumb: "img/x.jpg" }],
      providers: ["p1"],
      rows: [row({ file: "</script>.jpg" })],
    });
    expect(html).toContain("Export CSV penilaian");
    expect(html.match(/<\/script>/g)?.length).toBe(1);
  });
});
