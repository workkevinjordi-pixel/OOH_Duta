import { z } from "zod";
import { REASON_CODES } from "@/lib/admin/logic";
import { canTransition } from "@/lib/pipeline/status";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/supabase/server";

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("approve"), id: z.uuid() }),
  z.object({
    action: z.literal("reject"),
    id: z.uuid(),
    reason_code: z.enum(REASON_CODES),
    note: z.string().max(300).optional(),
  }),
]);

export async function POST(req: Request) {
  const a = await requireAdmin();
  if (a instanceof Response) return a;
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success)
    return Response.json({ error: "Alasan wajib dipilih untuk reject." }, { status: 400 });
  const body = parsed.data;

  const db = supabaseAdmin();
  const { data: row } = await db.from("submissions").select("status").eq("id", body.id).single();
  if (!row) return Response.json({ error: "not found" }, { status: 404 });
  const to = body.action === "approve" ? "approved" : "rejected";
  if (!canTransition(row.status, to)) {
    return Response.json(
      { error: `Status sekarang ${row.status}, tidak bisa ${body.action}.` },
      { status: 409 },
    );
  }

  const patch: Record<string, unknown> = { status: to };
  if (body.action === "approve") {
    const { data: last } = await db
      .from("submissions")
      .select("queue_position")
      .in("status", ["approved", "queued"])
      .not("queue_position", "is", null)
      .order("queue_position", { ascending: false })
      .limit(1);
    patch.queue_position = (last?.[0]?.queue_position ?? 0) + 1;
  } else {
    patch.reject_reason = body.reason_code;
  }

  // .eq("status") mencegah dua moderator memproses item yang sama
  const { data: updated } = await db
    .from("submissions")
    .update(patch)
    .eq("id", body.id)
    .eq("status", row.status)
    .select("id");
  if (!updated?.length)
    return Response.json({ error: "Sudah diproses moderator lain." }, { status: 409 });

  const reason = body.action === "reject" ? body.reason_code : null;
  await db.from("moderation_log").insert({
    submission_id: body.id,
    moderator_email: a.email,
    action: body.action,
    reason_code: reason,
    note: body.action === "reject" ? (body.note ?? null) : null,
  });
  await db.from("events").insert({
    submission_id: body.id,
    name: body.action === "approve" ? "moderation_approve" : "moderation_reject",
    props: reason ? { reason_code: reason } : {},
  });
  return Response.json({ ok: true });
}
