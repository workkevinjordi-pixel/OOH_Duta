import { describe, expect, it } from "vitest";
import { checkRateLimit, clientIp, DEFAULT_LIMITS, hashIp } from "./rate-limit";
import { sniffImage } from "./sniff";

describe("checkRateLimit", () => {
  it("lolos di bawah batas", () => {
    expect(checkRateLimit({ phoneLastDay: 2, ipLastHour: 2 }, DEFAULT_LIMITS)).toBeNull();
  });
  it("menolak nomor yang sudah 3 kali hari ini", () => {
    expect(checkRateLimit({ phoneLastDay: 3, ipLastHour: 0 }, DEFAULT_LIMITS)?.reason).toBe(
      "phone",
    );
  });
  it("menolak IP yang sudah 3 kali dalam sejam", () => {
    expect(checkRateLimit({ phoneLastDay: 0, ipLastHour: 3 }, DEFAULT_LIMITS)?.reason).toBe("ip");
  });
  it("batas bisa dinaikkan lewat konfigurasi", () => {
    expect(
      checkRateLimit({ phoneLastDay: 3, ipLastHour: 15 }, { phonePerDay: 5, ipPerHour: 20 }),
    ).toBeNull();
  });
});

describe("ip", () => {
  it("memakai x-real-ip lalu entri pertama x-forwarded-for", () => {
    expect(clientIp(new Headers({ "x-real-ip": "1.1.1.1", "x-forwarded-for": "2.2.2.2" }))).toBe(
      "1.1.1.1",
    );
    expect(clientIp(new Headers({ "x-forwarded-for": "2.2.2.2, 3.3.3.3" }))).toBe("2.2.2.2");
    expect(clientIp(new Headers())).toBe("unknown");
  });
  it("hash stabil, berbeda per salt, dan tidak memuat IP asli", () => {
    expect(hashIp("1.1.1.1", "s")).toBe(hashIp("1.1.1.1", "s"));
    expect(hashIp("1.1.1.1", "s")).not.toBe(hashIp("1.1.1.1", "t"));
    expect(hashIp("1.1.1.1", "s")).not.toContain("1.1.1.1");
  });
});

describe("sniffImage", () => {
  it("mengenali JPEG, PNG, dan HEIC dari isinya", () => {
    expect(sniffImage(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0]))).toBe("jpeg");
    expect(sniffImage(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe(
      "png",
    );
    const heic = new Uint8Array(12);
    heic.set([...Buffer.from("ftyp")], 4);
    heic.set([...Buffer.from("heic")], 8);
    expect(sniffImage(heic)).toBe("heic");
  });
  it("menolak file yang hanya mengaku gambar", () => {
    expect(sniffImage(Buffer.from("<html>bukan gambar</html>"))).toBe("unknown");
    expect(sniffImage(new Uint8Array(0))).toBe("unknown");
  });
});
