/**
 * Bikin template dari satu gambar utuh (model dengan kepala). Dipakai sementara sampai designer
 * menyerahkan base tanpa kepala. Kepala asli dihapus dengan mengisi area elips dari piksel di sekelilingnya
 * (difusi Laplace), jadi hasilnya latar yang halus. Mutu akhir bergantung provider head swap.
 *
 * Contoh:
 *   npm run template:from-image -- --src templates-src/grand-rivera-male-source.jpg --id grand-rivera-male-01 \
 *     --gender male --cx 1222 --cy 300 --rx 112 --ry 125 --anchor-width 270
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { createHumanDetector, largestFace } from "../src/lib/pipeline";

function arg(name: string, fallback?: string): string {
  const i = process.argv.indexOf(`--${name}`);
  const v = i >= 0 ? process.argv[i + 1] : fallback;
  if (v === undefined) throw new Error(`Wajib: --${name}`);
  return v;
}

async function main() {
  const src = arg("src");
  const id = arg("id");
  const gender = arg("gender") as "male" | "female";
  const cx = Number(arg("cx"));
  const cy = Number(arg("cy"));
  const rx = Number(arg("rx"));
  const ry = Number(arg("ry"));
  const anchorWidth = Number(arg("anchor-width"));
  const growFill = Number(arg("grow", "10"));
  const anchorCy = Number(arg("anchor-cy", String(cy)));
  const sceneRx = Number(arg("scene-rx", String(rx + 12)));
  const sceneRy = Number(arg("scene-ry", String(ry + 4)));
  // Opsional: persegi leher "x,y,lebar,tinggi" yang digabung ke mask supaya leher ikut digambar ulang
  const neckArg = process.argv.includes("--neck") ? arg("neck") : undefined;
  const neck = neckArg ? neckArg.split(",").map(Number) : null;
  // Baris di bawah ini (dagu ke bawah) dikembalikan ke piksel asli supaya leher model tetap ada
  const keepBelow = Number(arg("keep-below", String(Math.round(cy + ry))));

  const { data, info } = await sharp(src).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: W, height: H } = info;
  const img = new Float32Array(data);

  // Area isi = elips diperluas (menghapus ujung rambut), area mask = elips asli
  const inside = (x: number, y: number, ex: number, ey: number) => {
    if (((x - cx) / ex) ** 2 + ((y - cy) / ey) ** 2 <= 1) return true;
    if (!neck) return false;
    const e = ex - rx; // jarak perluasan area isi
    return (
      x >= neck[0] - e &&
      x <= neck[0] + neck[2] + e &&
      y >= neck[1] - e &&
      y <= neck[1] + neck[3] + e
    );
  };
  const x0 = Math.max(1, Math.floor(cx - rx - growFill - 2));
  const x1 = Math.min(W - 2, Math.ceil(cx + rx + growFill + 2));
  const y0 = Math.max(1, Math.floor(cy - ry - growFill - 2));
  const y1 = Math.min(
    H - 2,
    Math.ceil(Math.max(cy + ry, neck ? neck[1] + neck[3] : 0) + growFill + 2),
  );
  const unknown: number[] = [];
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++)
      if (inside(x, y, rx + growFill, ry + growFill)) unknown.push(y * W + x);

  // Tebakan awal: rata-rata warna cincin di luar area isi
  let sr = 0,
    sg = 0,
    sb = 0,
    n = 0;
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      if (!inside(x, y, rx + growFill, ry + growFill)) {
        const i = (y * W + x) * 3;
        sr += img[i];
        sg += img[i + 1];
        sb += img[i + 2];
        n++;
      }
    }
  for (const p of unknown) {
    img[p * 3] = sr / n;
    img[p * 3 + 1] = sg / n;
    img[p * 3 + 2] = sb / n;
  }
  // Jacobi: tiap piksel tak diketahui = rata-rata 4 tetangga, berulang sampai halus
  for (let it = 0; it < 600; it++) {
    for (const p of unknown) {
      for (let c = 0; c < 3; c++) {
        img[p * 3 + c] =
          (img[(p - 1) * 3 + c] +
            img[(p + 1) * 3 + c] +
            img[(p - W) * 3 + c] +
            img[(p + W) * 3 + c]) /
          4;
      }
    }
  }
  for (const p of unknown) {
    if (Math.floor(p / W) >= keepBelow) {
      for (let c = 0; c < 3; c++) img[p * 3 + c] = data[p * 3 + c];
    }
  }
  const out = Buffer.alloc(W * H * 3);
  for (let i = 0; i < out.length; i++) out[i] = Math.max(0, Math.min(255, Math.round(img[i])));

  const dir = path.join("templates", id);
  await mkdir(dir, { recursive: true });
  await sharp(out, { raw: { width: W, height: H, channels: 3 } })
    .png()
    .toFile(path.join(dir, "base.png"));

  const mask = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="black"/><ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="white"/>${neck ? `<rect x="${neck[0]}" y="${neck[1]}" width="${neck[2]}" height="${neck[3]}" fill="white"/>` : ""}</svg>`,
  );
  await sharp(mask).png().toFile(path.join(dir, "head-mask.png"));

  // Crop story (9:16) dan WA (4:5) di sekitar kepala, tinggi penuh
  const crop = (aspectW: number, aspectH: number) => {
    const w = Math.round((H * aspectW) / aspectH);
    const x = Math.max(0, Math.min(W - w, Math.round(cx - w / 2)));
    return { x, y: 0, w, h: H };
  };
  const config = {
    id,
    property: arg("property", "grand-rivera"),
    gender,
    master_size: [W, H],
    head_anchor: { cx, cy: anchorCy, width: anchorWidth, rotation_deg: 0 },
    mask_feather_px: Number(arg("feather", "8")),
    outputs: { dooh: [1920, Math.round((1920 * H) / W)], story: [1080, 1920], wa: [1080, 1350] },
    crops: { story: crop(9, 16), wa: crop(4, 5) },
  };
  // Bahan mode gambar utuh: gambar asli lengkap, mask scene yang lebih lebar, dan posisi wajah model
  await sharp(src).jpeg({ quality: 95 }).toFile(path.join(dir, "reference.jpg"));
  const sceneMask = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="black"/><ellipse cx="${cx}" cy="${cy}" rx="${sceneRx}" ry="${sceneRy}" fill="white"/>${neck ? `<rect x="${neck[0]}" y="${neck[1]}" width="${neck[2]}" height="${neck[3]}" fill="white"/>` : ""}</svg>`,
  );
  await sharp(sceneMask).png().toFile(path.join(dir, "head-mask-scene.png"));
  const srcFaces = await createHumanDetector().detect(
    await sharp(src).jpeg({ quality: 92 }).toBuffer(),
  );
  const face = largestFace(srcFaces);
  if (face) {
    (config as Record<string, unknown>).face_target = {
      x: Math.round(face.x),
      y: Math.round(face.y),
      width: Math.round(face.width),
      height: Math.round(face.height),
    };
    console.log("face_target", JSON.stringify((config as Record<string, unknown>).face_target));
  } else {
    console.warn(
      "Wajah model tidak terdeteksi, face_target tidak diisi (mode gambar utuh butuh ini)",
    );
  }
  await writeFile(path.join(dir, "template.json"), JSON.stringify(config, null, 2) + "\n");
  console.log(`Template ditulis ke ${dir} (${W}x${H}), titik isi ${unknown.length} piksel`);
}

main();
