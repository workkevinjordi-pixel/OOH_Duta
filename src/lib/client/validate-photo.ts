"use client";

import { analyzeQuality, MIN_FACE_WIDTH_RATIO } from "@/lib/photo-quality";

export type PhotoCheck =
  { ok: true; blob: Blob; previewUrl: string } | { ok: false; code: string; reason: string };

const MAX_SIDE = 1536;
const MAX_BYTES = 10 * 1024 * 1024;

interface FaceDetectorLike {
  detect(input: HTMLCanvasElement): Promise<{ face: { score: number; box: number[] }[] }>;
}
let detectorPromise: Promise<FaceDetectorLike | null> | null = null;

/** Human dimuat lazy. Kalau gagal dimuat, validasi wajah dilewati (server tetap mengecek ulang). */
function getDetector(): Promise<FaceDetectorLike | null> {
  detectorPromise ??= (async () => {
    try {
      const { Human } = await import("@vladmandic/human");
      const human = new Human({
        modelBasePath: "/models/",
        backend: "webgl",
        face: {
          enabled: true,
          detector: { rotation: false, maxDetected: 5, minConfidence: 0.5 },
          mesh: { enabled: false },
          iris: { enabled: false },
          description: { enabled: false },
          emotion: { enabled: false },
          antispoof: { enabled: false },
          liveness: { enabled: false },
        },
        body: { enabled: false },
        hand: { enabled: false },
        object: { enabled: false },
        gesture: { enabled: false },
        segmentation: { enabled: false },
        filter: { enabled: false },
      });
      await human.load();
      return {
        detect: async (c: HTMLCanvasElement) => (await human.detect(c)) as never,
      } as FaceDetectorLike;
    } catch {
      return null;
    }
  })();
  return detectorPromise;
}

function drawScaled(bitmap: ImageBitmap, maxSide: number): HTMLCanvasElement {
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bitmap.width * scale);
  c.height = Math.round(bitmap.height * scale);
  c.getContext("2d")!.drawImage(bitmap, 0, 0, c.width, c.height);
  return c;
}

const toBlob = (c: HTMLCanvasElement, q: number) =>
  new Promise<Blob>((res, rej) =>
    c.toBlob((b) => (b ? res(b) : rej(new Error("toBlob"))), "image/jpeg", q),
  );

/** Validasi di browser sebelum upload (plan layar 3): 1 wajah, cukup besar, tidak gelap/blur. */
export async function validatePhoto(file: File): Promise<PhotoCheck> {
  if (!["image/jpeg", "image/png"].includes(file.type)) {
    return { ok: false, code: "format", reason: "Format foto harus JPEG atau PNG." };
  }
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    return { ok: false, code: "unreadable", reason: "Fotonya tidak bisa dibuka. Coba foto lain." };
  }

  const big = drawScaled(bitmap, MAX_SIDE);
  bitmap.close();

  const small = drawScaled(await createImageBitmap(big), 256);
  const sctx = small.getContext("2d")!;
  const q = analyzeQuality(
    sctx.getImageData(0, 0, small.width, small.height).data,
    small.width,
    small.height,
  );
  if (!q.ok) return { ok: false, code: q.code, reason: q.reason! };

  const detector = await getDetector();
  if (detector) {
    const { face } = await detector.detect(big);
    const faces = face.filter((f) => f.score >= 0.5);
    if (faces.length === 0) {
      return {
        ok: false,
        code: "no_face",
        reason: "Wajah belum kelihatan. Hadap lurus ke kamera, cahaya dari depan.",
      };
    }
    if (faces.length > 1) {
      return {
        ok: false,
        code: "multiple_faces",
        reason: "Terdeteksi lebih dari satu wajah. Pakai foto kamu sendiri saja.",
      };
    }
    if (faces[0].box[2] / big.width < MIN_FACE_WIDTH_RATIO) {
      return {
        ok: false,
        code: "face_small",
        reason: "Wajahnya terlalu kecil. Dekatkan kamera sampai wajah memenuhi foto.",
      };
    }
  }

  let blob = await toBlob(big, 0.9);
  if (blob.size > MAX_BYTES) blob = await toBlob(big, 0.7);
  return { ok: true, blob, previewUrl: URL.createObjectURL(blob) };
}
