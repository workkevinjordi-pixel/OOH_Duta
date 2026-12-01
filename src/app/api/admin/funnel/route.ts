import { computeFunnel } from "@/lib/admin/logic";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/supabase/server";

const EVENT_NAMES = [
  "landing_view",
  "form_start",
  "form_submit",
  "photo_validation_fail",
  "upload_success",
  "generate_success",
  "generate_fail",
  "moderation_approve",
  "moderation_reject",
  "aired",
  "wa_notified",
  "share_click",
  "download_click",
];

export async function GET() {
  const a = await requireAdmin();
  if (a instanceof Response) return a;
  const db = supabaseAdmin();

  const counts: Record<string, number> = {};
  await Promise.all(
    EVENT_NAMES.map(async (name) => {
      const { count } = await db
        .from("events")
        .select("id", { count: "exact", head: true })
        .eq("name", name);
      counts[name] = count ?? 0;
    }),
  );

  const [gen, aired, rejects, total, interested] = await Promise.all([
    db.from("events").select("props").eq("name", "generate_success").limit(5000),
    db.from("submissions").select("created_at,aired_at").not("aired_at", "is", null).limit(5000),
    db.from("moderation_log").select("reason_code").eq("action", "reject").limit(5000),
    db.from("submissions").select("id", { count: "exact", head: true }),
    db.from("submissions").select("id", { count: "exact", head: true }).eq("interested", true),
  ]);

  const rejectReasons: Record<string, number> = {};
  for (const r of rejects.data ?? []) {
    const k = r.reason_code ?? "other";
    rejectReasons[k] = (rejectReasons[k] ?? 0) + 1;
  }

  return Response.json(
    computeFunnel({
      counts,
      generateDurationsMs: (gen.data ?? []).flatMap((e) =>
        typeof e.props?.durationMs === "number" ? [e.props.durationMs] : [],
      ),
      submitToAirMs: (aired.data ?? []).map(
        (s) => new Date(s.aired_at).getTime() - new Date(s.created_at).getTime(),
      ),
      rejectReasons,
      totalSubmissions: total.count ?? 0,
      interested: interested.count ?? 0,
    }),
    { headers: { "cache-control": "no-store" } },
  );
}
