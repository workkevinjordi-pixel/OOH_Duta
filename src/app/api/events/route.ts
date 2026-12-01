import { z } from "zod";
import { supabaseAdmin } from "@/lib/supabase/admin";

const ALLOWED = [
  "landing_view",
  "form_start",
  "form_submit",
  "photo_validation_fail",
  "share_click",
  "download_click",
] as const;

const schema = z.object({
  name: z.enum(ALLOWED),
  session_id: z.string().max(64),
  token: z.string().max(64).optional(),
  props: z.record(z.string(), z.unknown()).default({}),
});

/** Event dari browser. Event server (generate_*, moderation_*, aired) dicatat di sisi server. */
export async function POST(request: Request) {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "invalid" }, { status: 400 });
  const { name, session_id, token, props } = parsed.data;

  const db = supabaseAdmin();
  let submission_id: string | null = null;
  if (token) {
    const { data } = await db
      .from("submissions")
      .select("id")
      .eq("public_token", token)
      .maybeSingle();
    submission_id = data?.id ?? null;
  }
  await db.from("events").insert({ name, session_id, submission_id, props });
  return new Response(null, { status: 204 });
}
