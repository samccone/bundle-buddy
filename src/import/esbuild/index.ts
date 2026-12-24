import {
  EsBuildMetadata,
  GraphEdges,
  SingleBundle,
  SingleBundleFile,
} from "../../types";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isEsBuildInput(
  value: unknown
): value is EsBuildMetadata["inputs"][string] {
  if (!isRecord(value)) return false;
  if (typeof value.bytes !== "number" || !Array.isArray(value.imports)) {
    return false;
  }
  return value.imports.every(
    (imp) => isRecord(imp) && typeof imp.path === "string"
  );
}

function isEsBuildOutput(
  value: unknown
): value is EsBuildMetadata["outputs"][string] {
  if (!isRecord(value)) return false;
  if (typeof value.bytes !== "number" || !isRecord(value.inputs)) {
    return false;
  }
  return Object.values(value.inputs).every(
    (entry) => isRecord(entry) && typeof entry.bytesInOutput === "number"
  );
}

function isEsBuildMetadata(value: unknown): value is EsBuildMetadata {
  if (!isRecord(value)) return false;
  if (!isRecord(value.inputs) || !isRecord(value.outputs)) return false;
  return (
    Object.values(value.inputs).every(isEsBuildInput) &&
    Object.values(value.outputs).every(isEsBuildOutput)
  );
}

/**
 * Unwrap a programmatic esbuild BuildResult (`{ metafile }`) if present and validate shape.
 */
export function parseEsBuildMetadata(raw: unknown): EsBuildMetadata {
  const candidate =
    isRecord(raw) &&
    !("inputs" in raw) &&
    !("outputs" in raw) &&
    isRecord(raw.metafile)
      ? raw.metafile
      : raw;
  if (!isEsBuildMetadata(candidate)) {
    throw new Error(
      "Expected an esbuild metafile with inputs and outputs (run esbuild --metafile or pass result.metafile)"
    );
  }
  return candidate;
}

/**
 * Given an esbuild metafile file convert it into edges.
 * @param metadata esbuild metafile info.
 */
export function toEdges(metadata: EsBuildMetadata): GraphEdges {
  const ret: GraphEdges = [];

  for (const [file, val] of Object.entries(metadata.inputs)) {
    for (const { path } of val.imports) {
      ret.push({
        source: file,
        target: path,
      });
    }
  }

  return ret;
}

/**
 * Given an esbuild metafile convert it into a list of processed bundles.
 * @param metadata esbuild metafile info.
 */
export function toProcessedBundles(
  metadata: EsBuildMetadata
): { [bundleName: string]: SingleBundle } {
  const ret: { [bundleName: string]: SingleBundle } = Object.create(null);

  for (const [bundleName, stats] of Object.entries(metadata.outputs)) {
    const files: { [fileName: string]: SingleBundleFile } = Object.create(null);

    for (const [fileName, fileStats] of Object.entries(stats.inputs)) {
      files[fileName] = {
        totalBytes: fileStats.bytesInOutput,
      };
    }

    ret[bundleName] = {
      totalBytes: stats.bytes,
      files: { ...files },
    };
  }

  return { ...ret };
}
