import { ImportTypes, ProcessedImportState } from "../types";
import {
  parseEsBuildMetadata,
  toEdges,
  toProcessedBundles,
} from "./esbuild";
import { cleanGraph } from "./graph_process";
import { processImports, removeWebpackMagicFiles } from "./process_imports";
import { mergeProcessedBundles } from "./process_sourcemaps";
import { statsToGraph } from "./stats_to_graph";
import { resolveBundle } from "../resolve/Resolve";

export interface BundlerSample {
  id: ImportTypes;
  label: string;
  graph: string;
  sourceMaps: string[];
}

export const BUNDLER_SAMPLES: readonly BundlerSample[] = [
  {
    id: ImportTypes.RSPACK,
    label: "Rspack",
    graph: "samples/rspack/stats.json",
    sourceMaps: [
      "samples/rspack/106.992f654c.js.map",
      "samples/rspack/259.7591aa3e.js.map",
      "samples/rspack/main.40f59155.js.map",
    ],
  },
  {
    id: ImportTypes.ROLLUP,
    label: "Rollup",
    graph: "samples/rollup/graph.json",
    sourceMaps: ["samples/rollup/rollup.browser.js.map"],
  },
  {
    id: ImportTypes.PARCEL,
    label: "Parcel",
    graph: "samples/parcel/bundle-buddy.json",
    sourceMaps: ["samples/parcel/index.js.map"],
  },
  {
    id: ImportTypes.ESBUILD,
    label: "ESBuild",
    graph: "samples/esbuild/stats.json",
    sourceMaps: [],
  },
];

export function getBundlerSample(id: ImportTypes): BundlerSample | undefined {
  return BUNDLER_SAMPLES.find((s) => s.id === id);
}

async function fetchText(assetPath: string): Promise<string> {
  const res = await fetch(`/${assetPath}`);
  if (!res.ok) {
    throw new Error(`Failed to fetch /${assetPath} (HTTP ${res.status})`);
  }
  return res.text();
}

export async function loadBundlerSample(
  sample: BundlerSample
): Promise<ProcessedImportState> {
  const [graphText, sourceMapEntries] = await Promise.all([
    fetchText(sample.graph),
    Promise.all(
      sample.sourceMaps.map(
        async (p): Promise<[string, string]> => [p, await fetchText(p)]
      )
    ),
  ]);

  if (sample.id === ImportTypes.ESBUILD) {
    const metadata = parseEsBuildMetadata(JSON.parse(graphText));
    return resolveBundle(
      toEdges(metadata),
      mergeProcessedBundles(toProcessedBundles(metadata))
    );
  }

  const processed = await processImports({
    sourceMapContents: Object.fromEntries(sourceMapEntries),
    graphEdges: graphText,
    graphPreProcessFn:
      sample.id === ImportTypes.RSPACK
        ? (g) => cleanGraph(statsToGraph(g))
        : undefined,
  });

  if (processed.graphProcessError) {
    throw processed.graphProcessError;
  }
  if (processed.sourceMapProcessError) {
    throw processed.sourceMapProcessError;
  }
  if (!processed.processedGraph || !processed.processedSourcemap) {
    throw new Error(`Failed to process ${sample.label} sample`);
  }

  const processedSourcemap =
    sample.id === ImportTypes.RSPACK
      ? removeWebpackMagicFiles(processed.processedSourcemap)
      : processed.processedSourcemap;

  return resolveBundle(processed.processedGraph, processedSourcemap);
}
