import {
  TrimmedDataNode,
  Imported,
  ProcessedImportState,
  TreemapNode,
  GraphEdges,
  FlattendGraph,
  ProcessedBundle,
  BundledFile,
  BundleSummary,
  DuplicatedFile,
  SourceFileCoverage,
} from "../types";
import {
  requiredBy,
  calculateTransitiveRequires,
  edgesToGraph,
} from "../graph";
import {
  findDuplicateModules,
  splitBySemanticModulePath,
} from "./duplicateModules";

const EMPTY_NAME = "No Directory";
const EMPTY_EXTENSION = "No Extension";

export function getNodeModulePackage(filePath: string): string | null {
  const parts = splitBySemanticModulePath(filePath);
  const index = parts.indexOf("node_modules");
  if (index === -1 || index + 1 >= parts.length) {
    return null;
  }
  return `node_modules/${parts[index + 1]}`;
}

function nodesToTreeMap(data: ProcessedBundle): TreemapNode[] {
  const rel = [
    {
      parent: "",
      name: "rootNode",
    },
  ];

  const unique: { [hash: string]: Boolean } = {};

  Object.keys(data.files).forEach((d) => {
    const parents = d.split(/\/(?!\/)/).filter((d) => d);

    parents.forEach((p, i, array) => {
      const value = {
        name: array.slice(0, i + 1).join("/"),
        parent: array.slice(0, i).join("/") || "rootNode",
        totalBytes: 0,
      };

      if (i === array.length - 1) {
        value.totalBytes = data.files[d].totalBytes || 0;
      }

      const key = JSON.stringify(value);

      if (!unique[key]) {
        rel.push(value);
        unique[key] = true;
      }
    });
  });

  return rel;
}

function getRollups(files: { [fileName: string]: BundledFile }) {
  const summary: {
    value: number;
    fileTypes: {
      [type: string]: {
        name: string;
        totalBytes: number;
        pct?: number;
      };
    };
    directories: {
      [parent: string]: {
        name: string;
        totalBytes: number;
        pct?: number;
      };
    };
  } = {
    value: 0,
    fileTypes: Object.create(null),
    directories: Object.create(null),
  };

  Object.keys(files).forEach((key) => {
    summary.value += files[key].totalBytes;
    const index = key.lastIndexOf("/");
    const fileName = key.slice(index + 1).split(/\./g);

    const extension =
      fileName.length > 1
        ? fileName[fileName.length - 1].split("?")[0]
        : EMPTY_EXTENSION;

    const parentIndex = key.indexOf("/");
    const parent = parentIndex !== -1 ? key.slice(0, parentIndex) : EMPTY_NAME;

    if (summary.fileTypes[extension]) {
      summary.fileTypes[extension].totalBytes += files[key].totalBytes;
    } else {
      summary.fileTypes[extension] = {
        name: extension,
        totalBytes: files[key].totalBytes,
      };
    }

    if (summary.directories[parent]) {
      summary.directories[parent].totalBytes += files[key].totalBytes;
    } else {
      summary.directories[parent] = {
        name: parent,
        totalBytes: files[key].totalBytes,
      };
    }
  });

  const toPct = (bytes: number) =>
    summary.value === 0 ? 0 : bytes / summary.value;

  return {
    value: summary.value,
    fileTypes: Object.values(summary.fileTypes).map((d) => ({
      ...d,
      pct: toPct(d.totalBytes),
    })),
    directories: Object.values(summary.directories).map((d) => ({
      ...d,
      pct: toPct(d.totalBytes),
    })),
  };
}

function initializeNode(id: string, size: number = 0) {
  const index = id.indexOf("/");
  let directory = "";
  if (index !== -1) directory = id.slice(0, index);
  else directory = EMPTY_NAME;
  const text =
    (directory !== EMPTY_NAME && id.replace(directory + "/", "")) || id;

  const lastSlash = id.lastIndexOf("/");
  const fileName = id.slice(lastSlash !== -1 ? lastSlash + 1 : 0);

  return {
    id,
    totalBytes: size,
    text,
    fileName,
    directory,
    requiredBy: [],
    requires: [],
    transitiveRequiredBy: [],
    transitiveRequires: [],
    transitiveRequiresSize: 0,
  };
}

