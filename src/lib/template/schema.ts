import { z } from "zod";

const size = z.tuple([z.number().int().positive(), z.number().int().positive()]);

const crop = z.object({
  x: z.number().int().min(0),
  y: z.number().int().min(0),
  w: z.number().int().positive(),
  h: z.number().int().positive(),
});

const ASPECT_TOLERANCE = 0.02;

export const templateSchema = z
  .object({
    id: z.string().min(1),
    property: z.string().min(1),
    gender: z.enum(["male", "female"]),
    master_size: size,
    head_anchor: z.object({
      cx: z.number(),
      cy: z.number(),
      width: z.number().positive(),
      rotation_deg: z.number().default(0),
    }),
    mask_feather_px: z.number().int().min(0).max(64).default(6),
    /** Posisi wajah model di gambar asli (piksel master). Dipakai untuk menyelaraskan hasil provider gambar utuh. */
    face_target: z
      .object({
        x: z.number(),
        y: z.number(),
        width: z.number().positive(),
        height: z.number().positive(),
      })
      .optional(),
    /** Feather untuk head-mask-scene.png (mode gambar utuh). */
    scene_feather_px: z.number().int().min(0).max(64).default(24),
    /** Prompt khusus untuk provider gambar utuh. Kosong = prompt bawaan (Grand Rivera). */
    scene_prompt: z.string().min(1).optional(),
    outputs: z.object({ dooh: size, story: size, wa: size }),
    crops: z.object({ story: crop, wa: crop }),
  })
  .superRefine((t, ctx) => {
    const [mw, mh] = t.master_size;
    for (const key of ["story", "wa"] as const) {
      const c = t.crops[key];
      if (c.x + c.w > mw || c.y + c.h > mh) {
        ctx.addIssue({
          code: "custom",
          path: ["crops", key],
          message: `crop ${key} keluar dari master_size`,
        });
      }
      const [ow, oh] = t.outputs[key];
      const cropAspect = c.w / c.h;
      const outAspect = ow / oh;
      if (Math.abs(cropAspect - outAspect) / outAspect > ASPECT_TOLERANCE) {
        ctx.addIssue({
          code: "custom",
          path: ["crops", key],
          message: `rasio crop ${key} (${cropAspect.toFixed(3)}) tidak cocok dengan output (${outAspect.toFixed(3)})`,
        });
      }
    }
    const [dw, dh] = t.outputs.dooh;
    if (dw / dh - mw / mh > 0.001 || mw / mh - dw / dh > 0.001) {
      ctx.addIssue({
        code: "custom",
        path: ["outputs", "dooh"],
        message: "rasio output dooh harus sama dengan master_size",
      });
    }
  });

export type TemplateConfig = z.infer<typeof templateSchema>;
export type Crop = z.infer<typeof crop>;
