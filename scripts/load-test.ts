/**
 * Load test ringan (plan M7): kirim N submission dalam M menit, pastikan tidak ada job hilang.
 *
 * Syarat sebelum jalan:
 *  - Pakai foto selfie asli (--photo). Foto tanpa wajah akan berakhir "failed" dan itu bukan job hilang.
 *  - Naikkan batas rate limit di admin (nomor per hari dan IP per jam) supaya tes tidak diblokir.
 *  - Jalankan terhadap staging, jangan production.
 *
 * Contoh:
 *   npm run loadtest -- --base https://staging.example.com --photo ./eval/photos/selfie.jpg --count 50 --minutes 10
 */
import { readFile } from "node:fs/promises";

function arg(name: string, fallback?: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : fallback;
}

const base = arg("base", "http://localhost:3000")!;
const photoPath = arg("photo");
const count = Number(arg("count", "50"));
const minutes = Number(arg("minutes", "10"));
const waitMin = Number(arg("wait", "10"));
const TERMINAL = [
  "pending_review",
  "approved",
  "queued",
  "aired",
  "rejected",
  "failed",
  "media_deleted",
];

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function submit(i: number, photo: Buffer): Promise<string | null> {
  const fd = new FormData();
  fd.set("name", `Load Test ${i}`);
  fd.set("phone", `0899${String(1000000 + i).slice(-7)}`);
  fd.set("gender", i % 2 ? "male" : "female");
  fd.set("interested", "false");
  fd.set("consent_display", "true");
  fd.set("consent_age", "true");
  fd.set("property", "grand-rivera");
  fd.set("location", "loadtest");
  fd.set("photo", new File([new Uint8Array(photo)], "foto.jpg", { type: "image/jpeg" }));
  try {
    const res = await fetch(`${base}/api/submissions`, { method: "POST", body: fd });
    const body = (await res.json()) as { token?: string; error?: string };
    if (!res.ok) console.error(`#${i} ditolak ${res.status}: ${body.error}`);
    return body.token ?? null;
  } catch (e) {
    console.error(`#${i} error jaringan`, (e as Error).message);
    return null;
  }
}

async function status(token: string): Promise<string> {
  try {
    const res = await fetch(`${base}/api/submissions/${token}`);
    return res.ok ? ((await res.json()) as { status: string }).status : "unknown";
  } catch {
    return "unknown";
  }
}

async function main() {
  if (!photoPath) {
    console.error("Wajib: --photo <path foto selfie>");
    process.exit(1);
  }
  const photo = await readFile(photoPath);
  const gap = (minutes * 60_000) / count;
  const started = Date.now();
  const tokens: (string | null)[] = [];

  for (let i = 0; i < count; i++) {
    tokens.push(await submit(i, photo));
    if (i < count - 1) await sleep(gap);
  }
  const accepted = tokens.filter((t): t is string => !!t);
  console.log(
    `Terkirim: ${accepted.length}/${count} dalam ${((Date.now() - started) / 1000).toFixed(0)} detik. Menunggu proses...`,
  );

  const deadline = Date.now() + waitMin * 60_000;
  let states: string[] = [];
  while (Date.now() < deadline) {
    states = await Promise.all(accepted.map(status));
    if (states.every((s) => TERMINAL.includes(s))) break;
    await sleep(5000);
  }

  const tally: Record<string, number> = {};
  for (const s of states) tally[s] = (tally[s] ?? 0) + 1;
  const lost = states.filter((s) => !TERMINAL.includes(s)).length;
  console.log("Status akhir:", tally);
  console.log(`Ditolak saat kirim: ${count - accepted.length}`);
  console.log(`Job hilang (belum selesai setelah ${waitMin} menit): ${lost}`);
  console.log(lost === 0 && accepted.length === count ? "LULUS" : "TIDAK LULUS");
  process.exit(lost === 0 && accepted.length === count ? 0 : 1);
}

main();
