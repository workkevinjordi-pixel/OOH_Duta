import { supabaseAdmin } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/supabase/server";

/** Opsi 2 (CMS hanya file): unduh file DOOH dengan nama berurutan untuk diupload manual ke Viplex Express. */
export async function GET(req: Request) {
  const a = await requireAdmin();
  if (a instanceof Response) return a;
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response("invalid", { status: 400 });

  const db = supabaseAdmin();
  const { data: row } = await db
    .from("submissions")
    .select("output_dooh_path,queue_position,status")
    .eq("id", id)
    .single();
  if (!row?.output_dooh_path || !["approved", "queued", "aired"].includes(row.status)) {
    return new Response("not found", { status: 404 });
  }
  const file = await db.storage.from("outputs").download(row.output_dooh_path);
  if (file.error || !file.data) return new Response("not found", { status: 404 });

  const name = `${String(row.queue_position ?? 0).padStart(3, "0")}-${id.slice(0, 8)}.jpg`;
  return new Response(await file.data.arrayBuffer(), {
    headers: {
      "content-type": "image/jpeg",
      "content-disposition": `attachment; filename="${name}"`,
      "cache-control": "private, no-store",
    },
  });
}
