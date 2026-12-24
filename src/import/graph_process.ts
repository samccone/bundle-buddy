import builtins from "./builtins";
import { findFirstIndex, findCommonPrefix } from "../import/prefix_cleaner";
import { Edge, GraphEdges } from "../types";

const prefixStrips = [
  // Rollup specific prefix added to add commonjs proxy nodes.
  "\u0000commonjs-proxy:",
  "commonjs-proxy:/",
  // Rollup specific prefix added to add commonjs external nodes.
  "\u0000commonjs-external:",
  // More rollup magic prefixing.
  "\u0000"
];

const ignoreNodes = new Set(
  [
    // Rollup specific magic module.
    "\u0000commonjsHelpers",
    "commonjsHelpers",
    "babelHelpers"
  ].concat(builtins)
);

function removedIgnoredFiles(nodes: string[]) {
  return nodes.filter(v => !ignoreNodes.has(v));
}

function getAllGraphFiles(graph: GraphEdges): string[] {
  const ret = new Set<string>();
  for (const { target, source } of graph) {
    if (target != null) {
      ret.add(target);
    }
    ret.add(source);
  }

  return Array.from(ret);
}

const EDGE_KEYS = ["source", "target"] as const;

export function cleanGraph(graph: unknown): GraphEdges {
  if (!Array.isArray(graph)) {
    throw new Error(
      "Expected graph JSON to be an array of { source, target } edges"
    );
  }

  const normalized: GraphEdges = [];
  for (const entry of graph) {
    if (
      typeof entry !== "object" ||
      entry === null ||
      typeof (entry as Record<string, unknown>).source !== "string" ||
      ((entry as Record<string, unknown>).target != null &&
        typeof (entry as Record<string, unknown>).target !== "string")
    ) {
      throw new Error(
        "Expected each graph entry to have a string source and optional string target"
      );
    }
    normalized.push({
      source: (entry as Edge).source,
      target: (entry as Edge).target,
    });
  }

  // Strip all magic prefixes
  for (const node of normalized) {
    for (const key of EDGE_KEYS) {
      if (node[key] == null) {
        continue;
      }

      for (const magicPrefix of prefixStrips) {
        if (node[key]!.startsWith(magicPrefix)) {
          if (node[key]!.length !== magicPrefix.length) {
            node[key] = node[key]!.slice(magicPrefix.length);
          }
        }
      }
    }
  }

  // Strip common prefixes
  const graphFiles = removedIgnoredFiles(getAllGraphFiles(normalized));
  const prefix = findCommonPrefix(removedIgnoredFiles(graphFiles)) || "";

  if (prefix.length) {
    for (const node of normalized) {
      for (const key of EDGE_KEYS) {
        if (node[key] != null) {
          if (node[key]!.startsWith(prefix)) {
            node[key] = node[key]!.slice(prefix.length);
          }
        }
      }
    }
  } else {
    // fallback to Strip up to first /
    const firstIndex = findFirstIndex(removedIgnoredFiles(graphFiles));
    if (firstIndex > 0) {
      for (const node of normalized) {
        for (const key of EDGE_KEYS) {
          if (node[key] != null) {
            if (node[key]![firstIndex] === "/") {
              node[key] = node[key]!.slice(firstIndex + 1);
            }
          }
        }
      }
    }
  }

  // Remove null nodes in graph
  const ret: GraphEdges = [];
  for (const node of normalized) {
    if (
      node.target !== node.source &&
      node.target != null &&
      node.source != null
    ) {
      ret.push(node);
    }
  }

  return ret;
}
