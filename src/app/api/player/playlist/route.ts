import {
  type AdItem,
  type UgcItem,
  PLAYER_DEFAULTS,
  parseQrSlot,
  tokenMatches,
} from "@/lib/player/sequence";
import { extraOutputPath } from "@/lib/retention";
import { getSettings } from "@/lib/server/settings";
import { supabaseAdmin } from "@/lib/supabase/admin";

const SIGNED_URL_TTL = 600;

/**
 * Daftar putar untuk player DOOH. Diakses dengan PLAYER_TOKEN.
 * Item UGC yang diambil berpindah dari approved ke queued (sekali, idempoten).
 */
export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const token = params.get("token");
  const is21 = params.get("layout") === "21";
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

  // Foto yang sudah tayang tetap ikut slideshow selama jendela waktu ini, supaya OOH terus berputar
  const windowMin = settings.ugcWindowMinutes ?? PLAYER_DEFAULTS.ugcWindowMinutes;
  const { data: recent } = await db
    .from("submissions")
    .select("id,status,output_dooh_path")
    .eq("status", "aired")
    .gte("aired_at", new Date(Date.now() - windowMin * 60_000).toISOString())
    .not("output_dooh_path", "is", null)
    .order("aired_at", { ascending: false })
    .limit(slots);

  const ugc: UgcItem[] = [];
  let extras = 0;
  const toQueue: string[] = [];
  const seen = new Set<string>();
  for (const r of [...(rows ?? []), ...(recent ?? [])]) {
    if (seen.has(r.id)) continue;
    seen.add(r.id);
    const { data } = await db.storage
      .from("outputs")
      .createSignedUrl(r.output_dooh_path!, SIGNED_URL_TTL);
    if (!data?.signedUrl) continue;
    const fresh = r.status !== "aired";
    ugc.push({ id: r.id, url: data.signedUrl, fresh });
    if (is21) {
      // Versi Grand Kamaya (2:1) tayang tepat setelah versi utama. `fresh: false` supaya tidak dilaporkan dua kali.
      const extra = await db.storage
        .from("outputs")
        .createSignedUrl(extraOutputPath(r.id), SIGNED_URL_TTL);
      if (extra.data?.signedUrl) {
        extras++;
        ugc.push({
          id: `${r.id}-extra`,
          url: extra.data.signedUrl,
          fresh: false,
          qrSide: "right",
        });
      }
    }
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
      ads: pickAds(settings, is21),
      ugc,
      config: { ugcSlotsPerLoop: slots + Math.min(extras, slots), ugcSlotSeconds: slotSeconds },
    },
    { headers: { "cache-control": "no-store" } },
  );
}

/**
 * Iklan default kalau `ad_playlist` di admin masih kosong, diisi lewat env DEFAULT_AD_URL
 * (mis. /demo/attract.png untuk uji coba). Kosong = hanya UGC dan layar cadangan.
 */
function defaultAds(
  suffix = "",
): { url: string; seconds: number; qr?: ReturnType<typeof parseQrSlot> }[] {
  const url = process.env[`DEFAULT_AD_URL${suffix}`];
  if (!url) return [];
  const qr = parseQrSlot(process.env[`DEFAULT_AD_QR${suffix}`]);
  return [{ url, seconds: 15, ...(qr ? { qr } : {}) }];
}

/** Iklan 2:1 dari client (1920x960), dipakai selama iklan 2:1 di admin dan env belum diisi. */
const QR_AD_21: AdItem = {
  url: "/demo/ad-21-scan.jpg",
  seconds: 15,
  qr: { x: 1022, y: 340, size: 405, w: 1920, h: 960 },
};
/** Iklan QR tampil di setiap putaran: iklan lain selalu langsung disambung iklan QR, baru foto pengunjung. */
const BUILTIN_ADS_21: AdItem[] = [
  QR_AD_21,
  { url: "/demo/ad-21-promo.jpg", seconds: 10, chain: true },
  QR_AD_21,
  { url: "/demo/ad-21-kamaya.jpg", seconds: 10, chain: true },
];

/** Layar 2:1 memakai iklan 2:1 sendiri: admin, lalu env, lalu iklan bawaan. */
function pickAds(settings: Awaited<ReturnType<typeof getSettings>>, is21: boolean) {
  if (is21) {
    if (settings.adPlaylist21.length) return settings.adPlaylist21;
    const env21 = defaultAds("_21");
    return env21.length ? env21 : BUILTIN_ADS_21;
  }
  return settings.adPlaylist.length ? settings.adPlaylist : defaultAds();
}
