import React, { useMemo, useRef, useState } from "react";
import FileDetails from "./FileDetails";
import RippleChart from "./RippleChart";
import ImportPaths from "./ImportPaths";
import SourceViewer from "./SourceViewer";
import {
  BundleSummary,
  Imported,
  ProcessedImportState,
  SourceFileCoverage,
  TrimmedDataNode,
} from "../types";

type InspectorTab = "ripple" | "paths" | "source";

type Props = {
  total?: number;
  changeSelected: React.Dispatch<string | null>;
  directoryColors: { [dir: string]: string };
  svgDirectoryColors: { [dir: string]: string };
  network: ProcessedImportState["trimmedNetwork"];
  hierarchy: ProcessedImportState["hierarchy"];
  selected: string | null;
  directories: string[];
  bundles?: BundleSummary[];
  sourceCoverage?: { [fileName: string]: SourceFileCoverage };
};

function ModuleInspector({
  selected,
  nodes,
  edges,
  max,
  svgDirectoryColors,
  sourceCoverage,
  changeSelected,
}: {
  selected: string;
  nodes: TrimmedDataNode[];
  edges: Imported[];
  max: number;
  svgDirectoryColors: { [dir: string]: string };
  sourceCoverage?: { [fileName: string]: SourceFileCoverage };
  changeSelected: React.Dispatch<string | null>;
}) {
  const [activeTab, setActiveTab] = useState<InspectorTab>("ripple");
  const tabRefs = useRef<Partial<Record<InspectorTab, HTMLButtonElement | null>>>(
    {}
  );

  const hasSourceCoverage = useMemo(
    () => sourceCoverage != null && Object.keys(sourceCoverage).length > 0,
    [sourceCoverage]
  );

  const availableTabs: ReadonlyArray<{ id: InspectorTab; label: string }> =
    useMemo(
      () =>
        hasSourceCoverage
          ? [
              { id: "ripple", label: "Dependency Ripple" },
              { id: "paths", label: "Why Is This Here?" },
              { id: "source", label: "Source Coverage" },
            ]
          : [
              { id: "ripple", label: "Dependency Ripple" },
              { id: "paths", label: "Why Is This Here?" },
            ],
      [hasSourceCoverage]
    );

  const effectiveTab: InspectorTab =
    activeTab === "source" && !hasSourceCoverage ? "ripple" : activeTab;

  function onTabKeyDown(e: React.KeyboardEvent, idx: number) {
    let nextIdx: number | null = null;
    if (e.key === "ArrowRight") {
      nextIdx = (idx + 1) % availableTabs.length;
    } else if (e.key === "ArrowLeft") {
      nextIdx = (idx - 1 + availableTabs.length) % availableTabs.length;
    } else if (e.key === "Home") {
      nextIdx = 0;
    } else if (e.key === "End") {
      nextIdx = availableTabs.length - 1;
    }
    if (nextIdx != null) {
      e.preventDefault();
      const nextId = availableTabs[nextIdx].id;
      setActiveTab(nextId);
      tabRefs.current[nextId]?.focus();
    }
  }

  return (
    <div className="bottom-panel paper">
      <div className="inspector-tabs">
        <div
          className="inspector-tab-group"
          role="tablist"
          aria-label="Module inspector"
        >
          {availableTabs.map((tab, idx) => {
            const isSelected = effectiveTab === tab.id;
            return (
              <button
                key={tab.id}
                ref={(el) => {
                  tabRefs.current[tab.id] = el;
                }}
                id={`inspector-tab-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={isSelected}
                aria-controls={
                  isSelected ? `inspector-panel-${tab.id}` : undefined
                }
                tabIndex={isSelected ? 0 : -1}
                className={`inspector-tab ${isSelected ? "active" : ""}`}
                onClick={() => setActiveTab(tab.id)}
                onKeyDown={(e) => onTabKeyDown(e, idx)}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          className="inspector-close"
          aria-label="Close module inspector"
          onClick={() => changeSelected(null)}
        >
          &times;
        </button>
      </div>

      <div
        role="tabpanel"
        id={`inspector-panel-${effectiveTab}`}
        aria-labelledby={`inspector-tab-${effectiveTab}`}
        tabIndex={0}
        className="inspector-panel"
      >
        {effectiveTab === "ripple" && (
          <RippleChart
            changeSelected={changeSelected}
            nodes={nodes}
            edges={edges}
            max={max}
            selected={selected}
            directoryColors={svgDirectoryColors}
          />
        )}
        {effectiveTab === "paths" && (
          <ImportPaths
            selected={selected}
            nodes={nodes}
            onSelect={changeSelected}
          />
        )}
        {effectiveTab === "source" && hasSourceCoverage && (
          <SourceViewer
            key={selected}
            selected={selected}
            sourceCoverage={sourceCoverage}
          />
        )}
      </div>
    </div>
  );
}

export default function Analyze(props: Props) {
  const {
    network,
    total,
    hierarchy,
    directoryColors,
    directories,
    changeSelected,
    svgDirectoryColors,
    selected,
    bundles,
    sourceCoverage,
  } = props;

  const { nodes = [], edges = [] } = network;

  const { max, withNodeModules, withoutNodeModules } = useMemo(() => {
    let maxBytes = 0;
    let nm = 0;
    let app = 0;
    for (const n of nodes) {
      if ((n.totalBytes ?? 0) > maxBytes) maxBytes = n.totalBytes ?? 0;
      if (n.id.indexOf("node_modules") !== -1) nm++;
      else app++;
    }
    return { max: maxBytes, withNodeModules: nm, withoutNodeModules: app };
  }, [nodes]);

  return (
    <div className="Analyze">
      <div className="flex header">
        <div className="right-padding left-panel" style={{ width: "25vw" }}>
          <h1 className="uppercase-header">Analyze</h1>
        </div>
        <div>
          <p className="subheader">
            <img className="icon" alt="details" src="/img/details.png" />
            <b>Details</b>
          </p>
          <p>
            This project bundled{" "}
            {withNodeModules > 0 && (
              <span>
                <b>{withNodeModules}</b> node_modules{" "}
              </span>
            )}
            {withNodeModules > 0 && "with "}
            <b>{withoutNodeModules}</b> files
          </p>
        </div>
        <br />
      </div>

      <FileDetails
        total={total}
        network={network}
        selected={selected}
        changeSelected={changeSelected}
        directoryColors={directoryColors}
        hierarchy={hierarchy}
        directories={directories}
        bundles={bundles}
      />
      {selected && (
        <ModuleInspector
          selected={selected}
          nodes={nodes}
          edges={edges}
          max={max}
          svgDirectoryColors={svgDirectoryColors}
          sourceCoverage={sourceCoverage}
          changeSelected={changeSelected}
        />
      )}
    </div>
  );
}
