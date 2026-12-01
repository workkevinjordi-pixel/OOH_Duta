import { z } from "zod";
import { canTransition } from "@/lib/pipeline/status";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/supabase/server";

const ORDER = { ascending: true, nullsFirst: false } as const;

export async function GET() {
  const a = await requireAdmin();
  if (a instanceof Response) return a;
  const { data, error } = await supabaseAdmin()
    .from("submissions")
    .select(
      "id,name,phone_wa,public_token,status,queue_position,scheduled_air_at,wa_notified_at,created_at",
    )
    .in("status", ["approved", "queued"])
    .order("queue_position", ORDER)
    .order("created_at", { ascending: true });
  if (error) return Response.json({ error: "db" }, { status: 500 });
  return Response.json(
    {
      items: data,
      baseUrl: process.env.PUBLIC_BASE_URL ?? "",
      // Hanya untuk moderator yang sudah login: tautan layar display lengkap dengan token
      displayPath: `/display?token=${process.env.PLAYER_TOKEN ?? ""}`,
    },
    { headers: { "cache-control": "no-store" } },
  );
}

const schema = z.object({ id: z.uuid(), action: z.enum(["up", "down", "skip", "aired", "wa"]) });

export async function POST(req: Request) {
  const a = await requireAdmin();
  if (a instanceof Response) return a;
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "invalid" }, { status: 400 });
  const { id, action } = parsed.data;
  const db = supabaseAdmin();

  const { data: row } = await db.from("submissions").select("status").eq("id", id).single();
  if (!row) return Response.json({ error: "not found" }, { status: 404 });

  if (action === "wa") {
    await db.from("submissions").update({ wa_notified_at: new Date().toISOString() }).eq("id", id);
    await db.from("events").insert({ submission_id: id, name: "wa_notified", props: {} });
    return Response.json({ ok: true });
  }

  if (action === "up" || action === "down") {
    const { data: list } = await db
      .from("submissions")
      .select("id")
      .in("status", ["approved", "queued"])
      .order("queue_position", ORDER)
      .order("created_at", { ascending: true });
    const ids = (list ?? []).map((r) => r.id);
    const i = ids.indexOf(id);
    const j = action === "up" ? i - 1 : i + 1;
    if (i < 0 || j < 0 || j >= ids.length) return Response.json({ ok: true });
    [ids[i], ids[j]] = [ids[j], ids[i]];
    // Nomor ulang supaya tidak ada posisi kosong atau ganda
    await Promise.all(
      ids.map((x, n) =>
        db
          .from("submissions")
          .update({ queue_position: n + 1 })
          .eq("id", x),
      ),
    );
    return Response.json({ ok: true });
  }

  const to = action === "skip" ? "rejected" : "aired";
  if (!canTransition(row.status, to)) {
    return Response.json({ error: `Status sekarang ${row.status}.` }, { status: 409 });
  }
  const patch =
    action === "skip"
      ? { status: to, reject_reason: "skip_darurat" }
      : { status: to, aired_at: new Date().toISOString() };
  const { data: updated } = await db
    .from("submissions")
    .update(patch)
    .eq("id", id)
    .eq("status", row.status)
    .select("id");
  if (!updated?.length) return Response.json({ error: "Sudah berubah." }, { status: 409 });

  if (action === "skip") {
    await db.from("moderation_log").insert({
      submission_id: id,
      moderator_email: a.email,
      action: "skip",
      reason_code: "other",
      note: "skip darurat",
    });
  } else {
    await db.from("events").insert({ submission_id: id, name: "aired", props: { manual: true } });
  }
  return Response.json({ ok: true });
}
