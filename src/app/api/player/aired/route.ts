import { z } from "zod";
import { tokenMatches } from "@/lib/player/sequence";
import { supabaseAdmin } from "@/lib/supabase/admin";

const schema = z.object({ token: z.string(), id: z.uuid() });

/** Player melapor item sudah tayang: queued menjadi aired. */
export async function POST(req: Request) {
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "invalid" }, { status: 400 });
  if (!tokenMatches(parsed.data.token, process.env.PLAYER_TOKEN)) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }

  const db = supabaseAdmin();
  const now = new Date().toISOString();
  const { data } = await db
    .from("submissions")
    .update({ status: "aired", aired_at: now })
    .eq("id", parsed.data.id)
    .eq("status", "queued")
    .select("id");
  // Sudah aired atau di-skip moderator: tidak dianggap error
  if (data?.length) {
    await db.from("events").insert({ submission_id: parsed.data.id, name: "aired", props: {} });
  }
  return new Response(null, { status: 204 });
}
