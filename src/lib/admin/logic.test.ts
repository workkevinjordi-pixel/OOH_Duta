import { describe, expect, it } from "vitest";
import { buildWaLink, computeFunnel, isAllowedAdmin, leadsCsv } from "./logic";

describe("isAllowedAdmin", () => {
  it("tidak peka huruf besar dan spasi", () => {
    expect(isAllowedAdmin("Mod@Example.com", " mod@example.com , lain@x.id")).toBe(true);
    expect(isAllowedAdmin("lain@x.id", "mod@example.com")).toBe(false);
  });
  it("menolak kalau allowlist atau email kosong", () => {
    expect(isAllowedAdmin("a@b.c", "")).toBe(false);
    expect(isAllowedAdmin("a@b.c", undefined)).toBe(false);
    expect(isAllowedAdmin(null, "a@b.c")).toBe(false);
  });
});

describe("buildWaLink", () => {
  it("mengisi pesan dan meng-encode", () => {
    const url = buildWaLink({
      phone: "628123",
      name: "Budi",
      jam: "14.30",
      statusUrl: "https://x.id/s/abc",
    });
    expect(url.startsWith("https://wa.me/628123?text=")).toBe(true);
    const text = decodeURIComponent(url.split("text=")[1]);
    expect(text).toContain("Halo Budi!");
    expect(text).toContain("sekitar jam 14.30");
    expect(text).toContain("https://x.id/s/abc");
    expect(text).not.toContain("—");
  });
  it("tanpa jam memakai 'sebentar lagi'", () => {
    const url = buildWaLink({ phone: "628123", name: "Budi", statusUrl: "u" });
    expect(decodeURIComponent(url)).toContain("sebentar lagi");
  });
});

describe("leadsCsv", () => {
  it("memuat kolom sesuai plan dan meng-escape", () => {
    const csv = leadsCsv([
      {
        name: 'Ani, "S"',
        phone_wa: "628111",
        property: "grand-rivera",
        location: null,
        created_at: "2026-12-01",
      },
    ]);
    expect(csv.split("\n")[0]).toBe("nama,nomor_wa,properti,lokasi,waktu_daftar");
    expect(csv.split("\n")[1]).toBe('"Ani, ""S""",628111,grand-rivera,,2026-12-01');
  });
});

describe("computeFunnel", () => {
  const f = computeFunnel({
    counts: {
      landing_view: 100,
      form_start: 50,
      form_submit: 40,
      upload_success: 30,
      generate_success: 27,
      moderation_approve: 20,
      aired: 10,
    },
    generateDurationsMs: [10000, 20000],
    submitToAirMs: [60000],
    rejectReasons: { quality_blur_dark: 3, other: 1 },
    totalSubmissions: 30,
    interested: 12,
  });
  it("menghitung konversi antar tahap", () => {
    expect(f.stages[0].conversion).toBeNull();
    expect(f.stages[1].conversion).toBeCloseTo(0.5);
    expect(f.stages[6].conversion).toBeCloseTo(0.5);
  });
  it("menghitung rata-rata, persen reject, dan persen minat", () => {
    expect(f.avgGenerateMs).toBe(15000);
    expect(f.avgSubmitToAirMs).toBe(60000);
    expect(f.rejectPct).toBeCloseTo(4 / 24);
    expect(f.rejectByReason[0]).toMatchObject({ reason: "quality_blur_dark", pct: 0.75 });
    expect(f.interestedPct).toBeCloseTo(0.4);
  });
  it("null kalau belum ada data", () => {
    const e = computeFunnel({
      counts: {},
      generateDurationsMs: [],
      submitToAirMs: [],
      rejectReasons: {},
      totalSubmissions: 0,
      interested: 0,
    });
    expect(e.avgGenerateMs).toBeNull();
    expect(e.rejectPct).toBeNull();
    expect(e.interestedPct).toBeNull();
  });
});
