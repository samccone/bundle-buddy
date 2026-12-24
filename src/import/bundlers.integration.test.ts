// @vitest-environment node
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import * as esbuild from "esbuild";
import { rolldown } from "rolldown";
import { bundleAnalyzerPlugin } from "rolldown/experimental";
import { rollup } from "rollup";
import { build as viteBuild } from "vite";
import { parseEsBuildMetadata, toEdges, toProcessedBundles } from "./esbuild";
import {
  parseRolldownAnalyzeData,
  toEdges as rolldownToEdges,
  toProcessedBundles as rolldownToProcessedBundles,
} from "./rolldown";
import { cleanGraph } from "./graph_process";
import { processImports } from "./process_imports";
import {
  mergeProcessedBundles,
  transformBundleFileNames,
} from "./process_sourcemaps";
import { statsToGraph } from "./stats_to_graph";
import { transform } from "../resolve/process";
import { findTrims } from "../resolve/trim";
import { Edge, GraphEdges, ProcessedBundle } from "../types";

function alignAndTransform(edges: GraphEdges, bundle: ProcessedBundle) {
  const graphFiles = Array.from(
    new Set(edges.flatMap((e) => (e.target ? [e.source, e.target] : [e.source])))
  );
  const trims = Object.keys(findTrims(Object.keys(bundle.files), graphFiles));
  const trim = (name: string) => {
    for (const t of trims) {
      if (name.startsWith(t)) return name.slice(t.length);
    }
    return name;
  };
  const alignedBundle = transformBundleFileNames(bundle, trim);
  const alignedEdges = edges.map((e) => ({
    source: trim(e.source),
    target: e.target != null ? trim(e.target) : e.target,
  }));
  return transform(
    alignedEdges,
    alignedBundle,
    Object.keys(alignedBundle.files)
  );
}

function writeFixtureApp(dir: string) {
  const pagesDir = path.join(dir, "src/pages");
  const utilsDir = path.join(dir, "src/utils");
  fs.mkdirSync(pagesDir, { recursive: true });
  fs.mkdirSync(utilsDir, { recursive: true });

  fs.writeFileSync(
    path.join(utilsDir, "shared.js"),
    [
      "export function formatCurrency(amount, currency = 'USD') {",
      "  const fixed = Number(amount).toFixed(2);",
      "  return `${currency} ${fixed}`;",
      "}",
      "export function clamp(val, min, max) {",
      "  return Math.min(max, Math.max(min, val));",
      "}",
      "export function unusedHelper(x) {",
      "  return x * x * x + 42;",
      "}",
      "",
    ].join("\n")
  );

  fs.writeFileSync(
    path.join(pagesDir, "entry-a.js"),
    [
      "import { formatCurrency } from '../utils/shared.js';",
      "export function renderA(price) {",
      "  return 'A:' + formatCurrency(price);",
      "}",
      "console.log(renderA(19.99));",
      "",
    ].join("\n")
  );

  fs.writeFileSync(
    path.join(pagesDir, "entry-b.js"),
    [
      "import { formatCurrency, clamp } from '../utils/shared.js';",
      "export function renderB(price) {",
      "  return 'B:' + formatCurrency(clamp(price, 0, 100));",
      "}",
      "console.log(renderB(150));",
      "",
    ].join("\n")
  );
}

