import path from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { loadTemplate } from "@/lib/template";
import {
  assertTransition,
  canTransition,
  createMockProvider,
  createSegmentPasteProvider,
  normalizePhoto,
  runSubmissionJob,
  STATUSES,
  type FaceBox,
  type JobDeps,
  type SubmissionPatch,
} from "./index";

async function photo(): Promise<Buffer> {
  return sharp({
    create: { width: 3000, height: 2000, channels: 3, background: { r: 200, g: 150, b: 120 } },
  })
    .jpeg()
    .withMetadata({ orientation: 6 })
    .toBuffer();
}

function makeDeps(
  over: Partial<JobDeps> = {},
  faces: FaceBox[] = [{ x: 400, y: 300, width: 300, height: 360 }],
) {
  const patches: SubmissionPatch[] = [];
  const events: string[] = [];
  let t = 0;
  const deps: JobDeps = {
    provider: createMockProvider(),
    detector: { detect: async () => faces },
    loadTemplate: () => loadTemplate(path.resolve("templates/dummy-male-01")),
    getPhoto: photo,
    saveOutput: async (id: string, kind: string) => `${id}/${kind}.jpg`,
    updateSubmission: async (_id, patch) => void patches.push(patch),
    logEvent: async (name) => void events.push(name),
    now: () => (t += 100),
    ...over,
  };
  return { deps, patches, events };
}

const job = { id: "s1", status: "submitted" as const, template_id: "x", photo_path: "p" };

describe("state machine", () => {
  it("mengizinkan alur normal", () => {
    const flow = [
      "submitted",
      "processing",
      "generated",
      "pending_review",
      "approved",
      "queued",
      "aired",
      "media_deleted",
    ] as const;
    for (let i = 0; i < flow.length - 1; i++)
      expect(canTransition(flow[i], flow[i + 1])).toBe(true);
    expect(canTransition("pending_review", "rejected")).toBe(true);
    expect(canTransition("rejected", "media_deleted")).toBe(true);
    expect(canTransition("processing", "failed")).toBe(true);
  });

  it("menolak lompatan dan mundur", () => {
    expect(canTransition("submitted", "approved")).toBe(false);
    expect(canTransition("aired", "approved")).toBe(false);
    expect(() => assertTransition("approved", "processing")).toThrow();
  });

  it("media_deleted adalah status akhir", () => {
    for (const s of STATUSES) expect(canTransition("media_deleted", s)).toBe(false);
  });
});

describe("normalizePhoto", () => {
  it("memutar sesuai EXIF, membuang metadata, dan membatasi sisi terpanjang", async () => {
    const out = await normalizePhoto(await photo());
    expect(Math.max(out.width, out.height)).toBe(1536);
    // orientasi 6 menukar lebar dan tinggi: 3000x2000 -> tinggi lebih besar
    expect(out.height).toBeGreaterThan(out.width);
    const meta = await sharp(out.buffer).metadata();
    expect(meta.exif).toBeUndefined();
  });
});

