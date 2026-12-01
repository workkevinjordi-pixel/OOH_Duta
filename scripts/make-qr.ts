/**
 * Generate QR untuk billboard.
 * Contoh: npm run qr -- --base https://grandrivera.example.com --code cfd
 * Hasil: qr/<code>.png (1600 px, untuk cetak) dan qr/<code>.svg (vektor, lebih disukai percetakan).
 */
import { mkdir } from "node:fs/promises";
import path from "node:path";
import QRCode from "qrcode";
import { SHORT_LINKS } from "../src/lib/short-links";

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function main() {
  const base = (arg("base") ?? process.env.PUBLIC_BASE_URL ?? "").replace(/\/$/, "");
  const code = (arg("code") ?? "cfd").toLowerCase();
  if (!/^https?:\/\//.test(base)) {
    console.error("Wajib: --base https://domain-final (atau isi PUBLIC_BASE_URL)");
    process.exit(1);
  }
  if (!SHORT_LINKS[code]) {
    console.error(
      `Kode "${code}" belum ada di src/lib/short-links.ts. Tersedia: ${Object.keys(SHORT_LINKS).join(", ")}`,
    );
    process.exit(1);
  }

  const url = `${base}/r/${code}?m=qr`;
  // Koreksi error M (15%): modul lebih besar dan lebih mudah dipindai dari jauh dibanding H.
  const opts = {
    errorCorrectionLevel: "M" as const,
    margin: 4,
    color: { dark: "#000000", light: "#ffffff" },
  };
  await mkdir("qr", { recursive: true });
  await QRCode.toFile(path.join("qr", `${code}.png`), url, { ...opts, width: 1600 });
  await QRCode.toFile(path.join("qr", `${code}.svg`), url, { ...opts, type: "svg" });

  const modules = QRCode.create(url, { errorCorrectionLevel: "M" }).modules.size;
  console.log(`QR isi: ${url}`);
  console.log(`Short link cadangan (ketik manual): ${base}/r/${code}`);
  console.log(
    `QR ${modules}x${modules} modul. Aturan praktis: jarak pindai kira-kira 10 kali ukuran QR, jadi untuk dipindai dari 3 m tampilkan QR sekitar 30 cm.`,
  );
  console.log("Berkas: qr/" + code + ".png dan qr/" + code + ".svg");
}

main();
