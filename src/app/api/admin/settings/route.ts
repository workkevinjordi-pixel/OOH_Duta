import { z } from "zod";
import { getSettings } from "@/lib/server/settings";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/supabase/server";

export async function GET() {
  const a = await requireAdmin();
  if (a instanceof Response) return a;
  return Response.json(await getSettings(), { headers: { "cache-control": "no-store" } });
}

const adList = z
  .array(
    z.object({
      url: z.string().min(1).max(1000),
      seconds: z.number().int().min(1).max(600),
      qr: z
        .object({
          x: z.number().positive(),
          y: z.number().positive(),
          size: z.number().positive(),
          w: z.number().positive(),
          h: z.number().positive(),
        })
        .optional(),
    }),
  )
  .max(50);

const schema = z.object({
  submissionsOpen: z.boolean(),
  autoApprove: z.boolean(),
  retentionDays: z.number().int().min(1).max(365),
  slotIntervalSec: z.number().int().min(1).max(3600).nullable(),
  ugcSlotsPerLoop: z.number().int().min(1).max(100).nullable(),
  loopSec: z.number().int().min(1).max(86400).nullable(),
  ugcWindowMinutes: z.number().int().min(1).max(1440).nullable(),
  ratePhonePerDay: z.number().int().min(1).max(1000).nullable(),
  rateIpPerHour: z.number().int().min(1).max(10000).nullable(),
  adPlaylist: adList,
  adPlaylist21: adList.optional(),
});

export async function PUT(req: Request) {
  const a = await requireAdmin();
  if (a instanceof Response) return a;
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success)
    return Response.json({ error: "Nilai pengaturan tidak valid." }, { status: 400 });
  const s = parsed.data;
  const db = supabaseAdmin();

  const entries: [string, unknown][] = [
    ["submissions_open", s.submissionsOpen],
    ["auto_approve", s.autoApprove],
    ["retention_days", s.retentionDays],
    ["slot_interval_sec", s.slotIntervalSec],
    ["ugc_slots_per_loop", s.ugcSlotsPerLoop],
    ["loop_sec", s.loopSec],
    ["ugc_window_minutes", s.ugcWindowMinutes],
    ["rate_phone_per_day", s.ratePhonePerDay],
    ["rate_ip_per_hour", s.rateIpPerHour],
    ["ad_playlist", s.adPlaylist],
    ["ad_playlist_21", s.adPlaylist21 ?? []],
  ];
  for (const [key, value] of entries) {
    // null berarti belum ditentukan: hapus barisnya supaya estimasi tayang tersembunyi
    if (value === null) await db.from("settings").delete().eq("key", key);
    else await db.from("settings").upsert({ key, value });
  }
  return Response.json({ ok: true });
}
