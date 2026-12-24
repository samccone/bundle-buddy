import {
  ProcessedBundle,
  BundledFiles,
  BundledFile,
  SingleBundle,
  SingleBundleFile,
} from "../types";
import { AnyMap, eachMapping } from "@jridgewell/trace-mapping";

function extractContentMap(map: {
  resolvedSources?: readonly (string | null)[];
  sourcesContent?: readonly (string | null)[] | null;
}): Map<string, string> {
  const contentBySource = new Map<string, string>();
  const { resolvedSources, sourcesContent } = map;
  if (!Array.isArray(sourcesContent) || !Array.isArray(resolvedSources)) {
    return contentBySource;
  }
  const len = Math.min(resolvedSources.length, sourcesContent.length);
  for (let i = 0; i < len; i++) {
    const source = resolvedSources[i];
    const content = sourcesContent[i];
    if (source != null && typeof content === "string") {
      contentBySource.set(source, content);
    }
  }
  return contentBySource;
}

/**
 * Calculate the size of the sourcemap file contents.
 * @param contents The string sourcemap contents.
 */
export function calculateSourcemapFileContents(contents: string): SingleBundle {
  const map = new AnyMap(contents.replace(/^\)]}'[^\n]*\n/, ""));
  const contentBySource = extractContentMap(map);
  const trackLines = contentBySource.size > 0;
  const files: { [fileName: string]: SingleBundleFile } = Object.create(null);
  const linesBySource = trackLines ? new Map<string, Set<number>>() : null;
  let totalBytes = 0;
  let prevSource: string | null = null;
  let prevLine = 0;
  let prevCol = 0;
  let prevOriginalLine: number | null = null;

  function flush(nextLine: number, nextCol: number) {
    if (prevSource == null) {
      return;
    }
    const entry = (files[prevSource] ??= { totalBytes: 0 });
    // Without the generated file we only know the last mapping on a line spans at least 1 char.
    const delta = nextLine === prevLine ? nextCol - prevCol : 1;
    entry.totalBytes += delta;
    totalBytes += delta;
    if (
      linesBySource != null &&
      delta > 0 &&
      prevOriginalLine != null &&
      prevOriginalLine > 0 &&
      contentBySource.has(prevSource)
    ) {
      let lineSet = linesBySource.get(prevSource);
      if (lineSet == null) {
        lineSet = new Set<number>();
        linesBySource.set(prevSource, lineSet);
      }
      lineSet.add(prevOriginalLine);
    }
  }

  eachMapping(map, (m) => {
    flush(m.generatedLine, m.generatedColumn);
    prevSource = m.source;
    prevLine = m.generatedLine;
    prevCol = m.generatedColumn;
    prevOriginalLine = m.originalLine;
  });
  flush(0, 0);

  const normalizedFiles: { [fileName: string]: SingleBundleFile } =
    Object.create(null);
  for (const source of Object.keys(files)) {
    const entry: SingleBundleFile = { totalBytes: files[source].totalBytes };
    const content = contentBySource.get(source);
    if (content != null) {
      entry.sourceContent = content;
      const lineSet = linesBySource?.get(source);
      if (lineSet && lineSet.size > 0) {
        entry.mappedLines = Array.from(lineSet).sort((a, b) => a - b);
      }
    }
    normalizedFiles[source] = entry;
  }

  return { files: { ...normalizedFiles }, totalBytes };
}

export function mergeProcessedBundles(processed: {
  [bundlename: string]: SingleBundle;
}): ProcessedBundle {
  const bundleNames = Object.keys(processed);
  let totalBytes = 0;
  const filesByKey: BundledFiles = Object.create(null);

  for (const bundleName of bundleNames) {
    const bundle = processed[bundleName];
    totalBytes += bundle.totalBytes;

    for (const filename of Object.keys(bundle.files)) {
      const file = bundle.files[filename];
      let target = filesByKey[filename];
      if (target == null) {
        target = {
          totalBytes: 0,
          bundles: Object.create(null),
        };
        filesByKey[filename] = target;
      }

      target.totalBytes += file.totalBytes;
      target.bundles![bundleName] =
        (target.bundles![bundleName] ?? 0) + file.totalBytes;

      if (target.sourceContent == null && file.sourceContent != null) {
        target.sourceContent = file.sourceContent;
      }
      if (
        file.mappedLines &&
        file.mappedLines.length > 0 &&
        (target.sourceContent == null ||
          file.sourceContent == null ||
          target.sourceContent === file.sourceContent)
      ) {
        target.bundleLines ??= Object.create(null);
        target.bundleLines![bundleName] = [...file.mappedLines];
      }
    }
  }

  const materialized: BundledFiles = Object.create(null);
  for (const filename of Object.keys(filesByKey)) {
    const entry = filesByKey[filename];
    const cleanEntry: BundledFile = {
      totalBytes: entry.totalBytes,
      bundles: { ...entry.bundles },
    };
    if (entry.sourceContent != null) {
      cleanEntry.sourceContent = entry.sourceContent;
    }
    if (entry.bundleLines != null) {
      cleanEntry.bundleLines = { ...entry.bundleLines };
    }
    materialized[filename] = cleanEntry;
  }

  return {
    files: { ...materialized },
    totalBytes,
    ...(bundleNames.length > 0 ? { bundleNames } : {}),
  };
}

