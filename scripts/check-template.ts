/**
 * Cek template final dari designer sebelum dipasang (plan M8).
 * Contoh: npm run template:check -- templates/grand-rivera-male-01
 *
 * Yang dicek: skema template.json, ukuran file, kepala berada di dalam mask, luas mask wajar,
 * dan tes background terkunci (piksel di luar zona feather identik dengan base + overlay).
 * Hasil gambar contoh ditulis ke <folder>/_check/ untuk dilihat designer.
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import {
  compositeMaster,
  computeBlendAlpha,
  exportOutputs,
  loadTemplate,
} from "../src/lib/template";

const dir = process.argv[2];
if (!dir) {
  console.error("Pemakaian: npm run template:check -- <folder template>");
  process.exit(1);
}

type Result = { ok: boolean; label: string; detail?: string };
const results: Result[] = [];
const check = (ok: boolean, label: string, detail?: string) => results.push({ ok, label, detail });

async function main() {
  let t;
  try {
    t = await loadTemplate(path.resolve(dir));
  } catch (e) {
    console.error("GAGAL memuat template:", (e as Error).message);
    process.exit(1);
  }
  const { width, height, config, mask, base, overlay } = t;
  check(true, `Skema dan ukuran file valid (${width}x${height})`);
  check(
    overlay !== null,
    "overlay.png ada",
    overlay ? undefined : "Tidak wajib, tapi kerah, logo, dan CTA biasanya ada di sini",
  );

  let maskPx = 0;
  let minX = width,
    maxX = 0,
    minY = height,
    maxY = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (mask[y * width + x] > 127) {
        maskPx++;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  const pct = (maskPx / (width * height)) * 100;
  check(maskPx > 0, "Mask tidak kosong");
  check(
    pct > 0.5 && pct < 30,
    `Luas mask wajar (${pct.toFixed(1)}% dari gambar)`,
    "Terlalu kecil atau terlalu besar menandakan mask salah (putih = area kepala)",
  );

  const { cx, cy, width: hw } = config.head_anchor;
  check(
    mask[Math.round(cy) * width + Math.round(cx)] > 127,
    "Titik pusat kepala (head_anchor) berada di dalam mask",
  );
  check(
    maxX - minX >= hw * 0.8,
    `Lebar mask (${maxX - minX}px) cukup untuk lebar kepala (${hw}px)`,
    "Mask harus memuat kepala dan leher secukupnya",
  );

  // Tes background terkunci: layer penuh warna mencolok, piksel di luar zona feather harus sama dengan base + overlay
  const alpha = await computeBlendAlpha(t);
  const layer = Buffer.alloc(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    layer[i * 4] = 255;
    layer[i * 4 + 2] = 255;
    layer[i * 4 + 3] = 255;
  }
  const out = await compositeMaster(t, layer);
  const reference = overlay
    ? await sharp(base, { raw: { width, height, channels: 4 } })
        .composite([{ input: overlay, raw: { width, height, channels: 4 } }])
        .raw()
        .toBuffer()
    : base;
  let diff = 0;
  for (let i = 0; i < width * height; i++) {
    if (alpha[i] > 0) continue;
    for (let c = 0; c < 4; c++) {
      if (out[i * 4 + c] !== reference[i * 4 + c]) {
        diff++;
        break;
      }
    }
  }
  check(
    diff === 0,
    "Background terkunci: piksel di luar mask identik dengan template",
    diff ? `${diff} piksel berbeda` : undefined,
  );

  // Gambar contoh untuk dilihat designer
  const outDir = path.join(path.resolve(dir), "_check");
  await mkdir(outDir, { recursive: true });
  const outputs = await exportOutputs(t, out);
  for (const k of ["dooh", "story", "wa"] as const)
    await writeFile(path.join(outDir, `${k}.jpg`), outputs[k].buffer);
  await sharp(mask, { raw: { width, height, channels: 1 } })
    .png()
    .toFile(path.join(outDir, "mask-preview.png"));

  for (const r of results)
    console.log(
      `${r.ok ? "OK   " : "GAGAL"}  ${r.label}${!r.ok && r.detail ? `\n       ${r.detail}` : ""}`,
    );
  console.log(`\nGambar contoh (kepala magenta): ${outDir}`);
  const failed = results.filter((r) => !r.ok).length;
  console.log(failed === 0 ? "\nTEMPLATE LULUS" : `\n${failed} pemeriksaan gagal`);
  process.exit(failed === 0 ? 0 : 1);
}

main();
