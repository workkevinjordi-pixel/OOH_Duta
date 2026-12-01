import type { ExportedImage, LoadedTemplate, OutputKind } from "@/lib/template";
import { generateFromPhoto } from "./generate";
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
  /** Kalau mengembalikan true, foto yang selesai diproses langsung disetujui tanpa review moderator */
  autoApprove?: () => Promise<boolean>;
  nextQueuePosition?: () => Promise<number>;
  logAutoApproval?: (id: string) => Promise<void>;
  now?: () => number;
}

export interface SubmissionPatch {
  status?: SubmissionStatus;
  reject_reason?: string | null;
  output_dooh_path?: string;
  output_story_path?: string;
  output_wa_path?: string;
  queue_position?: number;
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
    const template = await deps.loadTemplate(job.template_id);
    const result = await generateFromPhoto(raw, template, {
      provider: deps.provider,
      detector: deps.detector,
      now,
    });
    if (!result.ok) return await fail(result.reason);

    const paths: SubmissionPatch = {};
    paths.output_dooh_path = await deps.saveOutput(job.id, "dooh", result.outputs.dooh);
    paths.output_story_path = await deps.saveOutput(job.id, "story", result.outputs.story);
    paths.output_wa_path = await deps.saveOutput(job.id, "wa", result.outputs.wa);

    const durationMs = now() - started;
    await move("processing", "generated", paths);
    await move("generated", "pending_review");
    if (deps.autoApprove && deps.nextQueuePosition && (await deps.autoApprove())) {
      await move("pending_review", "approved", { queue_position: await deps.nextQueuePosition() });
      await deps.logAutoApproval?.(job.id);
    }
    await deps.logEvent("generate_success", {
      submission_id: job.id,
      provider,
      durationMs,
      meta: result.meta,
    });
    return { ok: true, durationMs, provider };
  } catch (err) {
    return await fail(`error: ${err instanceof Error ? err.message : "unknown"}`);
  }
}
