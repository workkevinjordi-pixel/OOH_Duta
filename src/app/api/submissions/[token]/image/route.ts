import sharp from "sharp";
import { supabaseAdmin } from "@/lib/supabase/admin";

const KINDS = {
  dooh: "output_dooh_path",
  story: "output_story_path",
  wa: "output_wa_path",
} as const;
const PREVIEW = ["generated", "pending_review"];
const FINAL = ["approved", "queued", "aired"];

/** Preview diberi watermark. Versi bersih hanya setelah moderasi menyetujui. */
export async function GET(req: Request, ctx: RouteContext<"/api/submissions/[token]/image">) {
  const { token } = await ctx.params;
  const kind = new URL(req.url).searchParams.get("kind") ?? "story";
  if (!(kind in KINDS)) return new Response("kind tidak valid", { status: 400 });
  const col = KINDS[kind as keyof typeof KINDS];

  const db = supabaseAdmin();
  const { data: s } = await db
    .from("submissions")
    .select(`status,${col}`)
    .eq("public_token", token)
    .maybeSingle();
  const row = s as unknown as Record<string, string | null> | null;
  const path = row?.[col];
  if (!row || !path) return new Response("Tidak ditemukan", { status: 404 });
  if (row.status === "media_deleted") return new Response("Sudah dihapus", { status: 410 });
  const watermark = PREVIEW.includes(row.status!);
  if (!watermark && !FINAL.includes(row.status!))
    return new Response("Tidak tersedia", { status: 404 });

  const { data, error } = await db.storage.from("outputs").download(path);
  if (error || !data) return new Response("Tidak ditemukan", { status: 404 });
  let img = Buffer.from(await data.arrayBuffer());

  if (watermark) {
    const meta = await sharp(img).metadata();
    const w = meta.width ?? 1080;
    const h = meta.height ?? 1920;
    const size = Math.round(w / 6);
    const svg = Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><text x="50%" y="50%" text-anchor="middle" font-family="sans-serif" font-size="${size}" font-weight="700" fill="white" fill-opacity="0.55" stroke="black" stroke-opacity="0.35" stroke-width="3" transform="rotate(-25 ${w / 2} ${h / 2})">Preview</text></svg>`,
    );
    img = await sharp(img)
      .composite([{ input: svg }])
      .jpeg({ quality: 85 })
      .toBuffer();
  }

  return new Response(new Uint8Array(img), {
    headers: {
      "content-type": "image/jpeg",
      "cache-control": "private, no-store",
      ...(watermark
        ? {}
        : { "content-disposition": `inline; filename="grand-rivera-${kind}.jpg"` }),
    },
  });
}
