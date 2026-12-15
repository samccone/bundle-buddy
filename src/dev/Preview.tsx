import React, { useState } from "react";
import { Link, RouteComponentProps } from "react-router-dom";
import AppHeader from "../Header";
import Bundle, { getDirectories } from "../bundle/Bundle";
import FileDetails from "../bundle/FileDetails";
import BundleHeader from "../bundle/Header";
import Report from "../bundle/Report";
import { transform } from "../resolve/process";
import edges from "../test-process/edges.json";
import names from "../test-process/names.json";
import sizes from "../test-process/sizes.json";
import duplicateNodeModules from "./duplicateNodeModules.json";

const processed = transform(edges, sizes, names);
const { directories, directoryColors } = getDirectories(processed.rollups);
processed.rollups.directories.forEach((d) => {
  d.color = directoryColors[d.name];
});

const download = <button className="download paper">download analysis</button>;
const EMPTY_HIERARCHY = [{ parent: "", name: "rootNode" }];

export const VIEWS = [
  "all",
  "bundle",
  "header",
  "header-empty",
  "report",
  "report-empty",
  "file-details",
  "file-details-empty",
] as const;

type View = (typeof VIEWS)[number];

const VIEW_SET = new Set<string>(VIEWS);

function isView(value: string | null): value is View {
  return value !== null && VIEW_SET.has(value);
}

export default function DevPreview({ location }: RouteComponentProps) {
  const [selected, setSelected] = useState<string | null>(null);
  const rawView = new URLSearchParams(location.search).get("view");
  const view: View = isView(rawView) ? rawView : "all";

  if (view === "bundle") {
    return (
      <div>
        <AppHeader />
        <Bundle
          trimmedNetwork={processed.trimmedNetwork}
          rollups={processed.rollups}
          duplicateNodeModules={duplicateNodeModules}
          selected={selected}
          hierarchy={processed.hierarchy}
        />
      </div>
    );
  }
  if (view === "header") {
    return <BundleHeader rollups={processed.rollups} download={download} />;
  }
  if (view === "header-empty") {
    return <BundleHeader download={download} />;
  }
  if (view === "report") {
    return <Report duplicateNodeModules={duplicateNodeModules} />;
  }
  if (view === "report-empty") {
    return <Report duplicateNodeModules={[]} />;
  }
  if (view === "file-details") {
    return (
      <FileDetails
        total={processed.rollups.value}
        network={processed.trimmedNetwork}
        hierarchy={processed.hierarchy}
        directoryColors={directoryColors}
        directories={directories}
        selected={selected}
        changeSelected={setSelected}
      />
    );
  }
  if (view === "file-details-empty") {
    return (
      <FileDetails
        directoryColors={{}}
        directories={[]}
        network={{ nodes: [], edges: [] }}
        hierarchy={EMPTY_HIERARCHY}
        selected={null}
        changeSelected={setSelected}
      />
    );
  }

  return (
    <div style={{ padding: 16 }}>
      <nav style={{ display: "flex", gap: 12, flexWrap: "wrap", marginBottom: 24 }}>
        {VIEWS.filter((v) => v !== "all").map((v) => (
          <Link key={v} to={`/dev?view=${v}`}>
            {v}
          </Link>
        ))}
      </nav>

      <h2>Header</h2>
      <BundleHeader rollups={processed.rollups} download={download} />
      <h2>Header (empty)</h2>
      <BundleHeader download={download} />

      <h2>Report (duplicates)</h2>
      <Report duplicateNodeModules={duplicateNodeModules} />
      <h2>Report (empty)</h2>
      <Report duplicateNodeModules={[]} />

      <h2>FileDetails</h2>
      <FileDetails
        total={processed.rollups.value}
        network={processed.trimmedNetwork}
        hierarchy={processed.hierarchy}
        directoryColors={directoryColors}
        directories={directories}
        selected={selected}
        changeSelected={setSelected}
      />
      <h2>FileDetails (empty)</h2>
      <FileDetails
        directoryColors={{}}
        directories={[]}
        network={{ nodes: [], edges: [] }}
        hierarchy={EMPTY_HIERARCHY}
        selected={null}
        changeSelected={setSelected}
      />
    </div>
  );
}