describe("runSubmissionJob", () => {
  it("sukses: status berpindah benar, output tersimpan, durasi tercatat", async () => {
    const { deps, patches, events } = makeDeps();
    const r = await runSubmissionJob(job, deps);
    expect(r.ok).toBe(true);
    expect(r.durationMs).toBeGreaterThan(0);
    expect(patches.map((p) => p.status)).toEqual(["processing", "generated", "pending_review"]);
    expect(patches[1].output_dooh_path).toBe("s1/dooh.jpg");
    expect(events).toEqual(["generate_success"]);
  });

  it("template tambahan: disimpan kalau sukses, gagal tidak menggagalkan hasil utama", async () => {
    const saved: string[] = [];
    const saveExtra = async (id: string) => void saved.push(id);
    const ok = makeDeps({ saveExtra });
    expect((await runSubmissionJob({ ...job, extra_template_id: "extra" }, ok.deps)).ok).toBe(true);
    expect(saved).toEqual(["s1"]);
    expect(ok.events).toEqual(["generate_extra_success", "generate_success"]);

    const bad = makeDeps({ saveExtra });
    const load = bad.deps.loadTemplate;
    bad.deps.loadTemplate = async (id) => {
      if (id === "extra") throw new Error("rusak");
      return load(id);
    };
    expect((await runSubmissionJob({ ...job, extra_template_id: "extra" }, bad.deps)).ok).toBe(
      true,
    );
    expect(saved).toEqual(["s1"]);
    expect(bad.events).toEqual(["generate_extra_fail", "generate_success"]);
  });

  it("retry sekali saat provider error, lalu sukses", async () => {
    const { deps } = makeDeps({ provider: createMockProvider({ fail: (a) => a === 1 }) });
    expect((await runSubmissionJob(job, deps)).ok).toBe(true);
  });

  it("failed kalau provider error dua kali", async () => {
    const { deps, patches, events } = makeDeps({
      provider: createMockProvider({ fail: () => true }),
    });
    const r = await runSubmissionJob(job, deps);
    expect(r.ok).toBe(false);
    expect(patches.at(-1)?.status).toBe("failed");
    expect(patches.at(-1)?.reject_reason).toMatch(/provider_error/);
    expect(events).toEqual(["generate_fail"]);
  });

  it("failed kalau wajah tidak tepat satu", async () => {
    const none = await runSubmissionJob(job, makeDeps({}, []).deps);
    expect(none.error).toBe("no_face");
    const two = await runSubmissionJob(
      job,
      makeDeps({}, [
        { x: 0, y: 0, width: 100, height: 100 },
        { x: 300, y: 0, width: 100, height: 100 },
      ]).deps,
    );
    expect(two.error).toBe("multiple_faces");
  });

  it("menolak job yang statusnya tidak boleh diproses", async () => {
    const { deps } = makeDeps();
    await expect(runSubmissionJob({ ...job, status: "approved" }, deps)).rejects.toThrow(
      /transisi/,
    );
  });

  it("segment-paste menghasilkan gambar ukuran master", async () => {
    const t = await loadTemplate(path.resolve("templates/dummy-male-01"));
    const p = createSegmentPasteProvider();
    const norm = await normalizePhoto(await photo());
    const r = await p.generate({
      userPhoto: norm.buffer,
      template: t.config,
      templateBase: Buffer.alloc(0),
      headMask: Buffer.alloc(0),
      face: { x: 300, y: 400, width: 400, height: 480 },
    });
    const meta = await sharp(r.image).metadata();
    expect([meta.width, meta.height]).toEqual(t.config.master_size);
  });
});

describe("auto approve", () => {
  it("menyetujui otomatis setelah pending_review dan mencatat persetujuan sistem", async () => {
    const logged: string[] = [];
    const { deps, patches } = makeDeps({
      autoApprove: async () => true,
      nextQueuePosition: async () => 7,
      logAutoApproval: async (id) => void logged.push(id),
    });
    const r = await runSubmissionJob(job, deps);
    expect(r.ok).toBe(true);
    expect(patches.map((p) => p.status)).toEqual([
      "processing",
      "generated",
      "pending_review",
      "approved",
    ]);
    expect(patches.at(-1)?.queue_position).toBe(7);
    expect(logged).toEqual(["s1"]);
  });

  it("saklar mati: berhenti di pending_review untuk review moderator", async () => {
    const { deps, patches } = makeDeps({
      autoApprove: async () => false,
      nextQueuePosition: async () => 1,
    });
    await runSubmissionJob(job, deps);
    expect(patches.at(-1)?.status).toBe("pending_review");
  });

  it("job gagal tidak pernah disetujui otomatis", async () => {
    const { deps, patches } = makeDeps(
      { autoApprove: async () => true, nextQueuePosition: async () => 1 },
      [],
    );
    await runSubmissionJob(job, deps);
    expect(patches.map((p) => p.status)).toEqual(["processing", "failed"]);
  });
});
