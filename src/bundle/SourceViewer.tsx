import React, { useMemo, useState } from "react";
import { SourceFileCoverage } from "../types";
import { getNodeModulePackage } from "../resolve/process";
import {
  formatBundleName,
  getOverlapColor,
  getOverlapTextColor,
} from "./overlapColors";

type Props = {
  selected: string;
  sourceCoverage?: { [fileName: string]: SourceFileCoverage };
};

const LINE_PAGE_SIZE = 400;
const MAX_SUMMARY_RANGES = 8;

/**
 * Compress sorted or unsorted 1-based line numbers into compact ranges (e.g. "1-4, 7, 10-12").
 */
export function formatLineRanges(lines: number[], maxRanges?: number): string {
  if (lines.length === 0) return "";
  const sorted = [...lines].sort((a, b) => a - b);
  const ranges: string[] = [];
  let start = sorted[0];
  let end = sorted[0];

  for (let i = 1; i < sorted.length; i++) {
    const n = sorted[i];
    if (n === end) continue;
    if (n === end + 1) {
      end = n;
    } else {
      ranges.push(start === end ? `${start}` : `${start}-${end}`);
      start = n;
      end = n;
    }
  }
  ranges.push(start === end ? `${start}` : `${start}-${end}`);
  if (maxRanges != null && ranges.length > maxRanges) {
    return `${ranges.slice(0, maxRanges).join(", ")}, …`;
  }
  return ranges.join(", ");
}

export default function SourceViewer({ selected, sourceCoverage }: Props) {
  const matchingFiles = useMemo(() => {
    if (!sourceCoverage) return [];
    if (Object.hasOwn(sourceCoverage, selected)) {
      return [selected];
    }
    if (selected.startsWith("node_modules/")) {
      return Object.keys(sourceCoverage)
        .filter((f) => getNodeModulePackage(f) === selected)
        .sort();
    }
    return [];
  }, [selected, sourceCoverage]);

  const [pickedFile, setPickedFile] = useState<string | null>(null);
  const [lineLimitState, setLineLimitState] = useState<{
    file: string;
    limit: number;
  }>({ file: "", limit: LINE_PAGE_SIZE });

  const activeFile =
    pickedFile != null && matchingFiles.includes(pickedFile)
      ? pickedFile
      : matchingFiles[0] ?? null;

  const visibleLimit =
    activeFile != null && lineLimitState.file === activeFile
      ? lineLimitState.limit
      : LINE_PAGE_SIZE;

  const coverage =
    activeFile != null &&
    sourceCoverage &&
    Object.hasOwn(sourceCoverage, activeFile)
      ? sourceCoverage[activeFile]
      : null;

  const { lines, lineBundles, bundleEntries } = useMemo(() => {
    if (!coverage) {
      return {
        lines: [] as string[],
        lineBundles: new Map<number, string[]>(),
        bundleEntries: [] as Array<{ name: string; lines: number[] }>,
      };
    }

    const rawLines = coverage.content.split(/\r?\n/);
    const map = new Map<number, string[]>();
    const entries = Object.keys(coverage.bundleLines)
      .sort()
      .map((name) => ({ name, lines: coverage.bundleLines[name] }));

    for (const { name, lines: bLines } of entries) {
      for (const lineNum of bLines) {
        let list = map.get(lineNum);
        if (!list) {
          list = [];
          map.set(lineNum, list);
        }
        list.push(name);
      }
    }

    return { lines: rawLines, lineBundles: map, bundleEntries: entries };
  }, [coverage]);

  if (!coverage || !activeFile) {
    return (
      <div className="inspector-empty">
        No source code available for <b>{selected}</b>. Upload sourcemaps that
        include <code>sourcesContent</code> to inspect line-by-line bundle
        coverage.
      </div>
    );
  }

  const remaining = Math.max(0, lines.length - visibleLimit);
  const displayLines =
    remaining > 0 ? lines.slice(0, visibleLimit) : lines;

  return (
    <div className="source-viewer">
      <div className="source-viewer-header">
        {matchingFiles.length > 1 ? (
          <label className="source-file-picker">
            File in {selected}:{" "}
            <select
              value={activeFile}
              onChange={(e) => {
                setPickedFile(e.target.value);
                setLineLimitState({
                  file: e.target.value,
                  limit: LINE_PAGE_SIZE,
                });
              }}
            >
              {matchingFiles.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <span className="source-file-name">
            <b>{activeFile}</b> ({lines.length} lines)
          </span>
        )}
        {bundleEntries.length > 0 && (
          <div className="source-range-summary">
            {bundleEntries.map((entry) => (
              <span key={entry.name} className="source-range-chip">
                <b>{formatBundleName(entry.name)}</b>: {entry.lines.length}{" "}
                mapped {entry.lines.length === 1 ? "line" : "lines"}
                {entry.lines.length > 0
                  ? ` (${formatLineRanges(entry.lines, MAX_SUMMARY_RANGES)})`
                  : ""}
              </span>
            ))}
          </div>
        )}
      </div>

      <div
        className="source-code-scroll"
        role="region"
        tabIndex={0}
        aria-label={`Source code for ${activeFile}`}
      >
        <table className="source-code-table">
          <thead className="sr-only">
            <tr>
              <th scope="col">Bundles</th>
              <th scope="col">Line</th>
              <th scope="col">Source</th>
            </tr>
          </thead>
          <tbody>
            {displayLines.map((lineText, idx) => {
              const lineNum = idx + 1;
              const bundlesForLine = lineBundles.get(lineNum) ?? [];
              const count = bundlesForLine.length;
              const gutterColor =
                count > 0 ? getOverlapColor(count) : "transparent";
              const gutterTextColor =
                count > 0 ? getOverlapTextColor(count) : undefined;
              const tooltip =
                count > 0
                  ? `Included in ${count} ${count === 1 ? "bundle" : "bundles"}: ${bundlesForLine.map(formatBundleName).join(", ")}`
                  : "Not mapped in any bundle (unused or tree-shaken)";
              return (
                <tr
                  key={lineNum}
                  className={
                    count === 0 ? "source-line-unused" : "source-line-used"
                  }
                >
                  <td
                    className="source-gutter-hit"
                    style={{
                      background: gutterColor,
                      color: gutterTextColor,
                    }}
                    title={tooltip}
                    aria-label={tooltip}
                  >
                    {count > 0 ? count : ""}
                  </td>
                  <td className="source-gutter-num">{lineNum}</td>
                  <td className="source-code-cell">
                    <pre>{lineText}</pre>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {remaining > 0 && (
        <div className="source-truncated-bar">
          Showing {displayLines.length} of {lines.length} lines.{" "}
          <button
            type="button"
            className="overlap-clear-btn"
            onClick={() =>
              setLineLimitState({
                file: activeFile,
                limit: visibleLimit + LINE_PAGE_SIZE,
              })
            }
          >
            Load next {Math.min(remaining, LINE_PAGE_SIZE)} lines
          </button>
        </div>
      )}
    </div>
  );
}