export function getTrimmedNetwork(
  graphEdges: GraphEdges,
  fileSizes: ProcessedBundle
) {
  const trimmedNodes: { [name: string]: TrimmedDataNode } = Object.create(null);
  const trimmedEdges: { [edgeKey: string]: Imported } = Object.create(null);

  for (const e of graphEdges) {
    if (typeof e.source !== "string" || !e.source) {
      continue;
    }
    if (getNodeModulePackage(e.source) !== null) {
      continue;
    }

    const fileName = e.source;
    trimmedNodes[fileName] ??= initializeNode(fileName, 0);

    if (typeof e.target !== "string" || !e.target) {
      continue;
    }
    const importedFileName = e.target;
    const importedShortedName =
      getNodeModulePackage(importedFileName) ?? importedFileName;
    const edgeKey = `${importedShortedName} -> ${fileName}`;
    trimmedEdges[edgeKey] ??= {
      fileName,
      imported: importedShortedName,
      importedFileNames: [],
    };
    if (importedFileName !== importedShortedName) {
      trimmedEdges[edgeKey].importedFileNames?.push(importedFileName);
    }
    trimmedNodes[importedShortedName] ??= initializeNode(
      importedShortedName,
      0
    );
  }

  const nodeBundles = new Map<string, Set<string>>();

  for (const [fileName, file] of Object.entries(fileSizes.files)) {
    const nodeId = getNodeModulePackage(fileName) ?? fileName;
    trimmedNodes[nodeId] ??= initializeNode(nodeId, 0);
    trimmedNodes[nodeId].totalBytes += file.totalBytes || 0;
    if (file.bundles) {
      let set = nodeBundles.get(nodeId);
      if (set == null) {
        set = new Set<string>();
        nodeBundles.set(nodeId, set);
      }
      for (const [bundleName, bytes] of Object.entries(file.bundles)) {
        if (bytes > 0) {
          set.add(bundleName);
        }
      }
    }
  }

  for (const [nodeId, set] of nodeBundles.entries()) {
    if (set.size > 0 && trimmedNodes[nodeId]) {
      trimmedNodes[nodeId].bundles = Array.from(set).sort();
    }
  }

  //Add requires / required by and transitive fields
  const counts: FlattendGraph = edgesToGraph(Object.values(trimmedEdges));
  const transitiveRequiredBy = requiredBy(counts);

  for (const fileName of Object.keys(counts)) {
    trimmedNodes[fileName].requiredBy = Array.from(counts[fileName].requiredBy);

    trimmedNodes[fileName].requires = Array.from(counts[fileName].requires);

    trimmedNodes[fileName].transitiveRequiredBy =
      transitiveRequiredBy[fileName].transitiveRequiredBy;

    const transitiveRequires = calculateTransitiveRequires(fileName, counts);

    trimmedNodes[fileName].transitiveRequires = Array.from(transitiveRequires);

    let transitiveRequiresSize = 0;

    for (const name of transitiveRequires) {
      transitiveRequiresSize += trimmedNodes[name].totalBytes;
    }

    trimmedNodes[fileName].transitiveRequiresSize = transitiveRequiresSize;
  }

  return {
    nodes: Object.values(trimmedNodes),
    edges: Object.values(trimmedEdges),
  };
}

export function extractSourceCoverage(files: {
  [fileName: string]: BundledFile;
}): { [fileName: string]: SourceFileCoverage } | undefined {
  let coverage: { [fileName: string]: SourceFileCoverage } | undefined;
  for (const fileName of Object.keys(files)) {
    const file = files[fileName];
    if (file.sourceContent != null) {
      coverage ??= Object.create(null);
      const bundleLines: { [bundleName: string]: number[] } = Object.create(null);
      if (file.bundleLines) {
        for (const bundleName of Object.keys(file.bundleLines)) {
          bundleLines[bundleName] = [...file.bundleLines[bundleName]];
        }
      }
      coverage![fileName] = {
        content: file.sourceContent,
        bundleLines: { ...bundleLines },
      };
    }
  }
  return coverage ? { ...coverage } : undefined;
}

