import React, { useMemo, useState } from "react";
import { scaleSqrt } from "d3-scale";
import { BundleSummary, DuplicatedFile } from "../types";
import { getFileSize, getPercent } from "./stringFormats";
import {
  formatBundleName,
  getOverlapColor,
  OVERLAP_LEGEND,
} from "./overlapColors";

type Props = {
  bundles: BundleSummary[];
  duplicates: DuplicatedFile[];
  onSelectFile?: (fileName: string) => void;
};

type ActiveTarget = { kind: "bundle" | "file"; id: string } | null;

const MAX_DISPLAY_FILES = 10;
const MAX_DISPLAY_BUNDLES = 10;
const MIN_SVG_WIDTH = 760;
const SVG_HEIGHT = 322;
const BUNDLE_Y = 88;
const FILE_Y = 242;
const PAD_X = 88;
const MIN_NODE_SPACING = 132;

function polarToCartesian(cx: number, cy: number, r: number, angleRad: number) {
  return {
    x: cx + r * Math.cos(angleRad),
    y: cy + r * Math.sin(angleRad),
  };
}

function describeArcSegment(
  cx: number,
  cy: number,
  r: number,
  startAngle: number,
  endAngle: number
): string {
  const clampedEnd = Math.min(endAngle, startAngle + Math.PI * 2 - 0.001);
  const start = polarToCartesian(cx, cy, r, clampedEnd);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArc = clampedEnd - startAngle > Math.PI ? 1 : 0;
  return `M ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 0 ${end.x} ${end.y}`;
}

function onActivateKey(e: React.KeyboardEvent, action: () => void) {
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    action();
  }
}

function BundleDonut({
  bundle,
  x,
  y,
  r,
  dimmed,
  focused,
  onClick,
  onHover,
}: {
  bundle: BundleSummary;
  x: number;
  y: number;
  r: number;
  dimmed: boolean;
  focused: boolean;
  onClick: () => void;
  onHover: (active: boolean) => void;
}) {
  const strokeWidth = Math.max(4, Math.min(8, r * 0.32));
  const ringR = Math.max(4, r - strokeWidth / 2);
  const total = bundle.totalBytes;

  let cursor = -Math.PI / 2;
  const segments =
    total > 0
      ? bundle.overlapBuckets
          .filter((b) => b.bytes > 0)
          .map((bucket) => {
            const frac = Math.min(1, bucket.bytes / total);
            const start = cursor;
            const end = cursor + frac * Math.PI * 2;
            cursor = end;
            return {
              bundleCount: bucket.bundleCount,
              frac,
              start,
              end,
              color: getOverlapColor(bucket.bundleCount),
            };
          })
      : [];

  const label = formatBundleName(bundle.name);
  const dupPct = total > 0 ? getPercent(bundle.duplicateBytes, total) : "0%";
  const fullCircleSegment = segments.find((s) => s.frac >= 0.9999);

  return (
    <g
      className="overlap-node"
      role="button"
      tabIndex={0}
      aria-pressed={focused}
      aria-label={`${label}, ${getFileSize(total)}, ${dupPct} duplicated`}
      transform={`translate(${x}, ${y})`}
      style={{ opacity: dimmed ? 0.2 : 1, cursor: "pointer" }}
      onClick={onClick}
      onKeyDown={(e) => onActivateKey(e, onClick)}
      onMouseEnter={() => onHover(true)}
      onMouseLeave={() => onHover(false)}
      onFocus={() => onHover(true)}
      onBlur={() => onHover(false)}
    >
      <title>
        {`${bundle.name} — ${getFileSize(total)} (${dupPct} duplicated)`}
      </title>
      <circle
        r={r + 3}
        fill="white"
        stroke={focused ? "#222" : "transparent"}
        strokeWidth={2}
      />
      {segments.length === 0 ? (
        <circle
          r={ringR}
          fill="white"
          stroke="#ccc"
          strokeWidth={strokeWidth}
        />
      ) : fullCircleSegment ? (
        <circle
          r={ringR}
          fill="white"
          stroke={fullCircleSegment.color}
          strokeWidth={strokeWidth}
        />
      ) : (
        <>
          <circle
            r={ringR}
            fill="white"
            stroke="#eee"
            strokeWidth={strokeWidth}
          />
          {segments.map((seg) => (
            <path
              key={seg.bundleCount}
              d={describeArcSegment(0, 0, ringR, seg.start, seg.end)}
              fill="none"
              stroke={seg.color}
              strokeWidth={strokeWidth}
            />
          ))}
        </>
      )}
      <text
        y={-r - 18}
        textAnchor="middle"
        fontSize={11}
        fontWeight={focused ? 700 : 600}
        fill="#222"
      >
        {label.length > 18 ? `${label.slice(0, 16)}…` : label}
      </text>
      <text y={-r - 6} textAnchor="middle" fontSize={10} fill="#595959">
        {getFileSize(total)}
      </text>
    </g>
  );
}

