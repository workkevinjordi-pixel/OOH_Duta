import { assertTransition, type SubmissionStatus } from "@/lib/pipeline/status";

export interface RetentionRow {
  id: string;
  status: SubmissionStatus;
  /** Centang minat properti. Yang tidak centang juga dihapus data pribadinya (nama dan nomor WA). */
  interested: boolean;
  aired_at: string | null;
  updated_at: string;
  photo_path: string | null;
  output_dooh_path: string | null;
  output_story_path: string | null;
  output_wa_path: string | null;
}

/** Status yang boleh dihapus mediainya setelah masa retensi. Item yang masih berjalan tidak pernah disentuh. */
const DELETABLE: SubmissionStatus[] = ["aired", "rejected", "failed"];
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Waktu acuan retensi: aired memakai `aired_at` (janji consent: X hari setelah ditayangkan),
 * rejected dan failed memakai `updated_at` (waktu status berubah).
 */
export function retentionAnchor(row: RetentionRow): number | null {
  if (!DELETABLE.includes(row.status)) return null;
  const t = row.status === "aired" ? row.aired_at : row.updated_at;
  return t ? new Date(t).getTime() : null;
}

export function isExpired(row: RetentionRow, now: number, retentionDays: number): boolean {
  const anchor = retentionAnchor(row);
  return anchor !== null && now - anchor >= retentionDays * DAY_MS;
}

/** Hasil template tambahan (Grand Kamaya). Path tetap, jadi bisa dihapus tanpa kolom database. */
export const extraOutputPath = (id: string) => `${id}/dooh-extra.jpg`;

export function mediaPaths(row: RetentionRow): { uploads: string[]; outputs: string[] } {
  return {
    uploads: row.photo_path ? [row.photo_path] : [],
    // File tambahan bisa saja tidak ada. Storage mengabaikan path yang tidak ditemukan.
    outputs: [
      row.output_dooh_path,
      row.output_story_path,
      row.output_wa_path,
      row.output_dooh_path && extraOutputPath(row.id),
    ].filter((p): p is string => !!p),
  };
}

export interface RetentionDeps {
  retentionDays: number;
  now: () => number;
  listCandidates: () => Promise<RetentionRow[]>;
  removeFiles: (bucket: "uploads" | "outputs", paths: string[]) => Promise<void>;
  markDeleted: (id: string, at: string, opts: { wipePersonal: boolean }) => Promise<void>;
}

export interface RetentionResult {
  checked: number;
  deleted: number;
  failed: string[];
}

/** Hapus media submission yang sudah lewat retensi. Gagal di satu item tidak menghentikan yang lain. */
export async function runRetention(deps: RetentionDeps): Promise<RetentionResult> {
  const now = deps.now();
  const rows = await deps.listCandidates();
  const result: RetentionResult = { checked: rows.length, deleted: 0, failed: [] };

  for (const row of rows) {
    if (!isExpired(row, now, deps.retentionDays)) continue;
    try {
      assertTransition(row.status, "media_deleted");
      const { uploads, outputs } = mediaPaths(row);
      if (uploads.length) await deps.removeFiles("uploads", uploads);
      if (outputs.length) await deps.removeFiles("outputs", outputs);
      await deps.markDeleted(row.id, new Date(now).toISOString(), {
        wipePersonal: !row.interested,
      });
      result.deleted++;
    } catch {
      result.failed.push(row.id);
    }
  }
  return result;
}
