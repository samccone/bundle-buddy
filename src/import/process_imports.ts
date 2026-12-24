import {
  calculateSourcemapFileContents,
  mergeProcessedBundles,
} from "./process_sourcemaps";
import { GraphEdges, ProcessedBundle, SingleBundle, ImportProcess } from "../types";
import { ReportErrorUri } from "../report_error";

const WEBPACK_MAGIC_FILES = [
  // https://twitter.com/samccone/status/1137776153148583936
  "webpack/bootstrap",
];

export function removeWebpackMagicFiles(v: ProcessedBundle): ProcessedBundle {
  const files: ProcessedBundle["files"] = Object.create(null);
  let totalBytes = v.totalBytes;
  for (const k of Object.keys(v.files)) {
    if (!WEBPACK_MAGIC_FILES.some((suffix) => k.endsWith(suffix))) {
      files[k] = v.files[k];
    } else {
      totalBytes = Math.max(0, totalBytes - v.files[k].totalBytes);
    }
  }
  return {
    totalBytes,
    files: { ...files },
    ...(v.bundleNames ? { bundleNames: [...v.bundleNames] } : {}),
  };
}

// TODO(samccone) we will want to handle more error types.
function humanizeSourceMapImportError(e: Error) {
  return `importing source map: \n${e.toString()}`;
}

function humanizeGraphProcessError(e: Error) {
  return `importing graph contents: \n${e.toString()}`;
}

export async function processImports(opts: {
  sourceMapContents: { [filename: string]: string };
  graphEdges: GraphEdges | string;
  graphPreProcessFn?: (contents: any) => GraphEdges;
}): Promise<ImportProcess> {
  const ret: ImportProcess = {
    processedSourcemap: {
      files: {},
      totalBytes: 0,
    },
  };

  const processed: {
    [bundleName: string]: SingleBundle;
  } = Object.create(null);

  for (const bundleName of Object.keys(opts.sourceMapContents)) {
    if (ret.sourceMapProcessError != null) {
      break;
    }

    try {
      processed[bundleName] = calculateSourcemapFileContents(
        opts.sourceMapContents[bundleName]
      );
    } catch (e) {
      ret.sourceMapProcessError = new Error(
        humanizeSourceMapImportError(e instanceof Error ? e : new Error(String(e)))
      );
    }
  }

  if (ret.sourceMapProcessError == null) {
    ret.processedSourcemap = mergeProcessedBundles(processed);
  }

  try {
    if (typeof opts.graphEdges === "string") {
      let parsedNodes = JSON.parse(opts.graphEdges);

      if (opts.graphPreProcessFn != null) {
        parsedNodes = opts.graphPreProcessFn(parsedNodes);
      }

      ret.processedGraph = parsedNodes as GraphEdges;
    } else {
      ret.processedGraph = opts.graphEdges;
    }
  } catch (e) {
    ret.graphProcessError = new Error(
      humanizeGraphProcessError(e instanceof Error ? e : new Error(String(e)))
    );
  }

  return ret;
}

export function buildImportErrorReport(
  processed: ImportProcess,
  files: { graphFile: { name: string }; sourceMapFiles: File[] }
) {
  let importError = null;
  const reportUri = new ReportErrorUri();

  if (processed.graphProcessError != null) {
    importError = `${files.graphFile.name} ${processed.graphProcessError}\n`;
    reportUri.addError(files.graphFile.name, processed.graphProcessError);
  }

  if (processed.sourceMapProcessError != null) {
    if (importError == null) {
      importError = "";
    }

    const sourceMapNames = files.sourceMapFiles.map((f) => f.name).join(",");
    reportUri.addError(sourceMapNames, processed.sourceMapProcessError);
    importError += `${sourceMapNames}: ${processed.sourceMapProcessError}`;
  }

  return {
    importError,
    importErrorUri: reportUri.toUri(),
  };
}
