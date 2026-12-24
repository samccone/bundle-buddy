import {
  GraphEdges,
  RolldownAnalyzeData,
  SingleBundle,
  SingleBundleFile,
} from "../../types";
import { findCommonDirectoryPrefix } from "../prefix_cleaner";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNonNegativeFinite(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function isRolldownModule(
  value: unknown
): value is RolldownAnalyzeData["modules"][number] {
  if (!isRecord(value)) return false;
  if (typeof value.path !== "string" || !isNonNegativeFinite(value.size)) {
    return false;
  }
  if (
    value.importers !== undefined &&
    (!Array.isArray(value.importers) ||
      !value.importers.every(
        (idx) => typeof idx === "number" && Number.isInteger(idx) && idx >= 0
      ))
  ) {
    return false;
  }
  return true;
}

function isRolldownChunk(
  value: unknown
): value is RolldownAnalyzeData["chunks"][number] {
  if (!isRecord(value)) return false;
  if (typeof value.name !== "string" || !isNonNegativeFinite(value.size)) {
    return false;
  }
  if (
    !Array.isArray(value.moduleIndices) ||
    !value.moduleIndices.every(
      (idx) => typeof idx === "number" && Number.isInteger(idx) && idx >= 0
    )
  ) {
    return false;
  }
  return true;
}

/**
 * Validate JSON emitted by Rolldown's `bundleAnalyzerPlugin({ format: "json" })`.
 */
export function parseRolldownAnalyzeData(raw: unknown): RolldownAnalyzeData {
  if (
    !isRecord(raw) ||
    !Array.isArray(raw.chunks) ||
    !Array.isArray(raw.modules) ||
    !raw.chunks.every(isRolldownChunk) ||
    !raw.modules.every(isRolldownModule)
  ) {
    throw new Error(
      "Expected Rolldown bundleAnalyzerPlugin JSON with chunks and modules arrays"
    );
  }
  return raw as unknown as RolldownAnalyzeData;
}

function isVirtualPath(p: string): boolean {
  return (
    p.startsWith("\u0000") ||
    p.startsWith("\\0") ||
    p.startsWith("virtual:") ||
    p.startsWith("rolldown:")
  );
}

function stripVirtualPrefix(p: string): string {
  if (p.startsWith("\u0000") && p.length > 1) return p.slice(1);
  if (p.startsWith("\\0") && p.length > 2) return p.slice(2);
  return p;
}

function normalizeModulePaths(data: RolldownAnalyzeData): string[] {
  const realPaths: string[] = [];
  const cleaned = data.modules.map((m) => {
    const virtual = isVirtualPath(m.path);
    const stripped = stripVirtualPrefix(m.path);
    if (!virtual) {
      realPaths.push(stripped);
    }
    return stripped;
  });

  const prefix = findCommonDirectoryPrefix(realPaths);
  if (prefix.length === 0) {
    return cleaned;
  }
  return cleaned.map((p) =>
    p.length > prefix.length && p.startsWith(prefix) ? p.slice(prefix.length) : p
  );
}

export function toEdges(data: RolldownAnalyzeData): GraphEdges {
  const paths = normalizeModulePaths(data);
  const edges: GraphEdges = [];
  const seen = new Set<string>();

  for (let targetIdx = 0; targetIdx < data.modules.length; targetIdx++) {
    const mod = data.modules[targetIdx];
    const targetPath = paths[targetIdx];
    if (!mod.importers) continue;

    for (const importerIdx of mod.importers) {
      if (importerIdx < 0 || importerIdx >= paths.length) continue;
      if (importerIdx === targetIdx) continue;
      const sourcePath = paths[importerIdx];
      if (sourcePath === targetPath) continue;
      const key = `${sourcePath}\0${targetPath}`;
      if (!seen.has(key)) {
        seen.add(key);
        edges.push({ source: sourcePath, target: targetPath });
      }
    }
  }

  return edges;
}

export function toProcessedBundles(
  data: RolldownAnalyzeData
): { [chunkName: string]: SingleBundle } {
  const paths = normalizeModulePaths(data);
  const ret: { [chunkName: string]: SingleBundle } = Object.create(null);

  for (const chunk of data.chunks) {
    const files: { [fileName: string]: SingleBundleFile } = Object.create(null);
    let attributedBytes = 0;
    let fileCount = 0;

    for (const modIdx of new Set(chunk.moduleIndices)) {
      if (modIdx < 0 || modIdx >= data.modules.length) continue;
      const mod = data.modules[modIdx];
      const modPath = paths[modIdx];
      const bytes = Number.isFinite(mod.size) ? Math.max(0, mod.size) : 0;
      const existing = files[modPath];
      files[modPath] = { totalBytes: (existing?.totalBytes ?? 0) + bytes };
      attributedBytes += bytes;
      fileCount++;
    }

    if (fileCount === 0) {
      continue;
    }

    let key = chunk.name;
    let suffix = 2;
    while (key in ret) {
      key = `${chunk.name} (${suffix++})`;
    }

    ret[key] = {
      totalBytes:
        Number.isFinite(chunk.size) && chunk.size > 0
          ? chunk.size
          : attributedBytes,
      files: { ...files },
    };
  }

  return { ...ret };
}
