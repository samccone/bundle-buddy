import { act } from "react";
import { renderIntoBody } from "../test-dom";
import Bundle, { serializeForShare } from "./Bundle";
import { ProcessedImportState } from "../types";

const STATE: ProcessedImportState = {
  trimmedNetwork: {
    edges: [],
    nodes: [
      {
        id: "src/a.js",
        totalBytes: 200,
        directory: "src",
        fileName: "a.js",
        text: "src/a.js",
        requiredBy: [],
        requires: [],
        transitiveRequiredBy: [],
        transitiveRequires: [],
        transitiveRequiresSize: 0,
      },
    ],
  },
  hierarchy: [
    { parent: "", name: "rootNode" },
    { parent: "rootNode", name: "src/a.js", totalBytes: 200 },
  ],
  rollups: {
    value: 200,
    fileTypes: [],
    directories: [{ name: "src", pct: 1, totalBytes: 200 }],
  },
  duplicateNodeModules: [],
};

afterEach(() => {
  window.history.replaceState(null, "", "/");
});

it("preserves other query params and history.state on select/deselect and syncs on popstate", () => {
  window.history.replaceState({ route: "bundle" }, "", "/dev?view=bundle");
  const div = renderIntoBody(<Bundle {...STATE} />);

  const row = div.querySelector<HTMLTableRowElement>("tbody tr");
  if (!row) throw new Error("expected table row");

  act(() => row.click());
  expect(window.location.search).toBe("?view=bundle&selected=src%2Fa.js");
  expect(window.history.state).toEqual({ route: "bundle" });
  expect(row.classList.contains("selected")).toBe(true);

  act(() => row.click());
  expect(window.location.search).toBe("?view=bundle");
  expect(row.classList.contains("selected")).toBe(false);

  act(() => {
    window.history.replaceState(
      { route: "bundle" },
      "",
      "/dev?view=bundle&selected=src%2Fa.js"
    );
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  expect(row.classList.contains("selected")).toBe(true);
});

it("renders with empty nodes and does not mutate network.nodes order", () => {
  expect(() =>
    renderIntoBody(
      <Bundle
        {...STATE}
        trimmedNetwork={{ nodes: [], edges: [] }}
        rollups={{ value: 0, fileTypes: [], directories: [] }}
      />
    )
  ).not.toThrow();

  const small = { ...STATE.trimmedNetwork.nodes[0], id: "small.js", totalBytes: 10 };
  const big = { ...STATE.trimmedNetwork.nodes[0], id: "big.js", totalBytes: 500 };
  const nodes = [small, big];
  renderIntoBody(
    <Bundle
      {...STATE}
      trimmedNetwork={{ nodes, edges: [] }}
    />
  );
  expect(nodes.map((n) => n.id)).toEqual(["small.js", "big.js"]);
});

it("strips sourceCoverage when serializing for share while preserving crossBundleDuplicates", () => {
  const shared = serializeForShare({
    ...STATE,
    crossBundleDuplicates: [
      {
        fileName: "src/a.js",
        bundles: [
          { name: "main.js", bytes: 100 },
          { name: "chunk.js", bytes: 100 },
        ],
        totalBytes: 200,
        wastedBytes: 100,
      },
    ],
    sourceCoverage: {
      "src/a.js": {
        content: "secret proprietary code",
        bundleLines: { "main.js": [1] },
      },
    },
  });

  expect("sourceCoverage" in shared).toBe(false);
  expect(shared.crossBundleDuplicates).toHaveLength(1);
});
