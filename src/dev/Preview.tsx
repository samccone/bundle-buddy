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

type Section = {
  title: string;
  render: (
    selected: string | null,
    setSelected: React.Dispatch<string | null>
  ) => React.ReactElement;
};

const SECTIONS = {
  header: {
    title: "Header",
    render: () => <BundleHeader rollups={processed.rollups} download={download} />,
  },
  "header-empty": {
    title: "Header (empty)",
    render: () => <BundleHeader download={download} />,
  },
  report: {
    title: "Report (duplicates)",
    render: () => <Report duplicateNodeModules={duplicateNodeModules} />,
  },
  "report-empty": {
    title: "Report (empty)",
    render: () => <Report duplicateNodeModules={[]} />,
  },
  "file-details": {
    title: "FileDetails",
    render: (selected, setSelected) => (
      <FileDetails
        total={processed.rollups.value}
        network={processed.trimmedNetwork}
        hierarchy={processed.hierarchy}
        directoryColors={directoryColors}
        directories={directories}
        selected={selected}
        changeSelected={setSelected}
      />
    ),
  },
  "file-details-empty": {
    title: "FileDetails (empty)",
    render: (_, setSelected) => (
      <FileDetails
        directoryColors={{}}
        directories={[]}
        network={{ nodes: [], edges: [] }}
        hierarchy={EMPTY_HIERARCHY}
        selected={null}
        changeSelected={setSelected}
      />
    ),
  },
} satisfies Record<string, Section>;

export const VIEWS = ["all", "bundle", ...Object.keys(SECTIONS)] as const;

function isSectionKey(value: string | null): value is keyof typeof SECTIONS {
  return value !== null && Object.hasOwn(SECTIONS, value);
}

export default function DevPreview({ location }: RouteComponentProps) {
  const [selected, setSelected] = useState<string | null>(null);
  const view = new URLSearchParams(location.search).get("view");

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
  if (isSectionKey(view)) {
    return SECTIONS[view].render(selected, setSelected);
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

      {Object.entries(SECTIONS).map(([key, section]) => (
        <React.Fragment key={key}>
          <h2>{section.title}</h2>
          {section.render(selected, setSelected)}
        </React.Fragment>
      ))}
    </div>
  );
}
