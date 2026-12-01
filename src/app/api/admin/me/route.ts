import { requireAdmin } from "@/lib/supabase/server";

export async function GET() {
  const a = await requireAdmin();
  if (a instanceof Response) return a;
  return Response.json({ email: a.email });
}
