import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { createHumanDetector } from "./human";

describe("createHumanDetector", () => {
  it("memuat model dan mengembalikan 0 wajah untuk gambar polos", async () => {
    const img = await sharp({
      create: { width: 640, height: 480, channels: 3, background: "#888" },
    })
      .jpeg()
      .toBuffer();
    expect(await createHumanDetector().detect(img)).toEqual([]);
  });
});
