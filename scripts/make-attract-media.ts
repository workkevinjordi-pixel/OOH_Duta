/**
 * Slide "attract" untuk layar DOOH dengan QR, untuk uji coba alur scan.
 * Template visual hanya placeholder, desain final dari designer client.
 *
 * Contoh: npm run media:dev -- --base http://192.168.1.25:3000 [--source iklan.jpg --slot x,y,ukuran]
 * Hasil: public/dev/attract.png (di-gitignore). Di HP, QR hanya bisa dibuka kalau satu Wi-Fi dengan laptop.
 */
import { mkdir } from "node:fs/promises";
import QRCode from "qrcode";
import sharp from "sharp";
import { loadTemplate } from "../src/lib/template";

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function main() {
  const base = (arg("base") ?? process.env.PUBLIC_BASE_URL ?? "").replace(/\/$/, "");
  const code = arg("code") ?? "cfd";
  if (!/^https?:\/\//.test(base)) {
    console.error("Wajib: --base http(s)://alamat");
    process.exit(1);
  }
  const url = `${base}/r/${code}?m=qr`;

  // Iklan dari client yang sudah punya slot QR (kotak hitam): QR ditempel persis di slot.
  const source = arg("source");
  if (source) {
    const [sx, sy, size] = (arg("slot") ?? "1130,405,444").split(",").map(Number);
    const qrSlot = await QRCode.toBuffer(url, {
      errorCorrectionLevel: "M",
      margin: 2,
      width: size,
      type: "png",
    });
    await mkdir("public/dev", { recursive: true });
    await sharp(source)
      .composite([{ input: qrSlot, left: sx, top: sy }])
      .png()
      .toFile("public/dev/attract.png");
    console.log(`QR isi: ${url}`);
    console.log("Berkas: public/dev/attract.png (tampil di /dev/attract.png)");
    return;
  }
  const t = await loadTemplate("templates/dummy-male-01");
  const { width: W, height: H } = t;
  const { cx, cy } = t.config.head_anchor;

  const qr = await QRCode.toBuffer(url, {
    errorCorrectionLevel: "M",
    margin: 2,
    width: 340,
    type: "png",
  });
  const bg = await sharp(t.base, { raw: { width: W, height: H, channels: 4 } })
    .png()
    .toBuffer();

  const svg = Buffer.from(`
<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
  <rect width="${W}" height="120" fill="#0f3d3e" fill-opacity="0.92"/>
  <text x="60" y="82" font-family="sans-serif" font-size="58" font-weight="700" fill="#fff">Liat dirimu di depan rumah impian</text>
  <ellipse cx="${cx}" cy="${cy}" rx="150" ry="190" fill="none" stroke="#fff" stroke-width="6" stroke-dasharray="22 16"/>
  <text x="${cx}" y="${cy + 12}" text-anchor="middle" font-family="sans-serif" font-size="44" font-weight="700" fill="#0f3d3e">Kamu di sini?</text>
  <rect x="60" y="620" width="900" height="400" rx="28" fill="#fff"/>
  <text x="470" y="700" font-family="sans-serif" font-size="46" font-weight="700" fill="#0f3d3e">Scan, foto, tayang!</text>
  <text x="470" y="760" font-family="sans-serif" font-size="30" fill="#333">1. Scan QR</text>
  <text x="470" y="805" font-family="sans-serif" font-size="30" fill="#333">2. Isi data dan upload foto</text>
  <text x="470" y="850" font-family="sans-serif" font-size="30" fill="#333">3. Fotomu muncul di layar ini</text>
  <text x="470" y="935" font-family="sans-serif" font-size="26" fill="#666">Atau buka ${base.replace(/^https?:\/\//, "")}/r/${code}</text>
  <text x="60" y="1062" font-family="sans-serif" font-size="22" fill="#fff" fill-opacity="0.9">PLACEHOLDER uji coba, bukan desain final</text>
</svg>`);

  await mkdir("public/dev", { recursive: true });
  await sharp(bg)
    .composite([{ input: svg }, { input: qr, left: 80, top: 650 }])
    .png()
    .toFile("public/dev/attract.png");
  console.log(`QR isi: ${url}`);
  console.log("Berkas: public/dev/attract.png (tampil di /dev/attract.png)");
}

main();
