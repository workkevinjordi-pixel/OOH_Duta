import { PLAYER_DEFAULTS, parseQrSlot, tokenMatches } from "@/lib/player/sequence";
import { getSettings } from "@/lib/server/settings";
import { supabaseAdmin } from "@/lib/supabase/admin";

const SIGNED_URL_TTL = 600;

/**
 * Daftar putar untuk player DOOH. Diakses dengan PLAYER_TOKEN.
 * Item UGC yang diambil berpindah dari approved ke queued (sekali, idempoten).
 */
export async function GET(req: Request) {
  const token = new URL(req.url).searchParams.get("token");
  if (!tokenMatches(token, process.env.PLAYER_TOKEN)) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }

  const settings = await getSettings();
  const slots = settings.ugcSlotsPerLoop ?? PLAYER_DEFAULTS.ugcSlotsPerLoop;
  const slotSeconds = settings.slotIntervalSec ?? PLAYER_DEFAULTS.ugcSlotSeconds;

  const db = supabaseAdmin();
  const { data: rows, error } = await db
    .from("submissions")
    .select("id,status,output_dooh_path")
    .in("status", ["queued", "approved"])
    .not("output_dooh_path", "is", null)
    // queued (sudah diambil tapi belum tayang) lebih dulu, lalu urutan antrian, lalu waktu daftar
    .order("status", { ascending: false })
    .order("queue_position", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: true })
    .limit(slots);
  if (error) return Response.json({ error: "db" }, { status: 500 });

  const ugc: { id: string; url: string }[] = [];
  const toQueue: string[] = [];
  for (const r of rows ?? []) {
    const { data } = await db.storage
      .from("outputs")
      .createSignedUrl(r.output_dooh_path!, SIGNED_URL_TTL);
    if (!data?.signedUrl) continue;
    ugc.push({ id: r.id, url: data.signedUrl });
    if (r.status === "approved") toQueue.push(r.id);
  }
  if (toQueue.length) {
    await db
      .from("submissions")
      .update({ status: "queued" })
      .in("id", toQueue)
      .eq("status", "approved");
  }

  return Response.json(
    {
      ads: settings.adPlaylist.length ? settings.adPlaylist : defaultAds(),
      ugc,
      config: { ugcSlotsPerLoop: slots, ugcSlotSeconds: slotSeconds },
    },
    { headers: { "cache-control": "no-store" } },
  );
}

/**
 * Iklan default kalau `ad_playlist` di admin masih kosong, diisi lewat env DEFAULT_AD_URL
 * (mis. /demo/attract.png untuk uji coba). Kosong = hanya UGC dan layar cadangan.
 */
function defaultAds(): { url: string; seconds: number; qr?: ReturnType<typeof parseQrSlot> }[] {
  const url = process.env.DEFAULT_AD_URL;
  if (!url) return [];
  const qr = parseQrSlot(process.env.DEFAULT_AD_QR);
  return [{ url, seconds: 15, ...(qr ? { qr } : {}) }];
}
