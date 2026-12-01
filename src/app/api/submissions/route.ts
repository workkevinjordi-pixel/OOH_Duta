import { randomUUID } from "node:crypto";
import { after } from "next/server";
import { z } from "zod";
import { CONSENT_VERSION } from "@/lib/consent";
import { normalizeWaNumber } from "@/lib/phone";
import { processSubmission, templateIdFor } from "@/lib/server/process";
import { getSettings } from "@/lib/server/settings";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const maxDuration = 60;

const MAX_BYTES = 10 * 1024 * 1024;
const ALLOWED = ["image/jpeg", "image/png"];

const fieldsSchema = z.object({
  name: z.string().trim().min(2).max(80),
  phone: z.string(),
  gender: z.enum(["male", "female"]),
  interested: z.enum(["true", "false"]),
  consent_display: z.literal("true"),
  consent_age: z.literal("true"),
  property: z.string().max(40).default("grand-rivera"),
  location: z.string().max(40).optional(),
  utm: z.string().max(1000).optional(),
  session_id: z.string().max(64).optional(),
});

const bad = (error: string, status = 400) => Response.json({ error }, { status });

export async function POST(request: Request) {
  const form = await request.formData();
  const parsed = fieldsSchema.safeParse(Object.fromEntries(form.entries()));
  if (!parsed.success) return bad("Data belum lengkap atau belum disetujui.");
  const f = parsed.data;

  const phone = normalizeWaNumber(f.phone);
  if (!phone) return bad("Nomor WhatsApp tidak valid.");

  const photo = form.get("photo");
  if (!(photo instanceof File)) return bad("Foto belum dipilih.");
  if (!ALLOWED.includes(photo.type)) return bad("Format foto harus JPEG atau PNG.");
  if (photo.size > MAX_BYTES) return bad("Ukuran foto maksimal 10 MB.");

  const settings = await getSettings();
  if (!settings.submissionsOpen) return bad("Antrian lagi penuh, coba lagi minggu depan.", 409);

  let utm: Record<string, string> = {};
  try {
    utm = f.utm ? (JSON.parse(f.utm) as Record<string, string>) : {};
  } catch {}

  const db = supabaseAdmin();
  const id = randomUUID();
  const photoPath = `${id}/photo.${photo.type === "image/png" ? "png" : "jpg"}`;

  const up = await db.storage
    .from("uploads")
    .upload(photoPath, Buffer.from(await photo.arrayBuffer()), { contentType: photo.type });
  if (up.error) return bad("Upload foto gagal, coba lagi.", 500);

  const { data, error } = await db
    .from("submissions")
    .insert({
      id,
      property: f.property,
      location: f.location ?? null,
      template_id: templateIdFor(f.gender),
      name: f.name,
      phone_wa: phone,
      interested: f.interested === "true",
      consent_display: true,
      consent_age: true,
      consent_version: CONSENT_VERSION,
      photo_path: photoPath,
      utm,
    })
    .select("public_token")
    .single();
  if (error || !data) return bad("Gagal menyimpan data, coba lagi.", 500);

  await db
    .from("events")
    .insert([{ submission_id: id, session_id: f.session_id, name: "upload_success", props: {} }]);

  after(() => processSubmission(id));
  return Response.json({ token: data.public_token }, { status: 201 });
}
