import { createHash } from "node:crypto";

export interface RateLimits {
  phonePerDay: number;
  ipPerHour: number;
}

/** Default dari plan bagian 14. Bisa diubah lewat settings karena satu IP seluler bisa dipakai banyak orang di CFD. */
export const DEFAULT_LIMITS: RateLimits = { phonePerDay: 3, ipPerHour: 3 };

export type RateLimitVerdict = null | { reason: "phone" | "ip"; message: string };

export function checkRateLimit(
  counts: { phoneLastDay: number; ipLastHour: number },
  limits: RateLimits,
): RateLimitVerdict {
  if (counts.phoneLastDay >= limits.phonePerDay) {
    return {
      reason: "phone",
      message: "Nomor ini sudah mengirim beberapa foto hari ini. Coba lagi besok ya.",
    };
  }
  if (counts.ipLastHour >= limits.ipPerHour) {
    return {
      reason: "ip",
      message: "Terlalu banyak kiriman dari jaringan ini. Coba lagi sekitar satu jam lagi.",
    };
  }
  return null;
}

export function clientIp(headers: Headers): string {
  return (
    headers.get("x-real-ip") ?? headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown"
  );
}

export function hashIp(ip: string, salt: string | undefined): string {
  return createHash("sha256")
    .update(`${salt ?? "grand-rivera"}:${ip}`)
    .digest("hex");
}
