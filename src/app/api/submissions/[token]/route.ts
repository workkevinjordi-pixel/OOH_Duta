import { getSettings } from "@/lib/server/settings";
import { supabaseAdmin } from "@/lib/supabase/admin";

export async function GET(_req: Request, ctx: RouteContext<"/api/submissions/[token]">) {
  const { token } = await ctx.params;
  const db = supabaseAdmin();
  const { data: s } = await db
    .from("submissions")
    .select("id,name,status,created_at,scheduled_air_at,reject_reason")
    .eq("public_token", token)
    .maybeSingle();
  if (!s) return Response.json({ error: "Tidak ditemukan" }, { status: 404 });

  let estimateMinutes: number | null = null;
  if (["pending_review", "approved", "queued"].includes(s.status)) {
    const { slotIntervalSec } = await getSettings();
    if (slotIntervalSec) {
      const { count } = await db
        .from("submissions")
        .select("id", { count: "exact", head: true })
        .in("status", ["pending_review", "approved", "queued"])
        .lt("created_at", s.created_at);
      estimateMinutes = Math.ceil((((count ?? 0) + 1) * slotIntervalSec) / 60);
    }
  }

  return Response.json({
    name: s.name,
    status: s.status,
    // Alasan teknis tidak ditampilkan ke user, hanya kategori umum.
    rejected: s.status === "rejected",
    failed: s.status === "failed",
    estimateMinutes,
    scheduledAirAt: s.scheduled_air_at,
  });
}
