import React from "react";
import Resolve from "../resolve/Resolve";
import { ImportResolveState, ImportTypes } from "../types";
import Importer from "../import/Importer";
import ImportSelector from "../import/ImportSelector";

import "./home.css";

const GRAPH_FILE_NAMES: Record<ImportTypes, string> = {
  [ImportTypes.VITE]: "graph.json",
  [ImportTypes.ROLLDOWN]: "analyze-data.json",
  [ImportTypes.RSPACK]: "stats.json",
  [ImportTypes.BUN]: "metafile.json",
  [ImportTypes.ESBUILD]: "esbuild.json",
  [ImportTypes.TURBOPACK]: "webpack-stats.json",
  [ImportTypes.WEBPACK]: "stats.json",
  [ImportTypes.ROLLUP]: "graph.json",
  [ImportTypes.PARCEL]: "bundle-buddy.json",
  [ImportTypes.SOURCEMAPS]: "",
};

function isImportType(value: string): value is ImportTypes {
  return Object.hasOwn(GRAPH_FILE_NAMES, value);
}

interface Props {
  pathname: string;
  resolveState?: ImportResolveState;
}

export default function Home({ pathname, resolveState }: Props) {
  const segment = pathname.split("/")[1] ?? "";
  const importType = isImportType(segment) ? segment : undefined;

  return (
    <div id="home">
      <section style={{ background: "var(--grey900)", color: "white" }}>
        <header className="left-panel">
          <div
            className="inner-border vertical-center"
            style={{ borderRight: `3px solid var(--grey700)` }}
          >
            <h1>Bundle Buddy</h1>
          </div>
        </header>

        <div className="right-panel">
          <p className="ft-24">
            <i>
              Visualizing what code is in your web bundle, and how it got there.
            </i>
          </p>
        </div>
      </section>

      <section style={{ background: "var(--primary-color)", color: "white" }}>
        <div className="left-panel">
          <div
            className="inner-border vertical-center"
            style={{ borderRight: `3px solid var(--grey300)` }}
          >
            <h2>Step 1</h2>
          </div>
        </div>
        <div className="right-panel">
          <p className="ft-18">Select the bundler you are using:</p>
          <ImportSelector />
        </div>
      </section>
      <section
        style={{ background: "var(--grey200)", color: "var(--grey900)" }}
      >
        {importType && (
          <div className="left-panel">
            <div
              className="inner-border vertical-center"
              style={{ borderRight: `3px solid var(--grey300)` }}
            >
              <h2>Step 2</h2>
            </div>
          </div>
        )}

        <div className="col-container">
          <div className="right-col upload">
            <div className="padding">
              {importType && (
                <Importer
                  key={importType}
                  graphFileName={GRAPH_FILE_NAMES[importType]}
                  importType={importType}
                />
              )}
            </div>
          </div>
        </div>
      </section>
      {resolveState && (
        <section style={{ color: "var(--grey900)" }}>
          <div className="left-panel">
            <div
              className="inner-border vertical-center"
              style={{ borderRight: `3px solid var(--grey300)` }}
            >
              <h2>Step 3</h2>
            </div>
          </div>
          <div className="right-panel">
            <Resolve
              graphEdges={resolveState.graphEdges}
              processedBundle={resolveState.processedSourceMap}
              sourceMapFileTransform={resolveState.bundledFilesTransform}
              graphFileTransform={resolveState.graphFileTransform}
            />
          </div>
        </section>
      )}
    </div>
  );
}
