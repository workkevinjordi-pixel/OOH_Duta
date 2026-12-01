import { leadsCsv } from "@/lib/admin/logic";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/supabase/server";

/** Hanya yang mencentang minat properti. */
export async function GET() {
  const a = await requireAdmin();
  if (a instanceof Response) return a;
  const { data, error } = await supabaseAdmin()
    .from("submissions")
    .select("name,phone_wa,property,location,created_at")
    .eq("interested", true)
    .order("created_at", { ascending: true });
  if (error) return new Response("db error", { status: 500 });
  return new Response(leadsCsv(data ?? []), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="leads-${new Date().toISOString().slice(0, 10)}.csv"`,
      "cache-control": "no-store",
    },
  });
}