export function computeBundleAnalysis(
  files: { [fileName: string]: BundledFile },
  knownBundleNames?: string[]
): {
  bundles?: BundleSummary[];
  crossBundleDuplicates?: DuplicatedFile[];
} {
  const bundleNames = new Set<string>(knownBundleNames ?? []);
  for (const file of Object.values(files)) {
    if (file.bundles) {
      for (const name of Object.keys(file.bundles)) {
        bundleNames.add(name);
      }
    }
  }

  if (bundleNames.size === 0) {
    return {};
  }

  const acc = new Map<
    string,
    {
      totalBytes: number;
      duplicateBytes: number;
      uniqueBytes: number;
      sharedWith: Set<string>;
      buckets: Map<number, number>;
    }
  >();

  for (const name of bundleNames) {
    acc.set(name, {
      totalBytes: 0,
      duplicateBytes: 0,
      uniqueBytes: 0,
      sharedWith: new Set<string>(),
      buckets: new Map<number, number>(),
    });
  }

  const crossBundleDuplicates: DuplicatedFile[] = [];
  const seenShareGroups = new Map<string, string[]>();

  for (const fileName of Object.keys(files)) {
    const file = files[fileName];
    if (!file.bundles) {
      continue;
    }
    const activeEntries: Array<[string, number]> = [];
    for (const bundleName of Object.keys(file.bundles)) {
      const bytes = file.bundles[bundleName];
      if (bytes > 0) {
        activeEntries.push([bundleName, bytes]);
      }
    }
    const bundleCount = activeEntries.length;
    if (bundleCount === 0) {
      continue;
    }

    for (const [bundleName, bytes] of activeEntries) {
      const entry = acc.get(bundleName)!;
      entry.totalBytes += bytes;
      if (bundleCount > 1) {
        entry.duplicateBytes += bytes;
      } else {
        entry.uniqueBytes += bytes;
      }
      entry.buckets.set(bundleCount, (entry.buckets.get(bundleCount) ?? 0) + bytes);
    }

    if (bundleCount > 1) {
      const groupNames = activeEntries.map(([name]) => name).sort();
      const groupKey = JSON.stringify(groupNames);
      if (!seenShareGroups.has(groupKey)) {
        seenShareGroups.set(groupKey, groupNames);
      }

      const sortedBundles = activeEntries
        .map(([name, bytes]) => ({ name, bytes }))
        .sort((a, b) => b.bytes - a.bytes || a.name.localeCompare(b.name));
      const totalBytes = sortedBundles.reduce((sum, b) => sum + b.bytes, 0);
      const wastedBytes = totalBytes - sortedBundles[0].bytes;
      crossBundleDuplicates.push({
        fileName,
        bundles: sortedBundles,
        totalBytes,
        wastedBytes,
      });
    }
  }

  for (const groupNames of seenShareGroups.values()) {
    for (const bundleName of groupNames) {
      const shared = acc.get(bundleName)!.sharedWith;
      if (shared.size === bundleNames.size - 1) {
        continue;
      }
      for (const otherName of groupNames) {
        if (otherName !== bundleName) {
          shared.add(otherName);
        }
      }
    }
  }

  const bundles: BundleSummary[] = Array.from(acc.entries())
    .map(([name, entry]) => ({
      name,
      totalBytes: entry.totalBytes,
      duplicateBytes: entry.duplicateBytes,
      uniqueBytes: entry.uniqueBytes,
      sharedWith: Array.from(entry.sharedWith).sort(),
      overlapBuckets: Array.from(entry.buckets.entries())
        .sort((a, b) => a[0] - b[0])
        .map(([bundleCount, bytes]) => ({ bundleCount, bytes })),
    }))
    .sort((a, b) => b.totalBytes - a.totalBytes || a.name.localeCompare(b.name));

  crossBundleDuplicates.sort(
    (a, b) =>
      b.wastedBytes - a.wastedBytes ||
      b.totalBytes - a.totalBytes ||
      a.fileName.localeCompare(b.fileName)
  );

  return {
    bundles,
    crossBundleDuplicates,
  };
}

export function transform(
  graphEdges: GraphEdges,
  processedSourceMap: ProcessedBundle,
  sourceMapFiles: string[]
): ProcessedImportState {
  const { bundles, crossBundleDuplicates } = computeBundleAnalysis(
    processedSourceMap.files,
    processedSourceMap.bundleNames
  );
  const sourceCoverage = extractSourceCoverage(processedSourceMap.files);

  const rollups = {
    ...getRollups(processedSourceMap.files),
    ...(bundles ? { bundles } : {}),
  };

  return {
    rollups,
    trimmedNetwork: getTrimmedNetwork(graphEdges, processedSourceMap),
    duplicateNodeModules: findDuplicateModules(sourceMapFiles),
    hierarchy: nodesToTreeMap(processedSourceMap),
    ...(crossBundleDuplicates ? { crossBundleDuplicates } : {}),
    ...(sourceCoverage ? { sourceCoverage } : {}),
  };
}
