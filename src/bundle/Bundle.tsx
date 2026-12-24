import React, { useMemo } from "react";
import Header from "./Header";
import Report from "./Report";
import Analyze from "./Analyze";
import "./bundle.css";

import { compressJson } from "../import/compression";
import { getNodeModulePackage } from "../resolve/process";
import { colors } from "../theme";
import { ProcessedImportState } from "../types";
import { push, useLocation } from "../routes/router";

function storeSelected(selected: string | null) {
  const url = new URL(window.location.href);
  if (selected) {
    url.searchParams.set("selected", selected);
  } else {
    url.searchParams.delete("selected");
  }
  const next = `${url.pathname}${url.search}`;
  if (next !== `${window.location.pathname}${window.location.search}`) {
    push(next, window.history.state);
  }
}

export function serializeForShare(
  props: ProcessedImportState
): Omit<ProcessedImportState, "sourceCoverage"> {
  const { trimmedNetwork, rollups, hierarchy, duplicateNodeModules, crossBundleDuplicates } =
    props;
  return {
    trimmedNetwork,
    rollups,
    hierarchy,
    duplicateNodeModules,
    ...(crossBundleDuplicates ? { crossBundleDuplicates } : {}),
  };
}

async function download(props: ProcessedImportState) {
  const blob = await compressJson(serializeForShare(props));
  const objectURL = URL.createObjectURL(blob);
  const a: HTMLAnchorElement = document.createElement("a");
  a.setAttribute("download", "bundle-buddy-share.json");
  a.href = objectURL;
  a.click();
  setTimeout(() => URL.revokeObjectURL(objectURL), 0);
}

export function getDirectories(rollups: ProcessedImportState["rollups"]) {
  const directories = [...rollups.directories]
    .sort((a, b) => b.totalBytes - a.totalBytes)
    .map((d) => d.name);

  const directoryColors: { [dir: string]: string } = {};
  const svgDirectoryColors: { [dir: string]: string } = {};
  let i = 0;
  directories.forEach((d) => {
    if (d.indexOf("node_modules") !== -1) {
      directoryColors[d] = `repeating-linear-gradient(
      45deg,
      #dfe1e5,
      #dfe1e5 2px,
      #fff 2px,
      #fff 4px
    )`;
      svgDirectoryColors[d] = "url(#dags)";
    } else {
      directoryColors[d] = colors[i] || "black";
      svgDirectoryColors[d] = colors[i] || "black";
      i++;
    }
  });

  return {
    directories,
    directoryColors,
    svgDirectoryColors,
  };
}

export default function Bundle(props: ProcessedImportState) {
  const {
    trimmedNetwork,
    rollups,
    hierarchy,
    duplicateNodeModules,
    crossBundleDuplicates,
    sourceCoverage,
  } = props;
  const selected = new URLSearchParams(useLocation().search).get("selected");

  const network = trimmedNetwork;

  const { directories, directoryColors, svgDirectoryColors } = useMemo(
    () => getDirectories(rollups),
    [rollups]
  );

  const nodeIds = useMemo(
    () => new Set(network.nodes.map((n) => n.id)),
    [network.nodes]
  );

  const handleSelectFile = (fileName: string) => {
    if (nodeIds.has(fileName)) {
      storeSelected(fileName);
      return;
    }
    const pkg = getNodeModulePackage(fileName);
    if (pkg != null && nodeIds.has(pkg)) {
      storeSelected(pkg);
      return;
    }
    storeSelected(fileName);
  };

  const downloadButton = (
    <button className="download paper" onClick={() => download(props)}>
      download analysis
    </button>
  );

  return (
    <div id="bundle">
      <div>
        <Header
          rollups={rollups}
          directoryColors={directoryColors}
          download={downloadButton}
        />
      </div>
      <div>
        <Report
          duplicateNodeModules={duplicateNodeModules}
          crossBundleDuplicates={crossBundleDuplicates}
          bundles={rollups.bundles}
          onSelectFile={handleSelectFile}
        />
      </div>
      <div>
        <Analyze
          total={rollups.value}
          network={network}
          changeSelected={storeSelected}
          hierarchy={hierarchy}
          directoryColors={directoryColors}
          svgDirectoryColors={svgDirectoryColors}
          directories={directories}
          selected={selected}
          bundles={rollups.bundles}
          sourceCoverage={sourceCoverage}
        />
      </div>
    </div>
  );
}
