import sharp from "sharp";
import {
  compositeMaster,
  exportOutputs,
  type ExportedImage,
  type LoadedTemplate,
  type OutputKind,
} from "@/lib/template";
import { normalizePhoto } from "./normalize";
import type { FaceBox, FaceDetector, HeadSwapProvider } from "./types";

/** Satu kali retry saat provider error (plan M2). */
export const MAX_ATTEMPTS = 2;

export type GenerateResult =
  | {
      ok: true;
      outputs: Record<OutputKind, ExportedImage>;
      meta: Record<string, unknown>;
      face: FaceBox;
      durationMs: number;
    }
  | { ok: false; reason: string; durationMs: number };

/**
 * Inti pipeline tanpa database: normalisasi, deteksi wajah, provider (retry 1x),
 * composite terkunci, export. Dipakai worker dan harness evaluasi.
 */
export async function generateFromPhoto(
  rawPhoto: Buffer,
  template: LoadedTemplate,
  deps: { provider: HeadSwapProvider; detector: FaceDetector; now?: () => number },
): Promise<GenerateResult> {
  const now = deps.now ?? Date.now;
  const started = now();
  const fail = (reason: string): GenerateResult => ({
    ok: false,
    reason,
    durationMs: now() - started,
  });

  const photo = await normalizePhoto(rawPhoto);
  const faces = await deps.detector.detect(photo.buffer);
  if (faces.length !== 1) return fail(faces.length === 0 ? "no_face" : "multiple_faces");

  const [w, h] = template.config.master_size;
  const templateBase = await sharp(template.base, { raw: { width: w, height: h, channels: 4 } })
    .png()
    .toBuffer();
  const headMask = await sharp(template.mask, { raw: { width: w, height: h, channels: 1 } })
    .png()
    .toBuffer();

  let generated: Awaited<ReturnType<HeadSwapProvider["generate"]>> | null = null;
  let lastError: unknown;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS && !generated; attempt++) {
    try {
      generated = await deps.provider.generate({
        userPhoto: photo.buffer,
        template: template.config,
        templateBase,
        headMask,
        face: faces[0],
      });
    } catch (err) {
      lastError = err;
    }
  }
  if (!generated) {
    return fail(`provider_error: ${lastError instanceof Error ? lastError.message : "unknown"}`);
  }

  const layer = await sharp(generated.image)
    .resize(w, h, { fit: "fill" })
    .ensureAlpha()
    .raw()
    .toBuffer();
  const master = await compositeMaster(template, layer);
  const outputs = await exportOutputs(template, master);
  return { ok: true, outputs, meta: generated.meta, face: faces[0], durationMs: now() - started };
}
