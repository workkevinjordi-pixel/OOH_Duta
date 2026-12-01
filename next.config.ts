import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  serverExternalPackages: ["sharp", "@vladmandic/human"],
  // File yang dibaca lewat path saat runtime harus ikut ter-bundle di serverless
  outputFileTracingIncludes: {
    "/api/submissions": [
      "./templates/**",
      "./node_modules/@vladmandic/human/models/blazeface.*",
      "./node_modules/@vladmandic/human/dist/human.node-wasm.js",
      // human.node-wasm.js dimuat lewat path file, jadi dependensinya tidak ikut terlacak otomatis
      "./node_modules/@tensorflow/**",
    ],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
