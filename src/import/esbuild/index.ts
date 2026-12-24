import {
  EsBuildMetadata,
  GraphEdges,
  SingleBundle,
  SingleBundleFile,
} from "../../types";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNonNegativeFinite(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function isEsBuildInput(
  value: unknown
): value is EsBuildMetadata["inputs"][string] {
  if (!isRecord(value)) return false;
  if (!isNonNegativeFinite(value.bytes) || !Array.isArray(value.imports)) {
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
  if (!isNonNegativeFinite(value.bytes)) {
    return false;
  }
  if (value.inputs === undefined) {
    return true;
  }
  if (!isRecord(value.inputs)) {
    return false;
  }
  return Object.values(value.inputs).every(
    (entry) => isRecord(entry) && isNonNegativeFinite(entry.bytesInOutput)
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
 * Unwrap a programmatic esbuild/Bun BuildResult (`{ metafile }`, object or JSON string)
 * if present and validate shape.
 */
export function parseEsBuildMetadata(raw: unknown): EsBuildMetadata {
  let candidate: unknown = raw;
  if (
    isRecord(raw) &&
    !(isRecord(raw.inputs) && isRecord(raw.outputs)) &&
    "metafile" in raw
  ) {
    if (typeof raw.metafile === "string") {
      try {
        candidate = JSON.parse(raw.metafile);
      } catch {
        throw new Error(
          "Expected an esbuild metafile (compatible with esbuild/Bun --metafile) with inputs and outputs"
        );
      }
    } else if (isRecord(raw.metafile)) {
      candidate = raw.metafile;
    }
  }
  if (!isEsBuildMetadata(candidate)) {
    throw new Error(
      "Expected an esbuild metafile (compatible with esbuild/Bun --metafile) with inputs and outputs"
    );
  }
  return candidate;
}

function resolvePosixRelative(fromFile: string, relImport: string): string {
  const isAbsolute = fromFile.startsWith("/");
  const lastSlash = fromFile.lastIndexOf("/");
  const baseParts =
    lastSlash === -1 ? [] : fromFile.slice(0, lastSlash).split("/");
  const out: string[] = [];
  for (const part of [...baseParts, ...relImport.split("/")]) {
    if (part === "" || part === ".") continue;
    if (part === "..") {
      if (out.length > 0 && out[out.length - 1] !== "..") {
        out.pop();
      } else if (!isAbsolute) {
        out.push("..");
      }
    } else {
      out.push(part);
    }
  }
  return isAbsolute ? `/${out.join("/")}` : out.join("/");
}

function stripLeadingDotDot(p: string): string {
  let cur = p;
  while (cur.startsWith("../") || cur.startsWith("./")) {
    cur = cur.startsWith("../") ? cur.slice(3) : cur.slice(2);
  }
  return cur;
}

/**
 * Given an esbuild/Bun metafile convert it into edges, reconciling Bun's
 * relative or absolute import target paths against `metadata.inputs` keys.
 */
export function toEdges(metadata: EsBuildMetadata): GraphEdges {
  const inputKeys = Object.keys(metadata.inputs);
  const inputKeySet = new Set(inputKeys);
  // Map stripped suffix -> unique original input key (or null if two keys share the exact same stripped suffix).
  const byStripped = new Map<string, string | null>();
  for (const key of inputKeys) {
    const stripped = stripLeadingDotDot(key);
    if (stripped.length === 0) continue;
    byStripped.set(stripped, byStripped.has(stripped) ? null : key);
  }

  const absCache = new Map<string, string>();

  function reconcileTarget(sourceKey: string, importPath: string): string {
    if (inputKeySet.has(importPath)) {
      return importPath;
    }
    if (importPath.startsWith("./") || importPath.startsWith("../")) {
      const resolved = resolvePosixRelative(sourceKey, importPath);
      if (inputKeySet.has(resolved)) {
        return resolved;
      }
      if (sourceKey.startsWith("./") && inputKeySet.has(`./${resolved}`)) {
        return `./${resolved}`;
      }
    }
    if (importPath.startsWith("/")) {
      const cached = absCache.get(importPath);
      if (cached !== undefined) {
        return cached;
      }
      // Walk `/` positions left-to-right so the longest (most specific) suffix wins in O(depth).
      let resolved = importPath;
      let slashIdx = 0;
      while (slashIdx !== -1 && slashIdx < importPath.length - 1) {
        const suffix = importPath.slice(slashIdx + 1);
        if (byStripped.has(suffix)) {
          const match = byStripped.get(suffix);
          if (match != null) {
            resolved = match;
          }
          break;
        }
        slashIdx = importPath.indexOf("/", slashIdx + 1);
      }
      absCache.set(importPath, resolved);
      return resolved;
    }
    return importPath;
  }

  const ret: GraphEdges = [];

  for (const [file, val] of Object.entries(metadata.inputs)) {
    for (const { path } of val.imports) {
      ret.push({
        source: file,
        target: reconcileTarget(file, path),
      });
    }
  }

  return ret;
}

/**
 * Given an esbuild/Bun metafile convert it into a list of processed bundles.
 */
export function toProcessedBundles(
  metadata: EsBuildMetadata
): { [bundleName: string]: SingleBundle } {
  const ret: { [bundleName: string]: SingleBundle } = Object.create(null);

  for (const [bundleName, stats] of Object.entries(metadata.outputs)) {
    if (!stats.inputs || Object.keys(stats.inputs).length === 0) {
      continue;
    }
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
