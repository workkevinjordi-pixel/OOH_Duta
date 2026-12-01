export const STATUSES = [
  "submitted",
  "processing",
  "generated",
  "pending_review",
  "approved",
  "queued",
  "aired",
  "rejected",
  "failed",
  "media_deleted",
] as const;

export type SubmissionStatus = (typeof STATUSES)[number];

/** State machine plan bagian 9. */
const TRANSITIONS: Record<SubmissionStatus, readonly SubmissionStatus[]> = {
  submitted: ["processing"],
  processing: ["generated", "failed"],
  generated: ["pending_review"],
  pending_review: ["approved", "rejected"],
  // approved/queued boleh langsung rejected (skip darurat) atau aired (ditandai manual, opsi 2 tanpa player)
  approved: ["queued", "aired", "rejected"],
  queued: ["aired", "rejected"],
  aired: ["media_deleted"],
  rejected: ["media_deleted"],
  failed: ["processing", "media_deleted"],
  media_deleted: [],
};

export function canTransition(from: SubmissionStatus, to: SubmissionStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

export function assertTransition(from: SubmissionStatus, to: SubmissionStatus): void {
  if (!canTransition(from, to)) {
    throw new Error(`transisi status tidak valid: ${from} -> ${to}`);
  }
}
