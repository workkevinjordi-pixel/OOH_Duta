import "server-only";
import type { AdItem } from "@/lib/player/sequence";
import { supabaseAdmin } from "@/lib/supabase/admin";

export interface AppSettings {
  /** Lewati review moderator: foto yang selesai diproses langsung disetujui dan tayang. Untuk uji coba. */
  autoApprove: boolean;
  submissionsOpen: boolean;
  retentionDays: number;
  /** Kosong sampai bisnis memutuskan (D12). Estimasi tayang disembunyikan kalau null. */
  slotIntervalSec: number | null;
  ugcSlotsPerLoop: number | null;
  loopSec: number | null;
  /** Berapa menit foto yang sudah tayang tetap diputar ulang di slideshow */
  ugcWindowMinutes: number | null;
  ratePhonePerDay: number | null;
  rateIpPerHour: number | null;
  /** Iklan reguler yang diputar player di antara UGC, diisi lewat settings key `ad_playlist` */
  adPlaylist: AdItem[];
  /** Iklan untuk layar 2:1 (/display-21), key `ad_playlist_21`. Kosong = pakai iklan 16:9. */
  adPlaylist21: AdItem[];
}

export async function getSettings(): Promise<AppSettings> {
  const { data } = await supabaseAdmin().from("settings").select("key,value");
  const m = new Map((data ?? []).map((r) => [r.key as string, r.value as unknown]));
  const num = (k: string) => (typeof m.get(k) === "number" ? (m.get(k) as number) : null);
  const auto = m.get("auto_approve");
  return {
    // Nilai di admin menang, kalau belum pernah diatur ikut env AUTO_APPROVE
    autoApprove: typeof auto === "boolean" ? auto : process.env.AUTO_APPROVE === "true",
    submissionsOpen: m.get("submissions_open") !== false,
    retentionDays: num("retention_days") ?? Number(process.env.RETENTION_DAYS ?? 7),
    slotIntervalSec: num("slot_interval_sec"),
    ugcSlotsPerLoop: num("ugc_slots_per_loop"),
    loopSec: num("loop_sec"),
    ugcWindowMinutes: num("ugc_window_minutes"),
    ratePhonePerDay: num("rate_phone_per_day"),
    rateIpPerHour: num("rate_ip_per_hour"),
    adPlaylist: parseAds(m.get("ad_playlist")),
    adPlaylist21: parseAds(m.get("ad_playlist_21")),
  };
}

function parseAds(v: unknown): AdItem[] {
  if (!Array.isArray(v)) return [];
  return v.flatMap((x) => {
    if (!x || typeof x.url !== "string" || typeof x.seconds !== "number" || x.seconds <= 0)
      return [];
    const q = x.qr;
    const qr =
      q && [q.x, q.y, q.size, q.w, q.h].every((n: unknown) => typeof n === "number" && n > 0)
        ? { x: q.x, y: q.y, size: q.size, w: q.w, h: q.h }
        : undefined;
    return [{ url: x.url, seconds: x.seconds, ...(qr ? { qr } : {}) }];
  });
}
