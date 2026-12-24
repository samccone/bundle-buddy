import React, { useDeferredValue, useMemo, useState } from "react";

import { getCSSPercent, getFileSize } from "./stringFormats";
import { BundleSummary, ProcessedImportState, TrimmedDataNode } from "../types";
import { formatBundleName } from "./overlapColors";
import Treemap from "./Treemap";

type SortKey =
  | "text"
  | "totalBytes"
  | "requires"
  | "transitiveRequires"
  | "transitiveRequiresSize"
  | "requiredBy"
  | "transitiveRequiredBy";

const NUMERIC_COLUMNS: ReadonlyArray<{
  id: Exclude<SortKey, "text">;
  header: string;
  minWidth: number;
  getValue: (d: TrimmedDataNode) => number;
  format?: (value: number) => string;
}> = [
  {
    id: "totalBytes",
    header: "File Size",
    minWidth: 150,
    getValue: (d) => d.totalBytes,
  },
  {
    id: "requires",
    header: "Direct Imports",
    minWidth: 25,
    getValue: (d) => d.requires.length,
  },
  {
    id: "transitiveRequires",
    header: "Indirect Imports",
    minWidth: 25,
    getValue: (d) => d.transitiveRequires.length - d.requires.length,
  },
  {
    id: "transitiveRequiresSize",
    header: "All Imported Size",
    minWidth: 50,
    getValue: (d) => d.transitiveRequiresSize,
    format: getFileSize,
  },
  {
    id: "requiredBy",
    header: "Directly Imported By",
    minWidth: 25,
    getValue: (d) => d.requiredBy.length,
  },
  {
    id: "transitiveRequiredBy",
    header: "Indirectly Imported By",
    minWidth: 25,
    getValue: (d) => d.transitiveRequiredBy.length - d.requiredBy.length,
  },
];

const HEADERS: ReadonlyArray<{ id: SortKey; header: string }> = [
  { id: "text", header: "Name" },
  ...NUMERIC_COLUMNS,
];

type Props = {
  total?: number;
  changeSelected: React.Dispatch<string | null>;
  directoryColors: { [dir: string]: string };
  network: ProcessedImportState["trimmedNetwork"];
  hierarchy: ProcessedImportState["hierarchy"];
  selected: string | null;
  directories: string[];
  bundles?: BundleSummary[];
};

const MemoTreemap = React.memo(Treemap);

