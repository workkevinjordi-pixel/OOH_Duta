import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";

export interface AppSettings {
  submissionsOpen: boolean;
  retentionDays: number;
  /** Kosong sampai bisnis memutuskan (D12). Estimasi tayang disembunyikan kalau null. */
  slotIntervalSec: number | null;
}

export async function getSettings(): Promise<AppSettings> {
  const { data } = await supabaseAdmin().from("settings").select("key,value");
  const m = new Map((data ?? []).map((r) => [r.key as string, r.value as unknown]));
  const num = (k: string) => (typeof m.get(k) === "number" ? (m.get(k) as number) : null);
  return {
    submissionsOpen: m.get("submissions_open") !== false,
    retentionDays: num("retention_days") ?? Number(process.env.RETENTION_DAYS ?? 7),
    slotIntervalSec: num("slot_interval_sec"),
  };
}
