import React from "react";

import { mainFileColor, secondaryFileColor } from "../theme";

import { getFileSize, getFileSizeSplit, getPercent } from "./stringFormats";
import BarChart from "./BarChart";
import { BundleSummary, ProcessedImportState, SizeData } from "../types";
import {
  formatBundleName,
  getOverlapColor,
  OVERLAP_LEGEND,
} from "./overlapColors";

export const typeColors = {
  js: mainFileColor,
  ts: mainFileColor,
  jsx: mainFileColor,
  tsx: mainFileColor,
};

const frameProps = {
  margin: { top: 5, left: 140 },
  oAccessor: (d: SizeData) => d.name,
  rAccessor: (d: SizeData) => d.totalBytes,
  oPadding: 10,
  barHeight: 45,
  bar: (d: SizeData, width: number | string | undefined) => {
    return (
      <div
        style={{
          background:
            typeColors[d.name as keyof typeof typeColors] ||
            d.color ||
            secondaryFileColor,
          height: "100%",
          width,
        }}
      />
    );
  },
  oLabel: (d: SizeData, o: string, r: number) => {
    return (
      <div>
        <span>{o}</span>
        <br />
        <span>
          <b>{getPercent(d.pct)}</b>{" "}
          <span style={{ opacity: 0.6 }}>{getFileSize(r)}</span>
        </span>
      </div>
    );
  },
};

