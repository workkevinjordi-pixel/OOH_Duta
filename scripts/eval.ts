/**
 * Harness evaluasi Fase 0.
 * Contoh: npm run eval -- --input ./eval/photos --provider segment-paste,mock
 * Opsi: --provider <nama,nama|all>  --male <id template>  --female <id template>  --out <folder>
 */
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import {
  buildContactSheetHtml,
  buildResultsCsv,
  type EvalRow,
  type EvalRun,
} from "../src/lib/eval/report";
import {
  createHumanDetector,
  generateFromPhoto,
  getProvider,
  normalizePhoto,
  PROVIDER_NAMES,
} from "../src/lib/pipeline";
import { loadTemplate, type LoadedTemplate } from "../src/lib/template";

function arg(name: string, fallback?: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : fallback;
}

const IMAGE_EXT = /\.(jpe?g|png|webp)$/i;
const isFemale = (file: string) => /(female|wanita|cewek|^f[_-])/i.test(file);

async function main() {
  const input = arg("input", "./eval/photos")!;
  const providerArg = arg("provider", "all")!;
  const names =
    providerArg === "all"
      ? PROVIDER_NAMES.filter(
          (n) => n !== "mock" && (!n.startsWith("openai-") || process.env.HEADSWAP_API_KEY),
        )
      : providerArg.split(",");
  const maleId = arg("male", "grand-rivera-male-01")!;
  const femaleId = arg("female", "dummy-female-01")!;
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const outDir = path.resolve(arg("out", `./eval/out/${stamp}`)!);

  const files = (await readdir(input)).filter((f) => IMAGE_EXT.test(f)).sort();
  if (files.length === 0) {
    console.error(`Tidak ada foto (jpg/png/webp) di ${input}`);
    process.exit(1);
  }
  await mkdir(path.join(outDir, "img"), { recursive: true });

  const templates: Record<string, LoadedTemplate> = {
    [maleId]: await loadTemplate(path.resolve("templates", maleId)),
    [femaleId]: await loadTemplate(path.resolve("templates", femaleId)),
  };
  const providers = names.map(getProvider);
  const detector = createHumanDetector();

  const photos: EvalRun["photos"] = [];
  const rows: EvalRow[] = [];

  for (const [i, file] of files.entries()) {
    const raw = await readFile(path.join(input, file));
    const base = `${String(i + 1).padStart(3, "0")}`;
    const thumbPath = `img/${base}-original.jpg`;
    const norm = await normalizePhoto(raw);
    await sharp(norm.buffer)
      .resize({ width: 480, withoutEnlargement: true })
      .jpeg({ quality: 80 })
      .toFile(path.join(outDir, thumbPath));
    photos.push({ file, thumb: thumbPath });

    const tplId = isFemale(file) ? femaleId : maleId;
    for (const provider of providers) {
      const r = await generateFromPhoto(raw, templates[tplId], { provider, detector });
      const row: EvalRow = {
        file,
        provider: provider.name,
        template: tplId,
        ok: r.ok,
        reason: r.ok ? "" : r.reason,
        duration_ms: r.durationMs,
        est_cost_usd: provider.estimatedCostUsd ?? null,
        story_path: "",
        dooh_path: "",
      };
      if (r.ok) {
        row.story_path = `img/${base}-${provider.name}-story.jpg`;
        row.dooh_path = `img/${base}-${provider.name}-dooh.jpg`;
        await writeFile(path.join(outDir, row.story_path), r.outputs.story.buffer);
        await writeFile(path.join(outDir, row.dooh_path), r.outputs.dooh.buffer);
      }
      rows.push(row);
      console.log(
        `${file} | ${provider.name} | ${row.ok ? "ok" + (r.ok && r.meta.drift !== undefined ? ` (drift ${r.meta.drift})` : "") : "GAGAL " + row.reason} | ${row.duration_ms} ms`,
      );
    }
  }

  const run: EvalRun = {
    generatedAt: new Date().toISOString(),
    photos,
    providers: providers.map((p) => p.name),
    rows,
  };
  await writeFile(path.join(outDir, "results.csv"), buildResultsCsv(rows));
  await writeFile(path.join(outDir, "contact-sheet.html"), buildContactSheetHtml(run));
  console.log(`\nSelesai. Buka: ${path.join(outDir, "contact-sheet.html")}`);
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