describe("modern JS bundler integration suite", () => {
  let tmpDir: string;

  beforeAll(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "bundle-buddy-bundlers-"));
    writeFixtureApp(tmpDir);
  });

  afterAll(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("ingests real esbuild multi-entry metafile + sourcemaps with cross-bundle duplication and line coverage", async () => {
    const outDir = path.join(tmpDir, "dist-esbuild");
    const result = await esbuild.build({
      entryPoints: [
        path.join(tmpDir, "src/pages/entry-a.js"),
        path.join(tmpDir, "src/pages/entry-b.js"),
      ],
      outdir: outDir,
      bundle: true,
      minify: true,
      sourcemap: true,
      metafile: true,
      format: "esm",
    });

    // 1. Metafile path (unwrapping BuildResult { metafile })
    const metadata = parseEsBuildMetadata(result);
    const mergedMeta = mergeProcessedBundles(toProcessedBundles(metadata));
    const edges = toEdges(metadata);
    const analysis = transform(edges, mergedMeta, Object.keys(mergedMeta.files));

    expect(analysis.rollups.bundles?.length).toBeGreaterThanOrEqual(2);
    const dupShared = analysis.crossBundleDuplicates?.find((d) =>
      d.fileName.endsWith("shared.js")
    );
    expect(dupShared).toBeDefined();
    expect(dupShared!.bundles.length).toBe(2);
    expect(dupShared!.wastedBytes).toBeGreaterThan(0);

    // 2. Sourcemaps-only path on real esbuild .js.map files
    const mapFiles = fs
      .readdirSync(outDir)
      .filter((f) => f.endsWith(".map"));
    expect(mapFiles.length).toBe(2);

    const sourceMapContents: Record<string, string> = {};
    for (const file of mapFiles) {
      sourceMapContents[file] = fs.readFileSync(path.join(outDir, file), "utf8");
    }

    const smProcessed = await processImports({
      sourceMapContents,
      graphEdges: [],
    });
    expect(smProcessed.sourceMapProcessError).toBeUndefined();
    const smAnalysis = transform(
      [],
      smProcessed.processedSourcemap!,
      Object.keys(smProcessed.processedSourcemap!.files)
    );

    const smDup = smAnalysis.crossBundleDuplicates?.find((d) =>
      d.fileName.endsWith("shared.js")
    );
    expect(smDup).toBeDefined();
    expect(smDup!.wastedBytes).toBeGreaterThan(0);

    const sharedCoverageKey = Object.keys(smAnalysis.sourceCoverage ?? {}).find(
      (k) => k.endsWith("shared.js")
    );
    expect(sharedCoverageKey).toBeDefined();
    const cov = smAnalysis.sourceCoverage![sharedCoverageKey!];
    expect(cov.content).toContain("formatCurrency");
    expect(Object.keys(cov.bundleLines).length).toBe(2);
  });

  it("ingests real Rollup multi-bundle sourcemaps and buildEnd graph.json", async () => {
    const outDir = path.join(tmpDir, "dist-rollup");
    const allDeps: Edge[] = [];
    const sourceMapContents: Record<string, string> = {};

    for (const entry of ["entry-a.js", "entry-b.js"]) {
      const bundle = await rollup({
        input: path.join(tmpDir, "src/pages", entry),
        plugins: [
          {
            name: "bundle-buddy-graph",
            buildEnd() {
              for (const id of this.getModuleIds()) {
                const m = this.getModuleInfo(id);
                if (m != null && !m.isExternal) {
                  for (const target of m.importedIds) {
                    allDeps.push({ source: m.id, target });
                  }
                }
              }
            },
          },
        ],
      });

      const outFile = path.join(outDir, entry);
      await bundle.write({
        file: outFile,
        format: "esm",
        sourcemap: true,
      });
      await bundle.close();

      sourceMapContents[`${entry}.map`] = fs.readFileSync(
        `${outFile}.map`,
        "utf8"
      );
    }

    const processed = await processImports({
      sourceMapContents,
      graphEdges: JSON.stringify(allDeps),
      graphPreProcessFn: (g) => cleanGraph(g),
    });

    expect(processed.graphProcessError).toBeUndefined();
    expect(processed.sourceMapProcessError).toBeUndefined();
    expect(processed.processedGraph!.length).toBeGreaterThanOrEqual(2);

    const analysis = alignAndTransform(
      processed.processedGraph!,
      processed.processedSourcemap!
    );

    expect(analysis.rollups.bundles?.map((b) => b.name).sort()).toEqual([
      "entry-a.js.map",
      "entry-b.js.map",
    ]);
    expect(analysis.trimmedNetwork.edges.length).toBeGreaterThanOrEqual(2);
    const sharedNode = analysis.trimmedNetwork.nodes.find((n) =>
      n.id.endsWith("shared.js")
    );
    expect(sharedNode).toBeDefined();
    expect(sharedNode!.totalBytes).toBeGreaterThan(0);
    expect(sharedNode!.requiredBy.length).toBe(2);
    const dupShared = analysis.crossBundleDuplicates?.find((d) =>
      d.fileName.endsWith("shared.js")
    );
    expect(dupShared).toBeDefined();
    expect(dupShared!.wastedBytes).toBeGreaterThan(0);
    expect(
      Object.keys(analysis.sourceCoverage ?? {}).some((k) =>
        k.endsWith("shared.js")
      )
    ).toBe(true);
  });

  it("ingests real Vite 8 / Rolldown build sourcemaps and graph.json", async () => {
    const outDir = path.join(tmpDir, "dist-vite");
    const deps: Edge[] = [];

    await viteBuild({
      root: tmpDir,
      logLevel: "silent",
      plugins: [
        {
          name: "bundle-buddy-graph",
          apply: "build",
          buildEnd() {
            for (const id of this.getModuleIds()) {
              const m = this.getModuleInfo(id);
              if (m != null && !("isExternal" in m && m.isExternal)) {
                for (const target of m.importedIds) {
                  deps.push({ source: m.id, target });
                }
              }
            }
          },
        },
      ],
      build: {
        outDir,
        emptyOutDir: true,
        sourcemap: true,
        lib: {
          entry: {
            "entry-a": path.join(tmpDir, "src/pages/entry-a.js"),
            "entry-b": path.join(tmpDir, "src/pages/entry-b.js"),
          },
          formats: ["es"],
        },
      },
    });

    const mapFiles = fs
      .readdirSync(outDir)
      .filter((f) => f.endsWith(".map"));
    expect(mapFiles.length).toBeGreaterThanOrEqual(2);

    const sourceMapContents: Record<string, string> = {};
    for (const file of mapFiles) {
      sourceMapContents[file] = fs.readFileSync(path.join(outDir, file), "utf8");
    }

    const processed = await processImports({
      sourceMapContents,
      graphEdges: JSON.stringify(deps),
      graphPreProcessFn: (g) => cleanGraph(g),
    });

    expect(processed.graphProcessError).toBeUndefined();
    expect(processed.sourceMapProcessError).toBeUndefined();
    expect(processed.processedGraph!.length).toBeGreaterThanOrEqual(2);

    const analysis = alignAndTransform(
      processed.processedGraph!,
      processed.processedSourcemap!
    );

    expect(analysis.rollups.value).toBeGreaterThan(0);
    expect(analysis.rollups.bundles?.length).toBe(mapFiles.length);
    expect(analysis.trimmedNetwork.edges.length).toBeGreaterThanOrEqual(2);
    const sharedNode = analysis.trimmedNetwork.nodes.find((n) =>
      n.id.endsWith("shared.js")
    );
    expect(sharedNode).toBeDefined();
    expect(sharedNode!.totalBytes).toBeGreaterThan(0);
    expect(sharedNode!.requiredBy.length).toBe(2);
    expect(
      Object.keys(analysis.sourceCoverage ?? {}).some((k) =>
        k.endsWith("shared.js")
      )
    ).toBe(true);
  });

  it("ingests multi-chunk samples/rspack stats.json and 3 sourcemaps end-to-end", async () => {
    const rspackDir = path.resolve(process.cwd(), "samples/rspack");
    const statsJson = fs.readFileSync(path.join(rspackDir, "stats.json"), "utf8");
    const mapFiles = fs
      .readdirSync(rspackDir)
      .filter((f) => f.endsWith(".js.map"))
      .sort();
    expect(mapFiles.length).toBe(3);

    const sourceMapContents: Record<string, string> = {};
    for (const file of mapFiles) {
      sourceMapContents[file] = fs.readFileSync(
        path.join(rspackDir, file),
        "utf8"
      );
    }

    const processed = await processImports({
      sourceMapContents,
      graphEdges: statsJson,
      graphPreProcessFn: (g) => cleanGraph(statsToGraph(g)),
    });

    expect(processed.graphProcessError).toBeUndefined();
    expect(processed.sourceMapProcessError).toBeUndefined();

    const analysis = transform(
      processed.processedGraph!,
      processed.processedSourcemap!,
      Object.keys(processed.processedSourcemap!.files)
    );

    expect(analysis.rollups.bundles?.length).toBe(3);
    expect(analysis.rollups.value).toBeGreaterThan(0);
    expect(Object.keys(analysis.sourceCoverage ?? {}).length).toBeGreaterThan(0);
  });

  it("ingests real Rolldown 1.4 bundleAnalyzerPlugin JSON end-to-end", async () => {
    const outDir = path.join(tmpDir, "dist-rolldown");
    const bundle = await rolldown({
      input: {
        "entry-a": path.join(tmpDir, "src/pages/entry-a.js"),
        "entry-b": path.join(tmpDir, "src/pages/entry-b.js"),
      },
      plugins: [
        bundleAnalyzerPlugin({
          fileName: "analyze-data.json",
          format: "json",
        }),
      ],
    });
    await bundle.write({ dir: outDir, format: "esm" });
    await bundle.close();

    const raw = JSON.parse(
      fs.readFileSync(path.join(outDir, "analyze-data.json"), "utf8")
    );
    const data = parseRolldownAnalyzeData(raw);
    const edges = rolldownToEdges(data);
    const merged = mergeProcessedBundles(rolldownToProcessedBundles(data));
    const analysis = transform(edges, merged, Object.keys(merged.files));

    expect(analysis.rollups.bundles?.length).toBeGreaterThanOrEqual(2);
    expect(analysis.trimmedNetwork.edges.length).toBeGreaterThanOrEqual(2);
    const sharedNode = analysis.trimmedNetwork.nodes.find((n) =>
      n.id.endsWith("shared.js")
    );
    expect(sharedNode).toBeDefined();
    expect(sharedNode!.totalBytes).toBeGreaterThan(0);
    expect(sharedNode!.requiredBy.length).toBe(2);
  });

  const bunBin = (() => {
    for (const candidate of ["bun", path.join(os.homedir(), ".bun/bin/bun")]) {
      try {
        execFileSync(candidate, ["--version"], { stdio: "ignore" });
        return candidate;
      } catch {
        // try next candidate
      }
    }
    return null;
  })();

  it.skipIf(!bunBin)(
    "ingests real Bun build --metafile output with reconciled import graph and cross-bundle duplicates",
    () => {
      const outDir = path.join(tmpDir, "dist-bun");
      const metaPath = path.join(tmpDir, "bun-metafile.json");
      execFileSync(bunBin!, [
        "build",
        path.join(tmpDir, "src/pages/entry-a.js"),
        path.join(tmpDir, "src/pages/entry-b.js"),
        "--outdir",
        outDir,
        "--sourcemap=linked",
        `--metafile=${metaPath}`,
      ]);

      const raw = JSON.parse(fs.readFileSync(metaPath, "utf8"));
      const meta = parseEsBuildMetadata(raw);
      const merged = mergeProcessedBundles(toProcessedBundles(meta));
      const analysis = transform(
        toEdges(meta),
        merged,
        Object.keys(merged.files)
      );

      expect(analysis.rollups.bundles?.length).toBe(2);
      expect(analysis.trimmedNetwork.edges.length).toBeGreaterThanOrEqual(2);
      const sharedNode = analysis.trimmedNetwork.nodes.find((n) =>
        n.id.endsWith("shared.js")
      );
      expect(sharedNode).toBeDefined();
      expect(sharedNode!.totalBytes).toBeGreaterThan(0);
      expect(sharedNode!.requiredBy.length).toBe(2);

      const dupShared = analysis.crossBundleDuplicates?.find((d) =>
        d.fileName.endsWith("shared.js")
      );
      expect(dupShared).toBeDefined();
      expect(dupShared!.wastedBytes).toBeGreaterThan(0);
    }
  );
});
