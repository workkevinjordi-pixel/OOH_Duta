import { describe, expect, it } from "vitest";
import { isExpired, runRetention, type RetentionRow } from "./retention";

const NOW = new Date("2026-12-20T00:00:00Z").getTime();
const day = (n: number) => new Date(NOW - n * 86400000).toISOString();

const row = (over: Partial<RetentionRow>): RetentionRow => ({
  id: "x",
  status: "aired",
  interested: false,
  aired_at: day(8),
  updated_at: day(1),
  photo_path: "x/photo.jpg",
  output_dooh_path: "x/dooh.jpg",
  output_story_path: "x/story.jpg",
  output_wa_path: "x/wa.jpg",
  ...over,
});

describe("isExpired", () => {
  it("aired memakai aired_at, bukan updated_at", () => {
    expect(isExpired(row({ aired_at: day(8), updated_at: day(0) }), NOW, 7)).toBe(true);
    expect(isExpired(row({ aired_at: day(6), updated_at: day(30) }), NOW, 7)).toBe(false);
  });
  it("tepat di batas dianggap kedaluwarsa", () => {
    expect(isExpired(row({ aired_at: day(7) }), NOW, 7)).toBe(true);
  });
  it("rejected dan failed memakai updated_at", () => {
    expect(isExpired(row({ status: "rejected", updated_at: day(9) }), NOW, 7)).toBe(true);
    expect(isExpired(row({ status: "failed", updated_at: day(2) }), NOW, 7)).toBe(false);
  });
  it("status yang masih berjalan tidak pernah kedaluwarsa", () => {
    for (const status of [
      "submitted",
      "processing",
      "pending_review",
      "approved",
      "queued",
    ] as const) {
      expect(isExpired(row({ status, updated_at: day(100), aired_at: day(100) }), NOW, 7)).toBe(
        false,
      );
    }
  });
  it("aired tanpa aired_at tidak dihapus", () => {
    expect(isExpired(row({ aired_at: null }), NOW, 7)).toBe(false);
  });
});

describe("runRetention", () => {
  function setup(rows: RetentionRow[], failOn?: string) {
    const removed: { bucket: string; paths: string[] }[] = [];
    const marked: string[] = [];
    const wiped: Record<string, boolean> = {};
    const deps = {
      retentionDays: 7,
      now: () => NOW,
      listCandidates: async () => rows,
      removeFiles: async (bucket: "uploads" | "outputs", paths: string[]) => {
        if (failOn && paths.some((p) => p.startsWith(failOn))) throw new Error("storage");
        removed.push({ bucket, paths });
      },
      markDeleted: async (id: string, _at: string, o: { wipePersonal: boolean }) => {
        marked.push(id);
        wiped[id] = o.wipePersonal;
      },
    };
    return { deps, removed, marked, wiped };
  }

  it("menghapus foto dan semua output yang kedaluwarsa, lalu menandai", async () => {
    const { deps, removed, marked } = setup([row({ id: "a" }), row({ id: "b", aired_at: day(1) })]);
    const r = await runRetention(deps);
    expect(r).toEqual({ checked: 2, deleted: 1, failed: [] });
    expect(marked).toEqual(["a"]);
    expect(removed).toEqual([
      { bucket: "uploads", paths: ["x/photo.jpg"] },
      { bucket: "outputs", paths: ["x/dooh.jpg", "x/story.jpg", "x/wa.jpg", "a/dooh-extra.jpg"] },
    ]);
  });

  it("data pribadi dihapus hanya untuk yang tidak centang minat", async () => {
    const { deps, wiped } = setup([
      row({ id: "no", interested: false }),
      row({ id: "yes", interested: true }),
    ]);
    await runRetention(deps);
    expect(wiped).toEqual({ no: true, yes: false });
  });

  it("gagal hapus file: tidak ditandai terhapus, item lain tetap jalan", async () => {
    const { deps, marked } = setup(
      [
        row({
          id: "bad",
          photo_path: "bad/p.jpg",
          output_dooh_path: null,
          output_story_path: null,
          output_wa_path: null,
        }),
        row({ id: "ok", photo_path: "ok/p.jpg" }),
      ],
      "bad/",
    );
    const r = await runRetention(deps);
    expect(r.failed).toEqual(["bad"]);
    expect(marked).toEqual(["ok"]);
  });
});