/**
 * Transform source file names in a ProcessedBundle, safely merging entries
 * whose transformed paths collide without prototype-key hazards.
 */
export function transformBundleFileNames(
  sourcemap: ProcessedBundle,
  transformName: (name: string) => string
): ProcessedBundle {
  const acc: {
    [name: string]: {
      totalBytes: number;
      bundles?: { [bundleName: string]: number };
      sourceContent?: string;
      bundleLines?: { [bundleName: string]: Set<number> };
    };
  } = Object.create(null);

  for (const fileName of Object.keys(sourcemap.files)) {
    const nextName = transformName(fileName);
    const incoming = sourcemap.files[fileName];
    const existing = acc[nextName];

    if (existing == null) {
      const entry: (typeof acc)[string] = {
        totalBytes: incoming.totalBytes,
      };
      if (incoming.bundles) {
        entry.bundles = Object.assign(Object.create(null), incoming.bundles);
      }
      if (incoming.sourceContent != null) {
        entry.sourceContent = incoming.sourceContent;
      }
      if (incoming.bundleLines) {
        const linesMap: { [bundleName: string]: Set<number> } =
          Object.create(null);
        for (const bundleName of Object.keys(incoming.bundleLines)) {
          linesMap[bundleName] = new Set(incoming.bundleLines[bundleName]);
        }
        entry.bundleLines = linesMap;
      }
      acc[nextName] = entry;
      continue;
    }

    existing.totalBytes += incoming.totalBytes;

    if (incoming.bundles) {
      existing.bundles ??= Object.create(null);
      for (const bundleName of Object.keys(incoming.bundles)) {
        existing.bundles![bundleName] =
          (existing.bundles![bundleName] ?? 0) + incoming.bundles[bundleName];
      }
    }

    const canMergeLines =
      existing.sourceContent == null ||
      incoming.sourceContent == null ||
      existing.sourceContent === incoming.sourceContent;

    if (existing.sourceContent == null && incoming.sourceContent != null) {
      existing.sourceContent = incoming.sourceContent;
    }

    if (canMergeLines && incoming.bundleLines) {
      existing.bundleLines ??= Object.create(null);
      for (const bundleName of Object.keys(incoming.bundleLines)) {
        const set = (existing.bundleLines![bundleName] ??= new Set<number>());
        for (const line of incoming.bundleLines[bundleName]) {
          set.add(line);
        }
      }
    }
  }

  const materialized: BundledFiles = Object.create(null);
  for (const name of Object.keys(acc)) {
    const entry = acc[name];
    const clean: BundledFile = { totalBytes: entry.totalBytes };
    if (entry.bundles) {
      clean.bundles = { ...entry.bundles };
    }
    if (entry.sourceContent != null) {
      clean.sourceContent = entry.sourceContent;
    }
    if (entry.bundleLines) {
      const linesObj: { [bundleName: string]: number[] } = Object.create(null);
      for (const bundleName of Object.keys(entry.bundleLines)) {
        linesObj[bundleName] = Array.from(entry.bundleLines[bundleName]).sort(
          (a, b) => a - b
        );
      }
      clean.bundleLines = { ...linesObj };
    }
    materialized[name] = clean;
  }

  return {
    files: { ...materialized },
    totalBytes: sourcemap.totalBytes,
    ...(sourcemap.bundleNames ? { bundleNames: [...sourcemap.bundleNames] } : {}),
  };
}
