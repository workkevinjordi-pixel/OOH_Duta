import { describe, expect, it } from "vitest";
import { landingParams, mediumFrom } from "./short-links";

describe("landingParams", () => {
  it("mengisi properti, lokasi, dan utm untuk kode yang dikenal", () => {
    const p = landingParams("cfd", "qr")!;
    expect(p.get("p")).toBe("grand-rivera");
    expect(p.get("loc")).toBe("cfd-01");
    expect(p.get("utm_medium")).toBe("qr");
    expect(p.get("utm_campaign")).toBe("uji-coba-cfd-1");
  });
  it("tidak peka huruf besar", () => {
    expect(landingParams("CFD", "short")).not.toBeNull();
  });
  it("null untuk kode tidak dikenal", () => {
    expect(landingParams("tidak-ada", "qr")).toBeNull();
  });
});

describe("mediumFrom", () => {
  it("qr hanya kalau m=qr, selain itu short", () => {
    expect(mediumFrom("qr")).toBe("qr");
    expect(mediumFrom(null)).toBe("short");
    expect(mediumFrom("apa-saja")).toBe("short");
  });
});
