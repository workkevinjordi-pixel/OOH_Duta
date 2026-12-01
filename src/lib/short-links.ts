/**
 * Short link jalur cadangan selain QR (D11). Kode pendek membuat QR lebih sederhana dan mudah dipindai dari jauh.
 * Tambah kampanye baru di sini, lalu generate QR-nya dengan `npm run qr`.
 */
export interface ShortLink {
  property: string;
  location: string;
  campaign: string;
}

export const SHORT_LINKS: Record<string, ShortLink> = {
  cfd: { property: "grand-rivera", location: "cfd-01", campaign: "uji-coba-cfd-1" },
};

export type Medium = "qr" | "short";

/** Parameter landing (p, loc, utm_*) untuk satu kode. Mengembalikan null kalau kode tidak dikenal. */
export function landingParams(code: string, medium: Medium): URLSearchParams | null {
  const link = SHORT_LINKS[code.toLowerCase()];
  if (!link) return null;
  return new URLSearchParams({
    p: link.property,
    loc: link.location,
    utm_source: "billboard",
    utm_medium: medium,
    utm_campaign: link.campaign,
  });
}

/** `?m=qr` menandai pindaian QR. Tanpa itu dianggap short link yang diketik atau dibagikan. */
export function mediumFrom(value: string | null): Medium {
  return value === "qr" ? "qr" : "short";
}
