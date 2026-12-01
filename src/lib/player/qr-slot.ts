/** Slot QR di dalam gambar iklan (piksel gambar asli). QR dibuat langsung di layar, bukan dibakar ke gambar. */
export interface QrSlot {
  x: number;
  y: number;
  size: number;
  /** Ukuran gambar iklan asli, untuk menghitung posisi relatif */
  w: number;
  h: number;
}

/** Format "x,y,ukuran,lebar,tinggi", dipakai di env dan kolom iklan admin. */
export function parseQrSlot(v: string | undefined | null): QrSlot | undefined {
  if (!v) return undefined;
  const n = v.split(",").map((x) => Number(x.trim()));
  if (n.length !== 5 || n.some((x) => !Number.isFinite(x) || x <= 0)) return undefined;
  const [x, y, size, w, h] = n;
  return { x, y, size, w, h };
}
