export interface QualityResult {
  ok: boolean;
  /** Alasan spesifik untuk ditampilkan ke user, kosong kalau ok */
  reason: string | null;
  code: "dark" | "blur" | "ok";
  brightness: number;
  sharpness: number;
}

export const MIN_BRIGHTNESS = 55; // rata-rata luminansi 0..255
export const MIN_SHARPNESS = 40; // variansi Laplacian

/** Analisis kecerahan dan ketajaman dari piksel RGBA (disarankan sudah diperkecil ke ~256 px). */
export function analyzeQuality(
  rgba: Uint8ClampedArray | Uint8Array,
  w: number,
  h: number,
): QualityResult {
  const gray = new Float32Array(w * h);
  let sum = 0;
  for (let i = 0; i < w * h; i++) {
    const g = 0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2];
    gray[i] = g;
    sum += g;
  }
  const brightness = sum / (w * h);

  // Variansi Laplacian sebagai ukuran ketajaman
  let lapSum = 0;
  let lapSq = 0;
  let n = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const lap = 4 * gray[i] - gray[i - 1] - gray[i + 1] - gray[i - w] - gray[i + w];
      lapSum += lap;
      lapSq += lap * lap;
      n++;
    }
  }
  const mean = n ? lapSum / n : 0;
  const sharpness = n ? lapSq / n - mean * mean : 0;

  if (brightness < MIN_BRIGHTNESS) {
    return {
      ok: false,
      code: "dark",
      reason: "Fotonya terlalu gelap. Cari tempat yang lebih terang, cahaya dari depan.",
      brightness,
      sharpness,
    };
  }
  if (sharpness < MIN_SHARPNESS) {
    return {
      ok: false,
      code: "blur",
      reason: "Fotonya agak buram. Tahan HP dengan stabil dan coba lagi.",
      brightness,
      sharpness,
    };
  }
  return { ok: true, code: "ok", reason: null, brightness, sharpness };
}

/** Wajah harus cukup besar: minimal 20% lebar foto (plan bagian 8). */
export const MIN_FACE_WIDTH_RATIO = 0.2;
