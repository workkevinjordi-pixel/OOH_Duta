import { timingSafeEqual } from "node:crypto";
import type { QrSlot } from "./qr-slot";

export { parseQrSlot, type QrSlot } from "./qr-slot";

export interface AdItem {
  url: string;
  seconds: number;
  qr?: QrSlot;
  /** true = iklan berikutnya tayang langsung sesudah ini, tanpa diselingi foto */
  chain?: boolean;
}

export interface UgcItem {
  id: string;
  url: string;
  /** true = baru disetujui dan belum pernah tayang (perlu dilaporkan `aired`), false = tayang ulang */
  fresh?: boolean;
  /** Sudut QR di slide foto, default kiri bawah */
  qrSide?: "left" | "right";
}

export type PlayItem =
  | { kind: "ad"; key: string; url: string; seconds: number; qr?: QrSlot }
  | {
      kind: "ugc";
      key: string;
      id: string;
      url: string;
      seconds: number;
      fresh: boolean;
      qrSide?: "left" | "right";
    };

/** Default dipakai hanya kalau setting belum diisi (D12: jam tayang, loop, slot belum final). */
export const PLAYER_DEFAULTS = {
  ugcSlotsPerLoop: 3,
  ugcSlotSeconds: 10,
  adSeconds: 10,
  /** Foto yang sudah tayang tetap diputar ulang selama sekian menit */
  ugcWindowMinutes: 60,
} as const;

export interface PlayerConfig {
  ugcSlotsPerLoop: number;
  ugcSlotSeconds: number;
}

/**
 * Satu putaran: semua iklan reguler lalu item UGC (maksimal ugcSlotsPerLoop).
 * Kalau tidak ada apa pun, hasilnya kosong dan player menampilkan fallback statis.
 */
export function buildSequence(ads: AdItem[], ugc: UgcItem[], cfg: PlayerConfig): PlayItem[] {
  const out: PlayItem[] = ads.map((a, i) => ({
    kind: "ad",
    key: `ad-${i}-${a.url}`,
    url: a.url,
    seconds: a.seconds,
    qr: a.qr,
  }));
  for (const u of ugc.slice(0, cfg.ugcSlotsPerLoop)) {
    out.push({
      kind: "ugc",
      key: `ugc-${u.id}`,
      id: u.id,
      url: u.url,
      seconds: cfg.ugcSlotSeconds,
      fresh: u.fresh ?? true,
    });
  }
  return out;
}

/** Perbandingan token tanpa bocor lewat waktu. */
export function tokenMatches(
  given: string | null | undefined,
  expected: string | undefined,
): boolean {
  if (!given || !expected) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
