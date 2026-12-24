import { act } from "react";
import { renderIntoBody } from "../test-dom";
import Bundle from "./Bundle";
import OverlapNetwork from "./OverlapNetwork";
import Header from "./Header";
import Report from "./Report";
import { formatBundleName, getOverlapColor } from "./overlapColors";
import { BundleSummary, DuplicatedFile } from "../types";

const BUNDLES: BundleSummary[] = [
  {
    name: "main.0123456789abcdef0123456789abcdef.js.map",
    totalBytes: 3000,
    uniqueBytes: 1800,
    duplicateBytes: 1200,
    sharedWith: ["admin.js.map"],
    overlapBuckets: [
      { bundleCount: 1, bytes: 1800 },
      { bundleCount: 2, bytes: 1200 },
    ],
  },
  {
    name: "admin.js.map",
    totalBytes: 2000,
    uniqueBytes: 800,
    duplicateBytes: 1200,
    sharedWith: ["main.0123456789abcdef0123456789abcdef.js.map"],
    overlapBuckets: [
      { bundleCount: 1, bytes: 800 },
      { bundleCount: 2, bytes: 1200 },
    ],
  },
];

const DUPLICATES: DuplicatedFile[] = [
  {
    fileName: "src/shared.js",
    bundles: [
      { name: "main.0123456789abcdef0123456789abcdef.js.map", bytes: 1200 },
      { name: "admin.js.map", bytes: 1200 },
    ],
    totalBytes: 2400,
    wastedBytes: 1200,
  },
];

it("formats bundle names by stripping .map and shortening 20+ char hex hashes", () => {
  expect(formatBundleName("main.0123456789abcdef0123456789abcdef.js.map")).toBe(
    "main.0123456….js"
  );
  expect(formatBundleName("chunk.sourcemap")).toBe("chunk");
  expect(formatBundleName("short.12345678.js")).toBe("short.12345678.js");
});

it("maps overlap counts monotonically across the overlap palette", () => {
  expect(getOverlapColor(1)).toBe("#4fb3a8");
  expect(getOverlapColor(2)).not.toBe(getOverlapColor(1));
  expect(getOverlapColor(5)).toBe(getOverlapColor(10));
});

it("renders By Bundle stacked overlap bars in Header without mutating rollup arrays", () => {
  const fileTypes = [
    { name: "css", pct: 0.2, totalBytes: 1000 },
    { name: "js", pct: 0.8, totalBytes: 4000 },
  ];
  const directories = [
    { name: "src", pct: 0.4, totalBytes: 2000 },
    { name: "node_modules", pct: 0.6, totalBytes: 3000 },
  ];
  const div = renderIntoBody(
    <Header
      download={<button>dl</button>}
      rollups={{ value: 5000, fileTypes, directories, bundles: BUNDLES }}
    />
  );

  expect(div.textContent).toContain("By Bundle");
  expect(div.textContent).toContain("main.0123456….js");
  expect(div.textContent).toContain("admin.js");
  expect(div.textContent).toContain("shared");
  // Must not mutate input arrays in place
  expect(fileTypes.map((f) => f.name)).toEqual(["css", "js"]);
  expect(directories.map((d) => d.name)).toEqual(["src", "node_modules"]);
});

