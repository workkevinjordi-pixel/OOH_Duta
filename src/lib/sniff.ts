export type SniffedImage = "jpeg" | "png" | "heic" | "unknown";

/** Tebak tipe gambar dari isi file, bukan dari `File.type` yang bisa dipalsukan. */
export function sniffImage(buf: Uint8Array): SniffedImage {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "jpeg";
  if (buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47)
    return "png";
  if (buf.length >= 12 && String.fromCharCode(...buf.subarray(4, 8)) === "ftyp") {
    const brand = String.fromCharCode(...buf.subarray(8, 12));
    if (["heic", "heix", "hevc", "hevx", "mif1", "msf1", "heim", "heis"].includes(brand))
      return "heic";
  }
  return "unknown";
}
