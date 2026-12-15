import { ProcessedBundle, BundledFiles } from "../types";
import { AnyMap, eachMapping } from "@jridgewell/trace-mapping";

/**
 * Calculates the total size of the processed sourcemap's contents.
 * @param processedSourceMap
 */
export function getTotalSize(processedSourceMap: BundledFiles): number {
  return Object.values(processedSourceMap).reduce(
    (sum, file) => sum + file.totalBytes,
    0
  );
}

/**
 * Calculate the size of the sourcemap file contents.
 * @param contents The string sourcemap contents.
 */
export function calculateSourcemapFileContents(
  contents: string
): ProcessedBundle {
  const map = new AnyMap(contents.replace(/^\)]}'[^\n]*\n/, ""));
  const files: BundledFiles = {};
  let totalBytes = 0;
  let prevSource: string | null = null;
  let prevLine = 0;
  let prevCol = 0;

  function flush(nextLine: number, nextCol: number) {
    if (prevSource == null) {
      return;
    }
    const entry = (files[prevSource] ??= { totalBytes: 0 });
    // Without the generated file we only know the last mapping on a line spans at least 1 char.
    const delta = nextLine === prevLine ? nextCol - prevCol : 1;
    entry.totalBytes += delta;
    totalBytes += delta;
  }

  eachMapping(map, (m) => {
    flush(m.generatedLine, m.generatedColumn);
    prevSource = m.source;
    prevLine = m.generatedLine;
    prevCol = m.generatedColumn;
  });
  flush(0, 0);

  return { files, totalBytes };
}

export function mergeProcessedBundles(processed: {
  [bundlename: string]: ProcessedBundle;
}): ProcessedBundle {
  const ret: ProcessedBundle = {
    files: {},
    totalBytes: Object.values(processed).reduce(
      (sum, bundle) => sum + bundle.totalBytes,
      0
    ),
  };

  for (const bundleName of Object.keys(processed)) {
    for (const filename of Object.keys(processed[bundleName].files)) {
      if (
        ret.files[filename] == null ||
        ret.files[filename].totalBytes <
          processed[bundleName].files[filename].totalBytes
      ) {
        ret.files[filename] = processed[bundleName].files[filename];
      }
    }
  }

  return ret;
}