function ByBundleChart({ bundles }: { bundles: BundleSummary[] }) {
  const sortedBundles = [...bundles].sort(
    (a, b) => b.totalBytes - a.totalBytes || a.name.localeCompare(b.name)
  );
  const maxBytes = sortedBundles.reduce((m, b) => Math.max(m, b.totalBytes), 0);
  const totalBytes = sortedBundles.reduce((sum, b) => sum + b.totalBytes, 0);
  const totalDupBytes = sortedBundles.reduce(
    (sum, b) => sum + b.duplicateBytes,
    0
  );

  return (
    <div className="by-bundle-section">
      <p className="subheader">
        <img className="icon" alt="bundles" src="/img/file.png" />
        <b>
          <small>By Bundle</small>
        </b>
      </p>
      <p>
        Your build emitted <b>{bundles.length}</b>{" "}
        {bundles.length === 1 ? "bundle" : "bundles"}
        {totalDupBytes > 0 && (
          <>
            {" "}
            &mdash; <b>{getFileSize(totalDupBytes)}</b> (
            <b>{getPercent(totalDupBytes, totalBytes)}</b>) of shipped bytes
            come from files shared across multiple chunks.
          </>
        )}
      </p>
      {totalDupBytes > 0 && (
        <div className="overlap-legend" style={{ marginBottom: 8 }}>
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
      )}
      <div className="bundle-bars">
        {sortedBundles.map((bundle) => {
          const barPct =
            maxBytes > 0 && bundle.totalBytes > 0
              ? Math.max(2, (bundle.totalBytes / maxBytes) * 100)
              : 0;
          const dupPct =
            bundle.totalBytes > 0
              ? getPercent(bundle.duplicateBytes, bundle.totalBytes)
              : "0%";
          return (
            <div key={bundle.name} className="bundle-bar-row">
              <div className="bundle-bar-label" title={bundle.name}>
                <span className="bundle-bar-name">
                  {formatBundleName(bundle.name)}
                </span>
                <span className="bundle-bar-meta">
                  <b>{getFileSize(bundle.totalBytes)}</b>
                  {bundle.duplicateBytes > 0 && (
                    <span className="bundle-bar-overlap">
                      {" "}
                      &middot; {dupPct} shared ({bundle.sharedWith.length}{" "}
                      {bundle.sharedWith.length === 1 ? "chunk" : "chunks"})
                    </span>
                  )}
                </span>
              </div>
              <div
                className="bundle-bar-track"
                role="img"
                aria-label={`${formatBundleName(bundle.name)}: ${getFileSize(bundle.totalBytes)}, ${dupPct} shared`}
              >
                <div
                  className="bundle-bar-fill"
                  style={{ width: `${barPct}%` }}
                >
                  {bundle.overlapBuckets.map((bucket) => {
                    const segPct =
                      bundle.totalBytes > 0
                        ? (bucket.bytes / bundle.totalBytes) * 100
                        : 0;
                    return (
                      <div
                        key={bucket.bundleCount}
                        style={{
                          width: `${segPct}%`,
                          background: getOverlapColor(bucket.bundleCount),
                          height: "100%",
                        }}
                        title={`${
                          bucket.bundleCount === 1
                            ? "Unique to this bundle"
                            : `In ${bucket.bundleCount} bundles`
                        }: ${getFileSize(bucket.bytes)}`}
                      />
                    );
                  })}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

type Props = {
  download: React.JSX.Element;
  rollups?: ProcessedImportState["rollups"];
  directoryColors?: { [dir: string]: string };
};

export default function ByTypeBarChart(props: Props) {
  const {
    rollups = {} as ProcessedImportState["rollups"],
    download,
    directoryColors,
  } = props;
  const totalSize = rollups.value;
  const types = rollups.fileTypes || [];
  const folders = rollups.directories || [];
  const bundles = rollups.bundles || [];

  const fileTypes = [...types].sort((a, b) => b.totalBytes - a.totalBytes);
  const directories = [...folders]
    .sort((a, b) => b.totalBytes - a.totalBytes)
    .map((d) =>
      directoryColors && Object.hasOwn(directoryColors, d.name)
        ? { ...d, color: directoryColors[d.name] }
        : d
    );

  let fileTypeMessage;

  if (fileTypes.length === 1) {
    fileTypeMessage = (
      <span>
        Your project only has one file type: <b>{fileTypes[0].name}</b>
      </span>
    );
  } else {
    if (fileTypes[0] && fileTypes[0].pct >= 0.6) {
      fileTypeMessage = (
        <span>
          Your project has <b>{fileTypes.length}</b> file types, but it is
          mostly <b>{fileTypes[0].name}</b> files.
        </span>
      );
    } else {
      fileTypeMessage = (
        <span>
          Your bundle has <b>{fileTypes.length}</b> file types
        </span>
      );
    }
  }

  const size = getFileSizeSplit(totalSize);
  return (
    <div className="flex padding top-panel" id="bundle-header">
      <div className="right-padding left-panel" style={{ width: "25vw" }}>
        <h1 className="uppercase-header">Overview</h1>

        {totalSize ? (
          <div className="total-size">
            <p>
              <span className="value">{size.value}</span>{" "}
              <span className="type">{size.type}</span>
            </p>
          </div>
        ) : null}
        {download}
      </div>
      <div style={{ width: "75vw" }}>
        {bundles.length > 0 && <ByBundleChart bundles={bundles} />}

        <div className="flex">
          <div className="scroll-y" style={{ width: "37vw" }}>
            <div className="sticky-wrapper">
              <div className="sticky">
                <p className="subheader">
                  <img className="icon" alt="file types" src="/img/file.png" />
                  <b>
                    <small>By File Type</small>
                  </b>
                </p>
                <p>{fileTypeMessage}</p>
              </div>
              <BarChart {...frameProps} data={fileTypes} />
            </div>
          </div>
          <div className="scroll-y" style={{ width: "37vw" }}>
            <div className="sticky-wrapper">
              <div className="sticky">
                <p className="subheader">
                  <img
                    className="icon"
                    alt="directories"
                    src="/img/folder.png"
                  />
                  <b>
                    <small>By Directory</small>
                  </b>
                </p>
                <p>
                  Your project is made up <b>{directories.length}</b> top-level
                  directories
                </p>
              </div>
              <BarChart {...frameProps} data={directories} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
