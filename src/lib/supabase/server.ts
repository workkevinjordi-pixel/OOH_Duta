import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { isAllowedAdmin } from "@/lib/admin/logic";

/** Client berbasis cookie untuk sesi moderator (anon key, tunduk RLS). */
async function sessionClient() {
  const store = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => store.getAll(),
        setAll: (list) => {
          try {
            list.forEach(({ name, value, options }) => store.set(name, value, options));
          } catch {
            // dipanggil dari konteks read-only, aman diabaikan
          }
        },
      },
    },
  );
}

/** Kembalikan email moderator, atau Response 401/403 untuk dikembalikan langsung oleh route. */
export async function requireAdmin(): Promise<{ email: string } | Response> {
  const supabase = await sessionClient();
  const { data } = await supabase.auth.getUser();
  const email = data.user?.email;
  if (!email) return Response.json({ error: "unauthorized" }, { status: 401 });
  if (!isAllowedAdmin(email, process.env.ADMIN_EMAIL_ALLOWLIST)) {
    return Response.json({ error: "forbidden" }, { status: 403 });
  }
  return { email };
}
