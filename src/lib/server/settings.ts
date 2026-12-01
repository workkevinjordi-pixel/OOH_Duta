import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";

export interface AppSettings {
  submissionsOpen: boolean;
  retentionDays: number;
  /** Kosong sampai bisnis memutuskan (D12). Estimasi tayang disembunyikan kalau null. */
  slotIntervalSec: number | null;
  ugcSlotsPerLoop: number | null;
  loopSec: number | null;
  ratePhonePerDay: number | null;
  rateIpPerHour: number | null;
  /** Iklan reguler yang diputar player di antara UGC, diisi lewat settings key `ad_playlist` */
  adPlaylist: { url: string; seconds: number }[];
}

export async function getSettings(): Promise<AppSettings> {
  const { data } = await supabaseAdmin().from("settings").select("key,value");
  const m = new Map((data ?? []).map((r) => [r.key as string, r.value as unknown]));
  const num = (k: string) => (typeof m.get(k) === "number" ? (m.get(k) as number) : null);
  return {
    submissionsOpen: m.get("submissions_open") !== false,
    retentionDays: num("retention_days") ?? Number(process.env.RETENTION_DAYS ?? 7),
    slotIntervalSec: num("slot_interval_sec"),
    ugcSlotsPerLoop: num("ugc_slots_per_loop"),
    loopSec: num("loop_sec"),
    ratePhonePerDay: num("rate_phone_per_day"),
    rateIpPerHour: num("rate_ip_per_hour"),
    adPlaylist: parseAds(m.get("ad_playlist")),
  };
}

function parseAds(v: unknown): { url: string; seconds: number }[] {
  if (!Array.isArray(v)) return [];
  return v.flatMap((x) =>
    x && typeof x.url === "string" && typeof x.seconds === "number" && x.seconds > 0
      ? [{ url: x.url, seconds: x.seconds }]
      : [],
  );
}
