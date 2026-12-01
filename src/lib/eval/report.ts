export interface EvalRow {
  file: string;
  provider: string;
  template: string;
  ok: boolean;
  reason: string;
  duration_ms: number;
  est_cost_usd: number | null;
  /** Path relatif terhadap folder hasil, kosong kalau gagal */
  story_path: string;
  dooh_path: string;
}

export interface EvalRun {
  generatedAt: string;
  photos: { file: string; thumb: string }[];
  providers: string[];
  rows: EvalRow[];
}

function csvCell(v: string | number | boolean | null): string {
  const s = v === null ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** results.csv: kolom skor dikosongkan untuk diisi lewat contact sheet atau manual. */
export function buildResultsCsv(rows: EvalRow[]): string {
  const head = [
    "file",
    "provider",
    "template",
    "status",
    "reason",
    "duration_ms",
    "est_cost_usd",
    "layak",
    "alasan_tidak_layak",
  ];
  const lines = rows.map((r) =>
    [
      r.file,
      r.provider,
      r.template,
      r.ok ? "ok" : "fail",
      r.reason,
      r.duration_ms,
      r.est_cost_usd,
      "",
      "",
    ]
      .map(csvCell)
      .join(","),
  );
  return [head.join(","), ...lines].join("\n") + "\n";
}

export interface ProviderSummary {
  provider: string;
  total: number;
  generated: number;
  failed: number;
  layak: number;
  tidak: number;
  belumDinilai: number;
  /** Persen layak dari seluruh foto uji (gagal generate dihitung tidak layak) */
  pctLayak: number | null;
  avgDurationMs: number | null;
  costPer1000Usd: number | null;
}

/** Ringkasan per provider. `ratings` kunci: `${file}::${provider}` -> true (layak) / false (tidak). */
export function summarize(
  rows: EvalRow[],
  ratings: Record<string, boolean | undefined>,
): ProviderSummary[] {
  const providers = [...new Set(rows.map((r) => r.provider))];
  return providers.map((provider) => {
    const mine = rows.filter((r) => r.provider === provider);
    const generated = mine.filter((r) => r.ok);
    let layak = 0;
    let tidak = 0;
    for (const r of mine) {
      const v = r.ok ? ratings[`${r.file}::${provider}`] : false;
      if (v === true) layak++;
      else if (v === false) tidak++;
    }
    const rated = layak + tidak;
    const cost = mine.find((r) => r.est_cost_usd !== null)?.est_cost_usd ?? null;
    return {
      provider,
      total: mine.length,
      generated: generated.length,
      failed: mine.length - generated.length,
      layak,
      tidak,
      belumDinilai: mine.length - rated,
      pctLayak: mine.length && rated === mine.length ? (layak / mine.length) * 100 : null,
      avgDurationMs: generated.length
        ? generated.reduce((a, r) => a + r.duration_ms, 0) / generated.length
        : null,
      costPer1000Usd: cost === null ? null : cost * 1000,
    };
  });
}

/** Contact sheet HTML mandiri: foto asli | hasil per provider, form Layak/Tidak, ringkasan, export CSV. */
export function buildContactSheetHtml(run: EvalRun): string {
  const data = JSON.stringify(run).replace(/</g, "\\u003c");
  return `<!doctype html>
<html lang="id"><head><meta charset="utf-8"><title>Evaluasi head swap</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
body{font-family:system-ui,sans-serif;margin:16px;color:#111}
table{border-collapse:collapse;width:100%}th,td{border:1px solid #ddd;padding:8px;vertical-align:top}
th{background:#f5f5f5;position:sticky;top:0}
img{max-width:240px;max-height:320px;display:block;border-radius:4px}
.fail{color:#b00020;font-size:13px}.meta{font-size:12px;color:#555;margin:4px 0}
.ok{background:#e7f6ea}.no{background:#fdeaea}
button{padding:8px 14px;margin:4px 0}
#summary{margin:12px 0 20px}#summary td,#summary th{padding:6px 10px}
</style></head><body>
<h1>Evaluasi head swap</h1>
<p>Dibuat ${run.generatedAt}. Nilai tiap hasil: Layak atau Tidak. Penilaian tersimpan otomatis di browser ini.</p>
<button id="export">Export CSV penilaian</button> <button id="reset">Reset penilaian</button>
<h2>Ringkasan</h2><table id="summary"></table>
<h2>Hasil</h2><table id="grid"></table>
<script>
const RUN = ${data};
const KEY = "eval-ratings-" + RUN.generatedAt;
let ratings = JSON.parse(localStorage.getItem(KEY) || "{}");
const save = () => localStorage.setItem(KEY, JSON.stringify(ratings));
const k = (r) => r.file + "::" + r.provider;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));

function summarize() {
  const out = [];
  for (const p of RUN.providers) {
    const mine = RUN.rows.filter((r) => r.provider === p);
    const gen = mine.filter((r) => r.ok);
    let layak = 0, tidak = 0;
    for (const r of mine) {
      const v = r.ok ? (ratings[k(r)] && ratings[k(r)].layak) : false;
      if (v === true) layak++; else if (v === false) tidak++;
    }
    const rated = layak + tidak;
    const cost = (mine.find((r) => r.est_cost_usd !== null) || {}).est_cost_usd;
    out.push({ p, total: mine.length, gen: gen.length, failed: mine.length - gen.length, layak, tidak, belum: mine.length - rated,
      pct: rated === mine.length && mine.length ? (layak / mine.length * 100).toFixed(1) + "%" : "belum selesai",
      dur: gen.length ? Math.round(gen.reduce((a, r) => a + r.duration_ms, 0) / gen.length) + " ms" : "-",
      cost: cost == null ? "-" : "$" + (cost * 1000).toFixed(2) });
  }
  document.getElementById("summary").innerHTML =
    "<tr><th>Provider</th><th>Foto</th><th>Gagal generate</th><th>Layak</th><th>Tidak</th><th>Belum dinilai</th><th>% layak (gate 90%)</th><th>Rata-rata durasi</th><th>Biaya per 1000</th></tr>" +
    out.map((o) => "<tr><td>" + esc(o.p) + "</td><td>" + o.total + "</td><td>" + o.failed + "</td><td>" + o.layak + "</td><td>" + o.tidak + "</td><td>" + o.belum + "</td><td>" + o.pct + "</td><td>" + o.dur + "</td><td>" + o.cost + "</td></tr>").join("");
}

function render() {
  let h = "<tr><th>Foto asli</th>" + RUN.providers.map((p) => "<th>" + esc(p) + "</th>").join("") + "</tr>";
  for (const ph of RUN.photos) {
    h += "<tr><td><img src='" + esc(ph.thumb) + "' alt=''><div class='meta'>" + esc(ph.file) + "</div></td>";
    for (const p of RUN.providers) {
      const r = RUN.rows.find((x) => x.file === ph.file && x.provider === p);
      if (!r) { h += "<td>-</td>"; continue; }
      if (!r.ok) { h += "<td class='no'><div class='fail'>Gagal: " + esc(r.reason) + "</div><div class='meta'>" + r.duration_ms + " ms</div></td>"; continue; }
      const cur = ratings[k(r)] || {};
      const cls = cur.layak === true ? "ok" : cur.layak === false ? "no" : "";
      h += "<td class='" + cls + "'><a href='" + esc(r.dooh_path) + "' target='_blank'><img src='" + esc(r.story_path) + "' alt=''></a>" +
        "<div class='meta'>" + r.duration_ms + " ms</div>" +
        "<label><input type='radio' name='" + esc(k(r)) + "' value='1' " + (cur.layak === true ? "checked" : "") + "> Layak</label> " +
        "<label><input type='radio' name='" + esc(k(r)) + "' value='0' " + (cur.layak === false ? "checked" : "") + "> Tidak</label><br>" +
        "<input type='text' placeholder='Alasan (kalau tidak layak)' data-reason='" + esc(k(r)) + "' value='" + esc(cur.reason || "") + "' style='width:90%'></td>";
    }
    h += "</tr>";
  }
  document.getElementById("grid").innerHTML = h;
  summarize();
}

document.addEventListener("change", (e) => {
  const t = e.target;
  if (t.type === "radio") { ratings[t.name] = Object.assign({}, ratings[t.name], { layak: t.value === "1" }); save(); render(); }
});
document.addEventListener("input", (e) => {
  const t = e.target;
  if (t.dataset && t.dataset.reason) { ratings[t.dataset.reason] = Object.assign({}, ratings[t.dataset.reason], { reason: t.value }); save(); }
});
document.getElementById("reset").onclick = () => { if (confirm("Hapus semua penilaian?")) { ratings = {}; save(); render(); } };
document.getElementById("export").onclick = () => {
  const cell = (v) => { const s = v == null ? "" : String(v); return /[",\\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const lines = [["file","provider","template","status","reason","duration_ms","est_cost_usd","layak","alasan_tidak_layak"].join(",")];
  for (const r of RUN.rows) {
    const c = ratings[k(r)] || {};
    const layak = !r.ok ? "tidak" : c.layak === true ? "ya" : c.layak === false ? "tidak" : "";
    lines.push([r.file, r.provider, r.template, r.ok ? "ok" : "fail", r.reason, r.duration_ms, r.est_cost_usd, layak, c.reason || (r.ok ? "" : r.reason)].map(cell).join(","));
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([lines.join("\\n") + "\\n"], { type: "text/csv" }));
  a.download = "penilaian.csv"; a.click();
};
render();
</script></body></html>
`;
}