export default function OverlapNetwork({
  bundles,
  duplicates,
  onSelectFile,
}: Props) {
  const [focusedBundle, setFocusedBundle] = useState<string | null>(null);
  const [hovered, setHovered] = useState<ActiveTarget>(null);

  const effectiveFocusedBundle = useMemo(
    () =>
      focusedBundle != null &&
      bundles.some((b) => b.name === focusedBundle) &&
      duplicates.some((d) => d.bundles.some((b) => b.name === focusedBundle))
        ? focusedBundle
        : null,
    [bundles, duplicates, focusedBundle]
  );

  const filteredDuplicates = useMemo(
    () =>
      effectiveFocusedBundle
        ? duplicates.filter((d) =>
            d.bundles.some((b) => b.name === effectiveFocusedBundle)
          )
        : duplicates,
    [duplicates, effectiveFocusedBundle]
  );

  const { activeBundles, totalParticipatingBundles } = useMemo(() => {
    const participating = new Set<string>();
    for (const dup of filteredDuplicates) {
      for (const b of dup.bundles) {
        participating.add(b.name);
      }
    }
    const candidates = bundles.filter((b) => participating.has(b.name));
    if (candidates.length <= MAX_DISPLAY_BUNDLES) {
      return {
        activeBundles: candidates,
        totalParticipatingBundles: candidates.length,
      };
    }
    const capped = [...candidates]
      .sort((a, b) => {
        if (a.name === effectiveFocusedBundle) return -1;
        if (b.name === effectiveFocusedBundle) return 1;
        return b.duplicateBytes - a.duplicateBytes;
      })
      .slice(0, MAX_DISPLAY_BUNDLES);
    return {
      activeBundles: capped,
      totalParticipatingBundles: candidates.length,
    };
  }, [bundles, filteredDuplicates, effectiveFocusedBundle]);

  const activeBundleSet = useMemo(
    () => new Set(activeBundles.map((b) => b.name)),
    [activeBundles]
  );

  const connectedDuplicates = useMemo(
    () =>
      filteredDuplicates.filter((d) =>
        d.bundles.some((b) => activeBundleSet.has(b.name))
      ),
    [filteredDuplicates, activeBundleSet]
  );

  const visibleDuplicates = useMemo(
    () => connectedDuplicates.slice(0, MAX_DISPLAY_FILES),
    [connectedDuplicates]
  );

  const layout = useMemo(() => {
    const maxRowCount = Math.max(activeBundles.length, visibleDuplicates.length);
    const svgWidth = Math.max(
      MIN_SVG_WIDTH,
      PAD_X * 2 + Math.max(0, maxRowCount - 1) * MIN_NODE_SPACING
    );

    const maxBundleBytes = activeBundles.reduce(
      (m, b) => Math.max(m, b.totalBytes),
      1
    );
    const maxFileBytes = visibleDuplicates.reduce(
      (m, d) => Math.max(m, d.wastedBytes),
      1
    );

    const bundleRadius = scaleSqrt().domain([0, maxBundleBytes]).range([14, 28]);
    const fileRadius = scaleSqrt().domain([0, maxFileBytes]).range([6, 18]);

    const spread = (count: number, index: number) => {
      if (count <= 1) return svgWidth / 2;
      const usable = svgWidth - PAD_X * 2;
      return PAD_X + (usable * index) / (count - 1);
    };

    const bundleNodes = activeBundles.map((b, i) => ({
      bundle: b,
      x: spread(activeBundles.length, i),
      y: BUNDLE_Y,
      r: bundleRadius(b.totalBytes),
    }));

    const bundlePos = new Map(bundleNodes.map((n) => [n.bundle.name, n]));

    const fileNodes = visibleDuplicates.map((d, i) => ({
      file: d,
      x: spread(visibleDuplicates.length, i),
      y: FILE_Y,
      r: fileRadius(d.wastedBytes),
    }));

    const links: Array<{
      key: string;
      bundleName: string;
      fileName: string;
      bytes: number;
      bundleCount: number;
      x1: number;
      y1: number;
      x2: number;
      y2: number;
    }> = [];

    for (const fNode of fileNodes) {
      for (const b of fNode.file.bundles) {
        const bNode = bundlePos.get(b.name);
        if (!bNode) continue;
        links.push({
          key: `${b.name}\0${fNode.file.fileName}`,
          bundleName: b.name,
          fileName: fNode.file.fileName,
          bytes: b.bytes,
          bundleCount: fNode.file.bundles.length,
          x1: bNode.x,
          y1: bNode.y + bNode.r,
          x2: fNode.x,
          y2: fNode.y - fNode.r,
        });
      }
    }

    const maxLinkBytes = links.reduce((m, l) => Math.max(m, l.bytes), 1);
    return { svgWidth, bundleNodes, fileNodes, links, maxLinkBytes };
  }, [activeBundles, visibleDuplicates]);

  const effectiveHover: ActiveTarget = useMemo(() => {
    if (!hovered) return null;
    if (hovered.kind === "bundle") {
      return layout.bundleNodes.some((n) => n.bundle.name === hovered.id)
        ? hovered
        : null;
    }
    return layout.fileNodes.some((n) => n.file.fileName === hovered.id)
      ? hovered
      : null;
  }, [hovered, layout]);

  const activeTarget: ActiveTarget =
    effectiveHover ??
    (effectiveFocusedBundle
      ? { kind: "bundle", id: effectiveFocusedBundle }
      : null);

  const { highlightedBundles, highlightedFiles } = useMemo(() => {
    const hBundles = new Set<string>();
    const hFiles = new Set<string>();
    if (!activeTarget) {
      return { highlightedBundles: hBundles, highlightedFiles: hFiles };
    }
    if (activeTarget.kind === "bundle") {
      hBundles.add(activeTarget.id);
      for (const link of layout.links) {
        if (link.bundleName === activeTarget.id) {
          hFiles.add(link.fileName);
        }
      }
      for (const link of layout.links) {
        if (hFiles.has(link.fileName)) {
          hBundles.add(link.bundleName);
        }
      }
    } else {
      hFiles.add(activeTarget.id);
      for (const link of layout.links) {
        if (link.fileName === activeTarget.id) {
          hBundles.add(link.bundleName);
        }
      }
    }
    return { highlightedBundles: hBundles, highlightedFiles: hFiles };
  }, [activeTarget, layout.links]);

  if (duplicates.length === 0 || activeBundles.length === 0) {
    return null;
  }

  return (
    <div className="overlap-network">
      <div className="overlap-network-toolbar">
        <div className="overlap-legend">
          {OVERLAP_LEGEND.map((item) => (
            <span key={item.count} className="overlap-legend-item">
              <span
                className="overlap-swatch"
                style={{ background: item.color }}
              />
              {item.label}
            </span>
          ))}
        </div>
        <div className="overlap-controls">
          {effectiveFocusedBundle && (
            <button
              type="button"
              className="overlap-clear-btn"
              onClick={() => setFocusedBundle(null)}
            >
              Clear focus ({formatBundleName(effectiveFocusedBundle)})
            </button>
          )}
          {(visibleDuplicates.length < filteredDuplicates.length ||
            activeBundles.length < totalParticipatingBundles) && (
            <span style={{ fontSize: 12, color: "#595959" }}>
              Showing top {visibleDuplicates.length} of{" "}
              {filteredDuplicates.length} shared files
              {activeBundles.length < totalParticipatingBundles
                ? ` across ${activeBundles.length} of ${totalParticipatingBundles} bundles`
                : ""}
            </span>
          )}
        </div>
      </div>

      <div style={{ overflowX: "auto" }}>
        <svg
          viewBox={`0 0 ${layout.svgWidth} ${SVG_HEIGHT}`}
          width={layout.svgWidth}
          height={SVG_HEIGHT}
          role="group"
          aria-label="Cross-bundle overlap network"
          className="overlap-svg"
        >
          <text x={12} y={20} fontSize={10} fill="#595959" fontWeight={700}>
            BUNDLES (click to focus)
          </text>
          <text
            x={12}
            y={SVG_HEIGHT - 8}
            fontSize={10}
            fill="#595959"
            fontWeight={700}
          >
            {onSelectFile
              ? "SHARED SOURCE FILES (click to inspect)"
              : "SHARED SOURCE FILES"}
          </text>

          <g>
            {layout.links.map((link) => {
              const highlighted =
                !activeTarget ||
                (activeTarget.kind === "bundle"
                  ? link.bundleName === activeTarget.id
                  : link.fileName === activeTarget.id);
              const midY = (link.y1 + link.y2) / 2;
              const strokeWidth =
                1 + (link.bytes / layout.maxLinkBytes) * 3.5;
              return (
                <path
                  key={link.key}
                  d={`M ${link.x1} ${link.y1} C ${link.x1} ${midY}, ${link.x2} ${midY}, ${link.x2} ${link.y2}`}
                  fill="none"
                  stroke={getOverlapColor(link.bundleCount)}
                  strokeWidth={strokeWidth}
                  strokeOpacity={highlighted ? 0.55 : 0.08}
                />
              );
            })}
          </g>

          <g>
            {layout.bundleNodes.map(({ bundle, x, y, r }) => (
              <BundleDonut
                key={bundle.name}
                bundle={bundle}
                x={x}
                y={y}
                r={r}
                dimmed={
                  activeTarget != null && !highlightedBundles.has(bundle.name)
                }
                focused={effectiveFocusedBundle === bundle.name}
                onClick={() =>
                  setFocusedBundle((prev) =>
                    prev === bundle.name ? null : bundle.name
                  )
                }
                onHover={(active) =>
                  setHovered((prev) =>
                    active
                      ? { kind: "bundle", id: bundle.name }
                      : prev?.kind === "bundle" && prev.id === bundle.name
                        ? null
                        : prev
                  )
                }
              />
            ))}
          </g>

          <g>
            {layout.fileNodes.map(({ file, x, y, r }) => {
              const dimmed =
                activeTarget != null && !highlightedFiles.has(file.fileName);
              const shortName =
                file.fileName.slice(file.fileName.lastIndexOf("/") + 1) ||
                file.fileName;
              const selectFile = () => onSelectFile?.(file.fileName);
              return (
                <g
                  key={file.fileName}
                  role={onSelectFile ? "button" : undefined}
                  tabIndex={onSelectFile ? 0 : undefined}
                  aria-label={
                    onSelectFile
                      ? `${file.fileName}, ${getFileSize(file.wastedBytes)} wasted across ${file.bundles.length} bundles`
                      : undefined
                  }
                  transform={`translate(${x}, ${y})`}
                  style={{
                    opacity: dimmed ? 0.2 : 1,
                    cursor: onSelectFile ? "pointer" : "default",
                  }}
                  onClick={selectFile}
                  onKeyDown={
                    onSelectFile
                      ? (e) => onActivateKey(e, selectFile)
                      : undefined
                  }
                  onMouseEnter={() =>
                    setHovered({ kind: "file", id: file.fileName })
                  }
                  onMouseLeave={() =>
                    setHovered((prev) =>
                      prev?.kind === "file" && prev.id === file.fileName
                        ? null
                        : prev
                    )
                  }
                  onFocus={() =>
                    setHovered({ kind: "file", id: file.fileName })
                  }
                  onBlur={() =>
                    setHovered((prev) =>
                      prev?.kind === "file" && prev.id === file.fileName
                        ? null
                        : prev
                    )
                  }
                >
                  <title>
                    {`${file.fileName} — ${getFileSize(file.wastedBytes)} wasted across ${file.bundles.length} bundles`}
                  </title>
                  <circle
                    r={r}
                    fill={getOverlapColor(file.bundles.length)}
                    stroke="white"
                    strokeWidth={1.5}
                  />
                  <text
                    y={r + 13}
                    textAnchor="middle"
                    fontSize={10}
                    fill="#222"
                  >
                    {shortName.length > 15
                      ? `${shortName.slice(0, 13)}…`
                      : shortName}
                  </text>
                  <text y={r + 24} textAnchor="middle" fontSize={9} fill="#666">
                    {getFileSize(file.wastedBytes)}
                  </text>
                </g>
              );
            })}
          </g>
        </svg>
      </div>
    </div>
  );
}
