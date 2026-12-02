import "server-only";
import path from "node:path";
import { createHumanDetector, getProvider, runSubmissionJob, type JobDeps } from "@/lib/pipeline";
import { loadTemplate } from "@/lib/template";
import { allowsKamaya } from "@/lib/consent";
import { extraOutputPath } from "@/lib/retention";
import { getSettings } from "@/lib/server/settings";
import { supabaseAdmin } from "@/lib/supabase/admin";

const detector = createHumanDetector();

/** TEMPLATE_MALE / TEMPLATE_FEMALE menimpa id per jenis kelamin, jadi template bisa dipasang satu per satu. */
export function templateIdFor(gender: "male" | "female"): string {
  const override = gender === "male" ? process.env.TEMPLATE_MALE : process.env.TEMPLATE_FEMALE;
  return override || `${process.env.TEMPLATE_PREFIX ?? "dummy"}-${gender}-01`;
}

/**
 * Template kedua (Grand Kamaya) untuk foto yang sama. Hanya untuk template model pria dan consent yang
 * menyebut Grand Kamaya. EXTRA_TEMPLATE_MALE=off mematikannya (biaya AI per foto kembali satu kali).
 */
function extraTemplateFor(templateId: string, consentVersion: string): string | null {
  const id = process.env.EXTRA_TEMPLATE_MALE || "grand-kamaya-male-01";
  if (id === "off" || templateId !== templateIdFor("male") || !allowsKamaya(consentVersion))
    return null;
  return id;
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
    saveExtra: async (id, image) => {
      const { error } = await db.storage.from("outputs").upload(extraOutputPath(id), image.buffer, {
        contentType: image.contentType,
        upsert: true,
      });
      if (error) throw new Error("gagal simpan output tambahan");
    },
    updateSubmission: async (id, patch) => {
      const { error } = await db.from("submissions").update(patch).eq("id", id);
      if (error) throw new Error("gagal update submission");
    },
    logEvent: async (name, props) => {
      await db.from("events").insert({ submission_id: submissionId, name, props });
    },
    autoApprove: async () => (await getSettings()).autoApprove,
    nextQueuePosition: async () => {
      const { data } = await db
        .from("submissions")
        .select("queue_position")
        .in("status", ["approved", "queued"])
        .not("queue_position", "is", null)
        .order("queue_position", { ascending: false })
        .limit(1);
      return (data?.[0]?.queue_position ?? 0) + 1;
    },
    logAutoApproval: async (id) => {
      // Tercatat sebagai persetujuan sistem, bukan moderator, supaya jejaknya jelas saat review dinyalakan lagi
      await db.from("moderation_log").insert({
        submission_id: id,
        moderator_email: "system:auto-approve",
        action: "approve",
        reason_code: null,
        note: "auto approve (review dimatikan)",
      });
      await db
        .from("events")
        .insert({ submission_id: id, name: "moderation_approve", props: { auto: true } });
    },
  };
}

/** Jalankan pipeline untuk satu submission. Tidak melempar, kegagalan dicatat sebagai status `failed`. */
export async function processSubmission(id: string): Promise<void> {
  const db = supabaseAdmin();
  const { data: row } = await db
    .from("submissions")
    .select("id,status,template_id,photo_path,consent_version")
    .eq("id", id)
    .single();
  if (!row || !row.photo_path) return;
  try {
    const extra_template_id = extraTemplateFor(row.template_id, row.consent_version);
    await runSubmissionJob({ ...row, extra_template_id }, buildDeps(id));
  } catch (err) {
    // Jangan log foto atau nomor WA (plan bagian 14).
    console.error("processSubmission error", id, err instanceof Error ? err.message : "unknown");
  }
}
