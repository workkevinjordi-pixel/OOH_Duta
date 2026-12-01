import sharp from "sharp";
import {
  compositeMaster,
  exportOutputs,
  type ExportedImage,
  type LoadedTemplate,
  type OutputKind,
} from "@/lib/template";
import { normalizePhoto } from "./normalize";
import { assertTransition, type SubmissionStatus } from "./status";
import type { FaceDetector, HeadSwapProvider } from "./types";

/** Akses data dan storage disuntik, supaya pipeline bisa dites tanpa Supabase. */
export interface JobDeps {
  provider: HeadSwapProvider;
  detector: FaceDetector;
  loadTemplate: (templateId: string) => Promise<LoadedTemplate>;
  getPhoto: (path: string) => Promise<Buffer>;
  saveOutput: (submissionId: string, kind: OutputKind, image: ExportedImage) => Promise<string>;
  updateSubmission: (id: string, patch: SubmissionPatch) => Promise<void>;
  logEvent: (name: string, props: Record<string, unknown>) => Promise<void>;
  now?: () => number;
}

export interface SubmissionPatch {
  status?: SubmissionStatus;
  reject_reason?: string | null;
  output_dooh_path?: string;
  output_story_path?: string;
  output_wa_path?: string;
}

export interface JobInput {
  id: string;
  status: SubmissionStatus;
  template_id: string;
  photo_path: string;
}

export interface JobResult {
  ok: boolean;
  durationMs: number;
  provider: string;
  error?: string;
}

/** Satu kali retry saat provider error (plan M2). */
const MAX_ATTEMPTS = 2;

export async function runSubmissionJob(job: JobInput, deps: JobDeps): Promise<JobResult> {
  const now = deps.now ?? Date.now;
  const started = now();
  const provider = deps.provider.name;
  const move = async (
    from: SubmissionStatus,
    to: SubmissionStatus,
    extra: SubmissionPatch = {},
  ) => {
    assertTransition(from, to);
    await deps.updateSubmission(job.id, { ...extra, status: to });
  };
  const fail = async (reason: string): Promise<JobResult> => {
    const durationMs = now() - started;
    await move("processing", "failed", { reject_reason: reason });
    await deps.logEvent("generate_fail", { submission_id: job.id, provider, durationMs, reason });
    return { ok: false, durationMs, provider, error: reason };
  };

  await move(job.status, "processing");

  try {
    const raw = await deps.getPhoto(job.photo_path);
    const photo = await normalizePhoto(raw);

    const faces = await deps.detector.detect(photo.buffer);
    if (faces.length !== 1) {
      return await fail(faces.length === 0 ? "no_face" : "multiple_faces");
    }

    const template = await deps.loadTemplate(job.template_id);
    const [w, h] = template.config.master_size;
    const baseEncoded = await sharp(template.base, { raw: { width: w, height: h, channels: 4 } })
      .png()
      .toBuffer();
    const maskEncoded = await sharp(template.mask, { raw: { width: w, height: h, channels: 1 } })
      .png()
      .toBuffer();

    let generated: Awaited<ReturnType<HeadSwapProvider["generate"]>> | null = null;
    let lastError: unknown;
    for (let attempt = 1; attempt <= MAX_ATTEMPTS && !generated; attempt++) {
      try {
        generated = await deps.provider.generate({
          userPhoto: photo.buffer,
          template: template.config,
          templateBase: baseEncoded,
          headMask: maskEncoded,
          face: faces[0],
        });
      } catch (err) {
        lastError = err;
      }
    }
    if (!generated) {
      return await fail(
        `provider_error: ${lastError instanceof Error ? lastError.message : "unknown"}`,
      );
    }

    const layer = await sharp(generated.image)
      .resize(w, h, { fit: "fill" })
      .ensureAlpha()
      .raw()
      .toBuffer();
    const master = await compositeMaster(template, layer);
    const outputs = await exportOutputs(template, master);

    const paths: SubmissionPatch = {};
    paths.output_dooh_path = await deps.saveOutput(job.id, "dooh", outputs.dooh);
    paths.output_story_path = await deps.saveOutput(job.id, "story", outputs.story);
    paths.output_wa_path = await deps.saveOutput(job.id, "wa", outputs.wa);

    const durationMs = now() - started;
    await move("processing", "generated", paths);
    await move("generated", "pending_review");
    await deps.logEvent("generate_success", {
      submission_id: job.id,
      provider,
      durationMs,
      meta: generated.meta,
    });
    return { ok: true, durationMs, provider };
  } catch (err) {
    return await fail(`error: ${err instanceof Error ? err.message : "unknown"}`);
  }
}
