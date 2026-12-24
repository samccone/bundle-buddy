import React, { useMemo } from "react";
import { TrimmedDataNode } from "../types";

type Props = {
  selected: string;
  nodes: TrimmedDataNode[];
  onSelect: (id: string) => void;
};

const MAX_CHAINS = 8;
const MAX_DEPTH = 15;
const MAX_EXPANSIONS = 3000;

/**
 * Find shortest import chains from root entrypoints (nodes with requiredBy.length === 0)
 * to `targetId` using bounded BFS along reverse (`requiredBy`) edges.
 */
export function findImportChains(
  nodes: TrimmedDataNode[],
  targetId: string,
  maxChains = MAX_CHAINS,
  maxDepth = MAX_DEPTH
): string[][] {
  const byId = new Map<string, TrimmedDataNode>();
  for (const n of nodes) {
    byId.set(n.id, n);
  }
  const target = byId.get(targetId);
  if (!target || target.requiredBy.length === 0) {
    return [];
  }

  const chains: string[][] = [];
  const visitCount = new Map<string, number>([[targetId, 1]]);
  // Queue entries store path from target backwards toward an entrypoint (maxDepth hops = maxDepth + 1 nodes).
  const queue: Array<string[] | undefined> = [[targetId]];
  let head = 0;
  let expansions = 0;

  while (
    head < queue.length &&
    chains.length < maxChains &&
    expansions < MAX_EXPANSIONS
  ) {
    const revPath = queue[head]!;
    queue[head] = undefined;
    head++;
    expansions++;

    const current = byId.get(revPath[revPath.length - 1]);
    if (!current) {
      continue;
    }

    const parents = Array.from(new Set(current.requiredBy)).sort();
    for (const parentId of parents) {
      if (revPath.includes(parentId)) {
        continue;
      }
      const nextRev = [...revPath, parentId];
      const parentNode = byId.get(parentId);
      if (!parentNode || parentNode.requiredBy.length === 0) {
        chains.push(nextRev.reverse());
        if (chains.length >= maxChains) {
          break;
        }
      } else if (nextRev.length <= maxDepth) {
        const seen = visitCount.get(parentId) ?? 0;
        if (seen < maxChains) {
          visitCount.set(parentId, seen + 1);
          queue.push(nextRev);
        }
      }
    }
  }

  return chains;
}

export default function ImportPaths({ selected, nodes, onSelect }: Props) {
  const chains = useMemo(
    () => findImportChains(nodes, selected),
    [nodes, selected]
  );

  const selectedNode = nodes.find((n) => n.id === selected);

  if (!selectedNode) {
    return null;
  }

  if (selectedNode.requiredBy.length === 0) {
    return (
      <div className="inspector-empty">
        <b>{selected}</b> has no incoming importers in the dependency graph
        (entry point or sourcemaps-only import).
      </div>
    );
  }

  if (chains.length === 0) {
    return (
      <div className="inspector-empty">
        Could not trace a chain to a root entry point within {MAX_DEPTH} hops
        (graph may contain a cycle or exceed the search limit).
      </div>
    );
  }

  return (
    <div className="import-paths">
      <p className="inspector-subtitle">
        Shortest import {chains.length === 1 ? "chain" : "chains"} pulling{" "}
        <b>{selected}</b> into the bundle:
      </p>
      <ol className="import-chain-list">
        {chains.map((chain) => (
          <li key={chain.join("\0")} className="import-chain-row">
            {chain.map((step, i) => (
              <React.Fragment key={step}>
                {i > 0 && (
                  <span className="import-chain-arrow" aria-hidden="true">
                    &rarr;
                  </span>
                )}
                {step === selected ? (
                  <span className="import-chain-current">{step}</span>
                ) : (
                  <button
                    type="button"
                    className="import-chain-step"
                    onClick={() => onSelect(step)}
                  >
                    {step}
                  </button>
                )}
              </React.Fragment>
            ))}
          </li>
        ))}
      </ol>
    </div>
  );
}
