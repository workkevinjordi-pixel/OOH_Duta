import { tokenMatches } from "@/lib/player/sequence";
import { runRetention, type RetentionRow } from "@/lib/retention";
import { getSettings } from "@/lib/server/settings";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const maxDuration = 60;

/** Cron harian (vercel.json). Vercel mengirim `Authorization: Bearer $CRON_SECRET`. */
export async function GET(req: Request) {
  const bearer = req.headers.get("authorization")?.replace(/^Bearer /, "");
  if (!tokenMatches(bearer, process.env.CRON_SECRET)) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }

  const db = supabaseAdmin();
  const { retentionDays } = await getSettings();
  const result = await runRetention({
    retentionDays,
    now: Date.now,
    listCandidates: async () => {
      const { data, error } = await db
        .from("submissions")
        .select(
          "id,status,interested,aired_at,updated_at,photo_path,output_dooh_path,output_story_path,output_wa_path",
        )
        .in("status", ["aired", "rejected", "failed"])
        .is("deleted_media_at", null)
        .limit(1000);
      if (error) throw new Error("db");
      return (data ?? []) as RetentionRow[];
    },
    removeFiles: async (bucket, paths) => {
      const { error } = await db.storage.from(bucket).remove(paths);
      if (error) throw new Error("storage");
    },
    markDeleted: async (id, at, { wipePersonal }) => {
      const { error } = await db
        .from("submissions")
        .update({
          status: "media_deleted",
          deleted_media_at: at,
          photo_path: null,
          output_dooh_path: null,
          output_story_path: null,
          output_wa_path: null,
          // Yang tidak centang minat: hanya agregat yang tersisa (plan bagian 14)
          ...(wipePersonal ? { name: null, phone_wa: null } : {}),
        })
        .eq("id", id);
      if (error) throw new Error("db");
    },
  });
  // Hanya jumlah dan id, tidak ada data pribadi di log
  console.log("retention", JSON.stringify(result));
  return Response.json(result);
}