it("renders interactive OverlapNetwork with bundle focus and file selection", () => {
  const selected: string[] = [];
  const div = renderIntoBody(
    <OverlapNetwork
      bundles={BUNDLES}
      duplicates={DUPLICATES}
      onSelectFile={(f) => selected.push(f)}
    />
  );

  const svg = div.querySelector("svg[aria-label='Cross-bundle overlap network']");
  expect(svg).not.toBeNull();

  const bundleNode = div.querySelector<SVGGElement>(".overlap-node");
  if (!bundleNode) throw new Error("expected bundle donut node");
  act(() => {
    bundleNode.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
  expect(div.textContent).toContain("Clear focus");

  const clearBtn = div.querySelector<HTMLButtonElement>(".overlap-clear-btn");
  if (!clearBtn) throw new Error("expected clear focus button");
  act(() => clearBtn.click());
  expect(div.textContent).not.toContain("Clear focus");

  // Clicking a file in Report's Cross-Bundle Overlap table triggers onSelectFile
  const reportDiv = renderIntoBody(
    <Report
      duplicateNodeModules={[]}
      crossBundleDuplicates={DUPLICATES}
      bundles={BUNDLES}
      onSelectFile={(f) => selected.push(f)}
    />
  );
  const fileBtn = reportDiv.querySelector<HTMLButtonElement>(".link-button");
  if (!fileBtn) throw new Error("expected file link button");
  act(() => fileBtn.click());
  expect(selected).toEqual(["src/shared.js"]);
});

it("resolves duplicated node_modules file clicks in Bundle to the collapsed package node", () => {
  window.history.replaceState(null, "", "/bundle");
  const div = renderIntoBody(
    <Bundle
      trimmedNetwork={{
        edges: [],
        nodes: [
          {
            id: "node_modules/lodash",
            totalBytes: 2400,
            directory: "node_modules",
            fileName: "lodash",
            text: "lodash",
            requiredBy: [],
            requires: [],
            transitiveRequiredBy: [],
            transitiveRequires: [],
            transitiveRequiresSize: 0,
            bundles: ["admin.js.map", "main.0123456789abcdef0123456789abcdef.js.map"],
          },
        ],
      }}
      hierarchy={[
        { parent: "", name: "rootNode" },
        { parent: "rootNode", name: "node_modules/lodash", totalBytes: 2400 },
      ]}
      rollups={{
        value: 2400,
        fileTypes: [],
        directories: [{ name: "node_modules", pct: 1, totalBytes: 2400 }],
        bundles: BUNDLES,
      }}
      duplicateNodeModules={[]}
      crossBundleDuplicates={[
        {
          fileName: "node_modules/lodash/debounce.js",
          bundles: [
            { name: "main.0123456789abcdef0123456789abcdef.js.map", bytes: 1200 },
            { name: "admin.js.map", bytes: 1200 },
          ],
          totalBytes: 2400,
          wastedBytes: 1200,
        },
      ]}
    />
  );

  const fileBtn = div.querySelector<HTMLButtonElement>(".link-button");
  if (!fileBtn) throw new Error("expected file link button");
  act(() => fileBtn.click());
  expect(new URLSearchParams(window.location.search).get("selected")).toBe(
    "node_modules/lodash"
  );
  window.history.replaceState(null, "", "/");
});

it("caps >10 participating bundles without leaving orphaned file nodes and supports keyboard activation", () => {
  const manyBundles: BundleSummary[] = Array.from({ length: 12 }, (_, i) => ({
    name: `chunk-${i}.js`,
    totalBytes: 5000 - i * 100,
    uniqueBytes: 1000,
    duplicateBytes: 4000 - i * 100,
    sharedWith: [],
    overlapBuckets: [
      { bundleCount: 1, bytes: 1000 },
      { bundleCount: 2, bytes: 4000 - i * 100 },
    ],
  }));

  const duplicates: DuplicatedFile[] = [
    // Only in the 2 lowest-duplicateBytes bundles (chunk-10, chunk-11) which get capped out
    {
      fileName: "src/orphan-candidate.js",
      bundles: [
        { name: "chunk-10.js", bytes: 900 },
        { name: "chunk-11.js", bytes: 900 },
      ],
      totalBytes: 1800,
      wastedBytes: 900,
    },
    // In top 10 bundles chunk-0..chunk-9 (so all 12 bundles participate)
    {
      fileName: "src/connected.js",
      bundles: Array.from({ length: 10 }, (_, i) => ({
        name: `chunk-${i}.js`,
        bytes: 500,
      })),
      totalBytes: 5000,
      wastedBytes: 4500,
    },
  ];

  const div = renderIntoBody(
    <OverlapNetwork bundles={manyBundles} duplicates={duplicates} />
  );

  // Orphan candidate must be excluded because neither of its bundles is in the capped top 10
  expect(div.textContent).not.toContain("orphan-candidate.js");
  expect(div.textContent).toContain("connected.js");
  expect(div.textContent).toContain("10 of 12 bundles");

  // Keyboard Enter focuses a bundle donut
  const donut = div.querySelector<SVGGElement>(".overlap-node");
  if (!donut) throw new Error("expected bundle donut");
  act(() => {
    donut.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  });
  expect(div.textContent).toContain("Clear focus");
});
