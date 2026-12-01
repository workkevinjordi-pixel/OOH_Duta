/**
 * Bikin template dummy (placeholder) supaya development tidak menunggu designer.
 * Jalankan: npm run template:dummy
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const W = 1920;
const H = 1080;
const HEAD = { cx: 1340, cy: 380, width: 300, rotation_deg: 0 };

interface Variant {
  id: string;
  gender: "male" | "female";
  shirt: string;
  skin: string;
}

const variants: Variant[] = [
  { id: "dummy-male-01", gender: "male", shirt: "#2f5d8a", skin: "#c68e6a" },
  { id: "dummy-female-01", gender: "female", shirt: "#8a2f5d", skin: "#d9a782" },
];

const baseSvg = (v: Variant) => `
<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#9ed3f5"/><stop offset="1" stop-color="#e8f4fb"/>
    </linearGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#sky)"/>
  <rect y="880" width="${W}" height="200" fill="#6aa84f"/>
  <rect x="80" y="300" width="900" height="600" fill="#f2e9dc"/>
  <polygon points="40,300 530,120 1020,300" fill="#a65a3a"/>
  <rect x="440" y="560" width="140" height="340" fill="#6b4226"/>
  <rect x="160" y="420" width="200" height="160" fill="#8ec5e8"/>
  <rect x="700" y="420" width="200" height="160" fill="#8ec5e8"/>
  <!-- badan tanpa kepala -->
  <rect x="1285" y="560" width="110" height="110" fill="${v.skin}"/>
  <path d="M1000 1080 C1000 760 1120 660 1340 650 C1560 660 1680 760 1680 1080 Z" fill="${v.shirt}"/>
</svg>`;

const maskSvg = `
<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
  <rect width="${W}" height="${H}" fill="black"/>
  <ellipse cx="${HEAD.cx}" cy="${HEAD.cy + 40}" rx="190" ry="270" fill="white"/>
</svg>`;

const overlaySvg = `
<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
  <path d="M1250 640 L1340 700 L1430 640 L1460 700 L1340 760 L1220 700 Z" fill="#ffffff"/>
  <rect x="60" y="960" width="760" height="90" rx="12" fill="#00000099"/>
  <text x="90" y="1020" font-family="sans-serif" font-size="44" fill="#fff">DUMMY Grand Rivera</text>
</svg>`;

async function main() {
  for (const v of variants) {
    const dir = path.join("templates", v.id);
    await mkdir(dir, { recursive: true });
    await sharp(Buffer.from(baseSvg(v)))
      .png()
      .toFile(path.join(dir, "base.png"));
    await sharp(Buffer.from(maskSvg)).png().toFile(path.join(dir, "head-mask.png"));
    await sharp(Buffer.from(overlaySvg)).png().toFile(path.join(dir, "overlay.png"));
    const config = {
      id: v.id,
      property: "grand-rivera",
      gender: v.gender,
      master_size: [W, H],
      head_anchor: HEAD,
      mask_feather_px: 6,
      outputs: { dooh: [1920, 1080], story: [1080, 1920], wa: [1080, 1350] },
      crops: {
        story: { x: 1036, y: 0, w: 607, h: 1080 },
        wa: { x: 908, y: 0, w: 864, h: 1080 },
      },
    };
    await writeFile(path.join(dir, "template.json"), JSON.stringify(config, null, 2) + "\n");
    console.log("dibuat:", dir);
  }
}

main();
