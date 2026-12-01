import { connection } from "next/server";
import { getSettings } from "@/lib/server/settings";

/** Konfigurasi publik untuk halaman user. */
export async function GET() {
  await connection();
  const s = await getSettings();
  return Response.json(
    { open: s.submissionsOpen, retentionDays: s.retentionDays },
    { headers: { "cache-control": "no-store" } },
  );
}