export default function FileDetails(props: Props) {
  const {
    network = {} as ProcessedImportState["trimmedNetwork"],
    changeSelected,
    directoryColors,
    total,
    hierarchy,
    selected,
    directories,
    bundles = [],
  } = props;
  const { nodes = [] } = network;

  const [searchQuery, setSearchQuery] = useState("");
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const [bundleFilter, setBundleFilter] = useState("");

  const effectiveBundleFilter =
    bundles.length > 1 &&
    bundleFilter !== "" &&
    bundles.some((b) => b.name === bundleFilter)
      ? bundleFilter
      : "";

  const filteredNodes = useMemo(() => {
    const q = deferredSearchQuery.trim().toLowerCase();
    if (!q && !effectiveBundleFilter) {
      return nodes;
    }
    return nodes.filter((n) => {
      if (
        effectiveBundleFilter &&
        (!n.bundles || !n.bundles.includes(effectiveBundleFilter))
      ) {
        return false;
      }
      if (q) {
        return (
          n.id.toLowerCase().includes(q) || n.text.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [nodes, deferredSearchQuery, effectiveBundleFilter]);

  const maxes = useMemo(
    () =>
      NUMERIC_COLUMNS.map((col) =>
        filteredNodes.reduce((max, d) => Math.max(max, col.getValue(d)), 0)
      ),
    [filteredNodes]
  );
  const [sort, setSort] = useState<{ id: SortKey; desc: boolean }>({
    id: "totalBytes",
    desc: true,
  });

  const rows = useMemo(() => {
    const dir = sort.desc ? -1 : 1;
    if (sort.id === "text") {
      return [...filteredNodes].sort((a, b) => {
        const la = a.text.toLowerCase();
        const lb = b.text.toLowerCase();
        return (la < lb ? -1 : la > lb ? 1 : 0) * dir;
      });
    }
    const col =
      NUMERIC_COLUMNS.find((c) => c.id === sort.id) ?? NUMERIC_COLUMNS[0];
    return [...filteredNodes].sort(
      (a, b) => (col.getValue(a) - col.getValue(b)) * dir
    );
  }, [filteredNodes, sort]);

  function toggleSort(id: SortKey) {
    setSort((prev) =>
      prev.id === id ? { id, desc: !prev.desc } : { id, desc: id !== "text" }
    );
  }

  const selectedNode = useMemo(
    () => nodes.find((d) => d.id === selected),
    [nodes, selected]
  );

  const tableBody = useMemo(
    () => (
      <tbody>
        {rows.map((row) => {
          const id = row.id;
          return (
            <tr
              key={id}
              className={`pointer ${id === selected ? "paper selected" : ""} `}
              onClick={() => {
                if (id === selected) changeSelected(null);
                else changeSelected(id);
              }}
            >
              <td style={{ background: directoryColors[row.directory] }}>
                <span className="name">{row.text}</span>
              </td>
              {NUMERIC_COLUMNS.map((col, i) => {
                const value = col.getValue(row);
                const max = maxes[i];
                return (
                  <td key={col.id} style={{ minWidth: col.minWidth }}>
                    <div className="relative">
                      <div
                        style={{
                          background:
                            col.id === "totalBytes" ||
                            col.id === "transitiveRequiresSize"
                              ? "var(--grey600)"
                              : "var(--grey400)",
                          height: 8,
                          width:
                            value > 0 && max > 0
                              ? getCSSPercent(value, max)
                              : "0px",
                          position: "absolute",
                          top: 12,
                          left: getCSSPercent(max - value, max),
                        }}
                      />
                      {col.id === "totalBytes" ? (
                        <div className="flex">
                          <div style={{ minWidth: "30%" }} className="relative">
                            <span
                              style={{
                                fontSize: 12,
                                position: "absolute",
                                right: 0,
                              }}
                            >
                              <b>{getCSSPercent(value, total)}</b>
                            </span>
                          </div>
                          <div className="relative" style={{ minWidth: "70%" }}>
                            <span
                              style={{
                                fontSize: 12,
                                position: "absolute",
                                right: 0,
                              }}
                            >
                              {getFileSize(value)}
                            </span>
                          </div>
                        </div>
                      ) : (
                        <span
                          style={{
                            fontSize: 12,
                            position: "absolute",
                            top: 0,
                            right: 0,
                          }}
                        >
                          <span className="right">
                            {col.format ? col.format(value) : !value ? "--" : value}
                          </span>
                        </span>
                      )}
                    </div>
                  </td>
                );
              })}
            </tr>
          );
        })}
      </tbody>
    ),
    [rows, maxes, selected, total, directoryColors, changeSelected]
  );

  return (
    <div>
      {nodes.length > 0 && (
        <div className="file-filter-bar">
          <input
            type="search"
            className="file-filter-input"
            aria-label="Filter files or packages"
            placeholder="Filter files or packages…"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          {bundles.length > 1 && (
            <select
              className="file-filter-select"
              aria-label="Filter by bundle"
              value={effectiveBundleFilter}
              onChange={(e) => setBundleFilter(e.target.value)}
            >
              <option value="">All bundles ({bundles.length})</option>
              {bundles.map((b) => (
                <option key={b.name} value={b.name}>
                  {formatBundleName(b.name)}
                </option>
              ))}
            </select>
          )}
          <span className="file-filter-count" role="status" aria-live="polite">
            Showing {rows.length} of {nodes.length}
          </span>
        </div>
      )}
      <table className="Table">
        <thead>
          <tr>
            <th className="top" scope="colgroup" colSpan={HEADERS.length}>
              <MemoTreemap
                hierarchy={hierarchy}
                bgColorsMap={directoryColors}
                changeSelected={changeSelected}
                selectedNode={selectedNode}
                directories={directories}
              />
            </th>
          </tr>
        <tr>
          {HEADERS.map((column) => {
            const isSorted = sort.id === column.id;
            return (
              <th
                key={column.id}
                className="bottom"
                scope="col"
                style={{ cursor: "pointer" }}
                title="Toggle SortBy"
                aria-sort={
                  isSorted ? (sort.desc ? "descending" : "ascending") : "none"
                }
                onClick={() => toggleSort(column.id)}
              >
                {column.header}
                <span>
                  {isSorted && (
                    <svg
                      aria-hidden="true"
                      height="12"
                      width="12"
                      viewBox="-4 -4 16 16"
                      xmlns="http://www.w3.org/2000/svg"
                    >
                      <g fill="#4e5a6a">
                        <polygon
                          fill="#4e5a6a"
                          points={
                            sort.desc
                              ? "6 5.882 2.148 2.03 0.074 4.104 6 10.03 11.926 4.104 9.852 2.03 6 5.882"
                              : "0 7.92 2.1 10.02 6 6.12 9.9 10.02 12 7.92 6 1.92 0 7.92"
                          }
                        />
                      </g>
                    </svg>
                  )}
                </span>
              </th>
            );
          })}
        </tr>
      </thead>
      {tableBody}
      </table>
    </div>
  );
}
