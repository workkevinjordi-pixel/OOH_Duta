import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import sharp from "sharp";
import type { FaceBox, FaceDetector } from "../types";

/** Skor minimal supaya deteksi dianggap wajah. Longgar sedikit agar wajah kecil tidak lolos jadi "0 wajah". */
const MIN_SCORE = 0.5;

interface HumanLike {
  load(): Promise<void>;
  warmup(): Promise<unknown>;
  tf: { tensor3d(data: Uint8Array, shape: [number, number, number], dtype: "int32"): unknown };
  detect(input: unknown): Promise<{
    face: { score: number; box: [number, number, number, number] }[];
  }>;
}

/** fetch bawaan Node tidak mendukung file://, padahal human/tfjs memuat model dan wasm lewat fetch. */
function allowFileFetch(): void {
  const current = globalThis.fetch as typeof fetch & { __fileAware?: boolean };
  if (current.__fileAware) return;
  const wrapped = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (!url.startsWith("file://")) return current(input, init);
    const body = await readFile(fileURLToPath(url));
    const type = url.endsWith(".json")
      ? "application/json"
      : url.endsWith(".wasm")
        ? "application/wasm"
        : "application/octet-stream";
    return new Response(new Uint8Array(body), { status: 200, headers: { "content-type": type } });
  }) as typeof fetch & { __fileAware?: boolean };
  wrapped.__fileAware = true;
  globalThis.fetch = wrapped;
}

let instance: Promise<HumanLike> | null = null;

/** Human dibuat sekali per proses (model berat). Backend WASM supaya jalan di serverless tanpa binary native. */
function getHuman(): Promise<HumanLike> {
  instance ??= (async () => {
    allowFileFetch();
    // Dimuat dinamis supaya bundel Next tidak menyeret tfjs ke kode client.
    // package.json milik human punya kunci exports yang tidak valid untuk build wasm, jadi dimuat lewat path file.
    const entry = pathToFileURL(
      path.resolve("node_modules/@vladmandic/human/dist/human.node-wasm.js"),
    ).href;
    const mod = await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ entry);
    const Human =
      (
        mod as {
          Human?: new (cfg: unknown) => HumanLike;
          default?: { Human: new (cfg: unknown) => HumanLike };
        }
      ).Human ?? (mod as { default: { Human: new (cfg: unknown) => HumanLike } }).default.Human;
    const human = new Human({
      backend: "wasm",
      modelBasePath: `file://${path.resolve("node_modules/@vladmandic/human/models")}/`,
      wasmPath: `file://${path.resolve("node_modules/@tensorflow/tfjs-backend-wasm/dist")}/`,
      cacheSensitivity: 0,
      debug: false,
      face: {
        enabled: true,
        detector: { rotation: true, maxDetected: 5, minConfidence: MIN_SCORE },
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
    return human;
  })();
  return instance;
}

/** Deteksi wajah di server (plan M2 langkah 2): pipeline mensyaratkan tepat 1 wajah. */
export function createHumanDetector(): FaceDetector {
  return {
    async detect(photo: Buffer): Promise<FaceBox[]> {
      const human = await getHuman();
      const { data, info } = await sharp(photo)
        .removeAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      const tensor = human.tf.tensor3d(new Uint8Array(data), [info.height, info.width, 3], "int32");
      try {
        const result = await human.detect(tensor);
        return result.face
          .filter((f) => f.score >= MIN_SCORE)
          .map((f) => ({ x: f.box[0], y: f.box[1], width: f.box[2], height: f.box[3] }));
      } finally {
        (tensor as { dispose?: () => void }).dispose?.();
      }
    },
  };
}
