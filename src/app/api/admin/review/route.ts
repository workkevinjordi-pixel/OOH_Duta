import { after } from "next/server";
import { sweepStuck } from "@/lib/server/sweep";
import { extraOutputPath } from "@/lib/retention";
import { requireAdmin } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";

const TTL = 900;

export async function GET() {
  const a = await requireAdmin();
  if (a instanceof Response) return a;
  after(() => sweepStuck().catch(() => {}));
  const db = supabaseAdmin();
  const { data, error } = await db
    .from("submissions")
    .select("id,name,template_id,photo_path,output_dooh_path,created_at")
    .eq("status", "pending_review")
    .order("created_at", { ascending: true })
    .limit(20);
  if (error) return Response.json({ error: "db" }, { status: 500 });

  const sign = async (bucket: string, path: string | null) =>
    path
      ? ((await db.storage.from(bucket).createSignedUrl(path, TTL)).data?.signedUrl ?? null)
      : null;

  const items = await Promise.all(
    (data ?? []).map(async (r) => ({
      id: r.id,
      name: r.name,
      templateId: r.template_id,
      createdAt: r.created_at,
      photoUrl: await sign("uploads", r.photo_path),
      resultUrl: await sign("outputs", r.output_dooh_path),
      // null kalau versi Grand Kamaya tidak dibuat
      extraUrl: await sign("outputs", extraOutputPath(r.id)),
    })),
  );
  const { count } = await db
    .from("submissions")
    .select("id", { count: "exact", head: true })
    .eq("status", "pending_review");
  return Response.json(
    { items, total: count ?? items.length },
    { headers: { "cache-control": "no-store" } },
  );
}
