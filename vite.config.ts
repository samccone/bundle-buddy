import fs from "node:fs";
import path from "node:path";
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import type { Plugin } from "vite";

const SAMPLE_DIRS = ["rspack", "rollup", "parcel", "esbuild"] as const;

// Vite dev serves /samples/* from the repo root directly; copy the 4 demo
// folders into build/samples/ on production builds (skipping 25MB webpack).
function copySamples(): Plugin {
  return {
    name: "copy-bundler-samples",
    writeBundle(options) {
      const outDir = options.dir ? path.resolve(options.dir) : path.resolve("build");
      for (const dir of SAMPLE_DIRS) {
        fs.cpSync(path.resolve("samples", dir), path.join(outDir, "samples", dir), {
          recursive: true,
          filter: (src) => !path.basename(src).startsWith("."),
        });
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), copySamples()],
  server: {
    port: 3000,
  },
  build: {
    outDir: "build",
    sourcemap: true,
  },
  test: {
    globals: true,
    environment: "jsdom",
    setupFiles: "./src/test-setup.ts",
  },
});
