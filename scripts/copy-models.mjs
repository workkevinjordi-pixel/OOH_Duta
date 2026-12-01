// Salin model deteksi wajah Human ke public/ supaya validasi foto di browser tidak butuh CDN.
import { cpSync, mkdirSync } from "node:fs";

mkdirSync("public/models", { recursive: true });
for (const f of ["blazeface.json", "blazeface.bin"]) {
  cpSync(`node_modules/@vladmandic/human/models/${f}`, `public/models/${f}`);
}
console.log("model wajah disalin ke public/models");
