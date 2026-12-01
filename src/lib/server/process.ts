import "server-only";
import path from "node:path";
import { createHumanDetector, getProvider, runSubmissionJob, type JobDeps } from "@/lib/pipeline";
import { loadTemplate } from "@/lib/template";
import { supabaseAdmin } from "@/lib/supabase/admin";

const detector = createHumanDetector();

/** TEMPLATE_MALE / TEMPLATE_FEMALE menimpa id per jenis kelamin, jadi template bisa dipasang satu per satu. */
export function templateIdFor(gender: "male" | "female"): string {
  const override = gender === "male" ? process.env.TEMPLATE_MALE : process.env.TEMPLATE_FEMALE;
  return override || `${process.env.TEMPLATE_PREFIX ?? "dummy"}-${gender}-01`;
}

function buildDeps(submissionId: string): JobDeps {
  const db = supabaseAdmin();
  return {
    provider: getProvider(process.env.HEADSWAP_PROVIDER || "segment-paste"),
    detector,
    loadTemplate: (id) => loadTemplate(path.resolve("templates", id)),
    getPhoto: async (p) => {
      const { data, error } = await db.storage.from("uploads").download(p);
      if (error || !data) throw new Error("foto tidak bisa diunduh");
      return Buffer.from(await data.arrayBuffer());
    },
    saveOutput: async (id, kind, image) => {
      const p = `${id}/${kind}.jpg`;
      const { error } = await db.storage
        .from("outputs")
        .upload(p, image.buffer, { contentType: image.contentType, upsert: true });
      if (error) throw new Error(`gagal simpan output ${kind}`);
      return p;
    },
    updateSubmission: async (id, patch) => {
      const { error } = await db.from("submissions").update(patch).eq("id", id);
      if (error) throw new Error("gagal update submission");
    },
    logEvent: async (name, props) => {
      await db.from("events").insert({ submission_id: submissionId, name, props });
    },
  };
}

/** Jalankan pipeline untuk satu submission. Tidak melempar, kegagalan dicatat sebagai status `failed`. */
export async function processSubmission(id: string): Promise<void> {
  const db = supabaseAdmin();
  const { data: row } = await db
    .from("submissions")
    .select("id,status,template_id,photo_path")
    .eq("id", id)
    .single();
  if (!row || !row.photo_path) return;
  try {
    await runSubmissionJob(row, buildDeps(id));
  } catch (err) {
    // Jangan log foto atau nomor WA (plan bagian 14).
    console.error("processSubmission error", id, err instanceof Error ? err.message : "unknown");
  }
}
