export interface FlattendGraph {
  [target: string]: {
    requiredBy: Set<string>;
    requires: Set<string>;
  };
}

export interface Edge {
  // current file
  source: string;
  // imports the following
  target: string;
}

export interface Imported {
  // current file
  fileName: string;
  // imported the following
  imported: string;
  importedFileNames?: string[];
}

export type GraphEdges = Edge[];

export enum ImportTypes {
  VITE = "vite",
  ROLLDOWN = "rolldown",
  RSPACK = "rspack",
  BUN = "bun",
  ESBUILD = "esbuild",
  TURBOPACK = "turbopack",
  WEBPACK = "webpack",
  ROLLUP = "rollup",
  PARCEL = "parcel",
  SOURCEMAPS = "sourcemaps",
}

export interface TransformRule {
  stripPrefix: string;
  pattern: string;
  replacement: string;
}

export interface ImportResolveState {
  graphEdges: GraphEdges;
  processedSourceMap: ProcessedBundle;
  graphFileTransform?: TransformRule;
  bundledFilesTransform?: TransformRule;
}

export type SizeData = {
  id?: string;
  pct: number;
  name: string;
  totalBytes: number;
  color?: string;
};

export interface BundleSummary {
  name: string;
  totalBytes: number;
  duplicateBytes: number;
  uniqueBytes: number;
  sharedWith: string[];
  overlapBuckets: Array<{
    bundleCount: number;
    bytes: number;
  }>;
}

export interface DuplicatedFile {
  fileName: string;
  bundles: Array<{
    name: string;
    bytes: number;
  }>;
  totalBytes: number;
  wastedBytes: number;
}

export interface SourceFileCoverage {
  content: string;
  bundleLines: { [bundleName: string]: number[] };
}

export interface ProcessedImportState {
  trimmedNetwork: TrimmedNetwork;
  hierarchy: TreemapNode[];
  rollups: {
    value: number;
    fileTypes: SizeData[];
    directories: SizeData[];
    bundles?: BundleSummary[];
  };
  duplicateNodeModules: Array<{
    key: string;
    value: string[];
  }>;
  crossBundleDuplicates?: DuplicatedFile[];
  sourceCoverage?: { [fileName: string]: SourceFileCoverage };
}

export interface TreemapNode {
  parent: string;
  name: string;
  totalBytes?: number;
}

export interface ImportProps {
  graphFileName: string;
  importType: ImportTypes;
}

export interface ResolveProps {
  graphEdges: GraphEdges;
  processedBundle: ProcessedBundle;
  graphFileTransform?: TransformRule;
  sourceMapFileTransform?: TransformRule;
}

export interface TrimmedNetwork {
  nodes: TrimmedDataNode[];
  edges: Imported[];
}

export interface TrimmedDataNode {
  id: string;
  totalBytes: number;
  directory: string;
  fileName: string;
  text: string;
  requiredBy: string[];
  requires: string[];
  transitiveRequiredBy: string[];
  transitiveRequires: string[];
  transitiveRequiresSize: number;
  bundles?: string[];
}

export interface ImportState {
  sourceMapFiles?: File[];
  graphFile?: File;
  importError?: string | null;
  importErrorUri?: string | null;
  loadingSample?: boolean;
}

export interface SingleBundleFile {
  totalBytes: number;
  sourceContent?: string;
  mappedLines?: number[];
}

export interface SingleBundle {
  files: { [fileName: string]: SingleBundleFile };
  totalBytes: number;
}

export interface BundledFile {
  totalBytes: number;
  bundles?: { [bundleName: string]: number };
  sourceContent?: string;
  bundleLines?: { [bundleName: string]: number[] };
}

export type BundledFiles = { [fileName: string]: BundledFile };

export interface ProcessedBundle {
  files: BundledFiles;
  totalBytes: number;
  bundleNames?: string[];
}

export interface ImportProcess {
  processedSourcemap?: ProcessedBundle;
  processedGraph?: GraphEdges;
  sourceMapProcessError?: Error;
  graphProcessError?: Error;
}

/**
 * Stats exported from esbuild when passed the --metafile flag
 */
export interface EsBuildMetadata {
  inputs: {
    [path: string]: {
      bytes: number;
      imports: {
        path: string;
      }[];
    };
  };
  outputs: {
    [path: string]: {
      bytes: number;
      inputs?: {
        [path: string]: {
          bytesInOutput: number;
        };
      };
    };
  };
}

/**
 * JSON emitted by Rolldown's built-in `bundleAnalyzerPlugin({ format: "json" })`.
 */
export interface RolldownAnalyzeData {
  meta?: {
    bundler?: string;
    version?: string;
  };
  chunks: Array<{
    id?: string;
    name: string;
    size: number;
    type?: string;
    moduleIndices: number[];
  }>;
  modules: Array<{
    id?: string;
    path: string;
    size: number;
    importers?: number[];
  }>;
}
