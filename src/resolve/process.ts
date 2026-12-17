import {
  TrimmedDataNode,
  Imported,
  ProcessedImportState,
  TreemapNode,
  GraphEdges,
  FlattendGraph,
  ProcessedBundle,
  BundledFile,
  // TrimmedNetwork,
  // BundleNetworkCount,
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

function getNodeModulePackage(filePath: string): string | null {
  const parts = splitBySemanticModulePath(filePath);
  const index = parts.indexOf("node_modules");
  if (index === -1 || index + 1 >= parts.length) {
    return null;
  }
  return `node_modules/${parts[index + 1]}`;
}

function values<V>(entity: { [k: string]: V }): V[] {
  const ret: V[] = [];
  for (const o of Object.keys(entity)) {
    ret.push(entity[o]);
  }

  return ret;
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

// noopener noreferrer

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
    fileTypes: {},
    directories: {},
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
    fileTypes: values(summary.fileTypes).map((d) => ({
      ...d,
      pct: toPct(d.totalBytes),
    })),
    directories: values(summary.directories).map((d) => ({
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
  const trimmedNodes: { [name: string]: TrimmedDataNode } = {};
  const trimmedEdges: { [edgeKey: string]: Imported } = {};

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

  for (const [fileName, file] of Object.entries(fileSizes.files)) {
    const nodeId = getNodeModulePackage(fileName) ?? fileName;
    trimmedNodes[nodeId] ??= initializeNode(nodeId, 0);
    trimmedNodes[nodeId].totalBytes += file.totalBytes || 0;
  }

  //Add requires / required by and transitive fields
  const counts: FlattendGraph = edgesToGraph(values(trimmedEdges));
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

  const trimmedNetwork = {
    nodes: values(trimmedNodes),
    edges: values(trimmedEdges),
  };

  trimmedNetwork.nodes.forEach((d) => {
    const index = d.id.indexOf("/");
    if (index !== -1) d.directory = d.id.slice(0, index);
    else d.directory = EMPTY_NAME;
    d.text =
      (d.directory !== EMPTY_NAME && d.id.replace(d.directory + "/", "")) ||
      d.id;

    const lastSlash = d.id.lastIndexOf("/");
    d.fileName = d.id.slice(lastSlash !== -1 ? lastSlash + 1 : 0);
  });

  return trimmedNetwork;
}

export function transform(
  graphEdges: GraphEdges,
  processedSourceMap: ProcessedBundle,
  sourceMapFiles: string[]
): ProcessedImportState {
  return {
    rollups: getRollups(processedSourceMap.files),
    trimmedNetwork: getTrimmedNetwork(graphEdges, processedSourceMap),
    duplicateNodeModules: findDuplicateModules(sourceMapFiles),
    hierarchy: nodesToTreeMap(processedSourceMap),
  };
}
