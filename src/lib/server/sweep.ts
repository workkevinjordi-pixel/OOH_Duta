import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { processSubmission } from "./process";

const SUBMITTED_STALE_MS = 2 * 60_000;
const PROCESSING_STALE_MS = 10 * 60_000;

/**
 * Pengaman supaya tidak ada job hilang (plan M7):
 * - submitted yang tidak kunjung diproses (background task terputus) dijalankan ulang
 * - processing yang macet terlalu lama ditandai failed supaya tidak menggantung selamanya
 * Dipanggil secara oportunistik dari polling halaman review admin (cron Vercel Hobby hanya harian).
 */
export async function sweepStuck(): Promise<{ restarted: number; timedOut: number }> {
  const db = supabaseAdmin();
  const ago = (ms: number) => new Date(Date.now() - ms).toISOString();

  const { data: stuck } = await db
    .from("submissions")
    .select("id")
    .eq("status", "submitted")
    .lt("updated_at", ago(SUBMITTED_STALE_MS))
    .limit(5);
  for (const r of stuck ?? []) await processSubmission(r.id);

  const { data: timedOut } = await db
    .from("submissions")
    .update({ status: "failed", reject_reason: "timeout" })
    .eq("status", "processing")
    .lt("updated_at", ago(PROCESSING_STALE_MS))
    .select("id");

  return { restarted: stuck?.length ?? 0, timedOut: timedOut?.length ?? 0 };
}
