import type { LoadedTemplate, TemplateConfig } from "@/lib/template";

export interface HeadSwapInput {
  /** Foto user yang sudah dinormalisasi (JPEG) */
  userPhoto: Buffer;
  template: TemplateConfig;
  /** base.png (encoded) */
  templateBase: Buffer;
  /** head-mask.png (encoded) */
  headMask: Buffer;
  /** reference.jpg template (kepala model masih ada), untuk provider gambar utuh */
  templateReference?: Buffer | null;
  /** Kotak wajah hasil deteksi server, dalam piksel foto yang dinormalisasi */
  face: FaceBox;
}

export interface HeadSwapResult {
  /** Gambar encoded (PNG/JPEG) berukuran master template. Hanya piksel di dalam mask yang dipakai. */
  image: Buffer;
  meta: Record<string, unknown>;
}

export interface HeadSwapProvider {
  name: string;
  /** Estimasi biaya per generate (USD), dipakai harness evaluasi. Boleh kosong. */
  estimatedCostUsd?: number;
  generate(input: HeadSwapInput): Promise<HeadSwapResult>;
}

export interface FaceBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface FaceDetector {
  /** Kembalikan semua wajah yang terdeteksi. Pipeline mensyaratkan tepat 1. */
  detect(photo: Buffer): Promise<FaceBox[]>;
}

export type { LoadedTemplate };
