import { toCsv } from "@/lib/csv";

export const REASON_CODES = [
  "quality_face_distorted",
  "quality_blur_dark",
  "quality_wrong_crop",
  "content_inappropriate",
  "content_not_own_photo",
  "content_minor",
  "other",
] as const;
export type ReasonCode = (typeof REASON_CODES)[number];

export const REASON_LABELS: Record<ReasonCode, string> = {
  quality_face_distorted: "Wajah terdistorsi",
  quality_blur_dark: "Buram atau gelap",
  quality_wrong_crop: "Crop salah",
  content_inappropriate: "Konten tidak pantas",
  content_not_own_photo: "Bukan foto sendiri",
  content_minor: "Di bawah umur",
  other: "Lainnya",
};

export function parseAllowlist(raw: string | undefined): string[] {
  return (raw ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export function isAllowedAdmin(email: string | null | undefined, raw: string | undefined): boolean {
  if (!email) return false;
  return parseAllowlist(raw).includes(email.trim().toLowerCase());
}

/** Link wa.me dengan pesan terisi (D10). `jam` kosong memakai kalimat tanpa waktu. */
export function buildWaLink(opts: {
  phone: string;
  name: string;
  jam?: string | null;
  statusUrl: string;
}): string {
  const waktu = opts.jam ? `sekitar jam ${opts.jam}` : "sebentar lagi";
  const text = `Halo ${opts.name}! Foto kamu bakal muncul di billboard Grand Rivera ${waktu}. Siapin kamera ya! Lihat hasilnya di sini: ${opts.statusUrl}`;
  return `https://wa.me/${opts.phone}?text=${encodeURIComponent(text)}`;
}

export function leadsCsv(
  rows: {
    name: string;
    phone_wa: string;
    property: string;
    location: string | null;
    created_at: string;
  }[],
): string {
  return toCsv(
    ["nama", "nomor_wa", "properti", "lokasi", "waktu_daftar"],
    rows.map((r) => [r.name, r.phone_wa, r.property, r.location ?? "", r.created_at]),
  );
}

export interface FunnelInput {
  counts: Record<string, number>;
  generateDurationsMs: number[];
  submitToAirMs: number[];
  rejectReasons: Record<string, number>;
  totalSubmissions: number;
  interested: number;
}

const STAGES: [string, string][] = [
  ["landing_view", "Scan / buka landing"],
  ["form_start", "Mulai isi form"],
  ["form_submit", "Form terkirim"],
  ["upload_success", "Foto terupload"],
  ["generate_success", "Generate sukses"],
  ["moderation_approve", "Disetujui"],
  ["aired", "Tayang"],
  ["share_click", "Share"],
  ["download_click", "Download"],
];

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

export function computeFunnel(i: FunnelInput) {
  const stages = STAGES.map(([key, label], idx) => {
    const count = i.counts[key] ?? 0;
    const prev = idx > 0 && idx <= 6 ? (i.counts[STAGES[idx - 1][0]] ?? 0) : null;
    return { key, label, count, conversion: prev ? count / prev : null };
  });
  const rejected = Object.values(i.rejectReasons).reduce((a, b) => a + b, 0);
  const reviewed = (i.counts["moderation_approve"] ?? 0) + rejected;
  return {
    stages,
    generateFail: i.counts["generate_fail"] ?? 0,
    avgGenerateMs: avg(i.generateDurationsMs),
    avgSubmitToAirMs: avg(i.submitToAirMs),
    rejectPct: reviewed ? rejected / reviewed : null,
    rejectByReason: Object.entries(i.rejectReasons).map(([reason, count]) => ({
      reason,
      count,
      pct: rejected ? count / rejected : 0,
    })),
    interestedPct: i.totalSubmissions ? i.interested / i.totalSubmissions : null,
  };
}
