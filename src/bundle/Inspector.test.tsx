import { act } from "react";
import { renderIntoBody } from "../test-dom";
import ImportPaths, { findImportChains } from "./ImportPaths";
import SourceViewer, { formatLineRanges } from "./SourceViewer";
import Analyze from "./Analyze";
import { BundleSummary, TrimmedDataNode } from "../types";

function makeNode(
  id: string,
  overrides: Partial<TrimmedDataNode> = {}
): TrimmedDataNode {
  return {
    id,
    totalBytes: 100,
    directory: id.includes("/") ? id.slice(0, id.indexOf("/")) : "No Directory",
    fileName: id.slice(id.lastIndexOf("/") + 1),
    text: id,
    requiredBy: [],
    requires: [],
    transitiveRequiredBy: [],
    transitiveRequires: [],
    transitiveRequiresSize: 0,
    ...overrides,
  };
}

it("finds shortest cycle-safe import chains from entrypoints to target", () => {
  const nodes = [
    makeNode("src/entry-a.js", { requires: ["src/mid.js"] }),
    makeNode("src/entry-b.js", { requires: ["src/target.js"] }),
    makeNode("src/mid.js", {
      requiredBy: ["src/entry-a.js", "src/target.js"],
      requires: ["src/target.js"],
    }),
    makeNode("src/target.js", {
      requiredBy: ["src/mid.js", "src/entry-b.js"],
      requires: ["src/mid.js"],
    }),
  ];

  const chains = findImportChains(nodes, "src/target.js");
  expect(chains).toEqual([
    ["src/entry-b.js", "src/target.js"],
    ["src/entry-a.js", "src/mid.js", "src/target.js"],
  ]);
});

it("compresses sorted and unsorted line numbers into compact ranges before capping", () => {
  expect(formatLineRanges([])).toBe("");
  expect(formatLineRanges([1])).toBe("1");
  expect(formatLineRanges([1, 2, 3, 5, 8, 9, 10, 5])).toBe("1-3, 5, 8-10");
  // Contiguous 50-line run must compress to "1-50", not "1-12, …"
  const fifty = Array.from({ length: 50 }, (_, i) => i + 1);
  expect(formatLineRanges(fifty, 8)).toBe("1-50");
  // Disjoint ranges are capped at maxRanges
  expect(formatLineRanges([1, 3, 5, 7, 9], 3)).toBe("1, 3, 5, …");
});

it("bounds BFS work on a dense 12-node cyclic clique with zero entrypoints", () => {
  const ids = Array.from({ length: 12 }, (_, i) => `src/n${i}.js`);
  const clique = ids.map((id) =>
    makeNode(id, {
      requiredBy: ids.filter((other) => other !== id),
      requires: ids.filter((other) => other !== id),
    })
  );
  const start = performance.now();
  const chains = findImportChains(clique, "src/n0.js");
  expect(chains).toEqual([]);
  expect(performance.now() - start).toBeLessThan(500);
});

it("renders SourceViewer with line-by-line bundle gutter and unused line dimming", () => {
  const div = renderIntoBody(
    <SourceViewer
      selected="src/shared.js"
      sourceCoverage={{
        "src/shared.js": {
          content: "export const a = 1;\nexport const unused = 2;\nexport const b = 3;",
          bundleLines: {
            "main.js.map": [1, 3],
            "admin.js.map": [1],
          },
        },
      }}
    />
  );

  const rows = div.querySelectorAll("tbody tr");
  expect(rows.length).toBe(3);
  // Line 1 is in 2 bundles
  expect(rows[0].querySelector(".source-gutter-hit")?.textContent).toBe("2");
  expect(rows[0].classList.contains("source-line-used")).toBe(true);
  // Line 2 is unused (0 bundles)
  expect(rows[1].querySelector(".source-gutter-hit")?.textContent).toBe("");
  expect(rows[1].classList.contains("source-line-unused")).toBe(true);
  // Line 3 is in 1 bundle
  expect(rows[2].querySelector(".source-gutter-hit")?.textContent).toBe("1");
});

it("supports search and bundle filtering in Analyze and switching inspector tabs", () => {
  const bundles: BundleSummary[] = [
    {
      name: "main.js",
      totalBytes: 200,
      uniqueBytes: 100,
      duplicateBytes: 100,
      sharedWith: ["admin.js"],
      overlapBuckets: [
        { bundleCount: 1, bytes: 100 },
        { bundleCount: 2, bytes: 100 },
      ],
    },
    {
      name: "admin.js",
      totalBytes: 150,
      uniqueBytes: 50,
      duplicateBytes: 100,
      sharedWith: ["main.js"],
      overlapBuckets: [
        { bundleCount: 1, bytes: 50 },
        { bundleCount: 2, bytes: 100 },
      ],
    },
  ];

  const nodes = [
    makeNode("src/entry.js", {
      totalBytes: 100,
      requires: ["src/shared.js"],
      bundles: ["main.js"],
    }),
    makeNode("src/shared.js", {
      totalBytes: 100,
      requiredBy: ["src/entry.js"],
      bundles: ["admin.js", "main.js"],
    }),
    makeNode("src/admin-only.js", {
      totalBytes: 50,
      bundles: ["admin.js"],
    }),
  ];

  const selectedCalls: Array<string | null> = [];
  const div = renderIntoBody(
    <Analyze
      total={250}
      network={{
        nodes,
        edges: [{ fileName: "src/entry.js", imported: "src/shared.js" }],
      }}
      hierarchy={[
        { parent: "", name: "rootNode" },
        { parent: "rootNode", name: "src/entry.js", totalBytes: 100 },
        { parent: "rootNode", name: "src/shared.js", totalBytes: 100 },
        { parent: "rootNode", name: "src/admin-only.js", totalBytes: 50 },
      ]}
      directoryColors={{ src: "#cbe3df" }}
      svgDirectoryColors={{ src: "#cbe3df" }}
      directories={["src"]}
      selected="src/shared.js"
      changeSelected={(val) => selectedCalls.push(val)}
      bundles={bundles}
      sourceCoverage={{
        "src/shared.js": {
          content: "export const shared = true;",
          bundleLines: { "main.js": [1], "admin.js": [1] },
        },
      }}
    />
  );

  // Should NOT render a stray "0" when withNodeModules is 0
  expect(div.querySelector(".header")?.textContent).not.toContain("0");

  // Search filter narrows table rows
  const searchInput = div.querySelector<HTMLInputElement>(".file-filter-input");
  if (!searchInput) throw new Error("expected search input");
  const nativeSetter = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    "value"
  )?.set;
  act(() => {
    nativeSetter?.call(searchInput, "admin-only");
    searchInput.dispatchEvent(new Event("input", { bubbles: true }));
  });
  expect(div.querySelectorAll("table.Table tbody tr").length).toBe(1);

  // Switch to "Why Is This Here?" tab and click entrypoint breadcrumb
  const tabs = Array.from(div.querySelectorAll<HTMLButtonElement>("[role='tab']"));
  const pathsTab = tabs.find((t) => t.textContent?.includes("Why Is This Here"));
  if (!pathsTab) throw new Error("expected paths tab");
  act(() => pathsTab.click());
  const stepBtn = div.querySelector<HTMLButtonElement>(".import-chain-step");
  if (!stepBtn) throw new Error("expected import chain step button");
  expect(stepBtn.textContent).toBe("src/entry.js");
  act(() => stepBtn.click());
  expect(selectedCalls).toContain("src/entry.js");

  // Switch to "Source Coverage" tab via keyboard ArrowRight from first tab
  act(() => tabs[0].click());
  act(() => {
    tabs[0].focus();
    tabs[0].dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true })
    );
  });
  expect(document.activeElement).toBe(tabs[1]);
  act(() => {
    tabs[1].dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true })
    );
  });
  expect(document.activeElement).toBe(tabs[2]);
  expect(div.textContent).toContain("export const shared = true;");

  // Close inspector button deselects
  const closeBtn = div.querySelector<HTMLButtonElement>(".inspector-close");
  if (!closeBtn) throw new Error("expected close button");
  act(() => closeBtn.click());
  expect(selectedCalls[selectedCalls.length - 1]).toBeNull();
});

it("renders empty-state message in ImportPaths for root entrypoints", () => {
  const div = renderIntoBody(
    <ImportPaths
      selected="src/entry.js"
      nodes={[makeNode("src/entry.js")]}
      onSelect={() => {}}
    />
  );
  expect(div.textContent).toContain("no incoming importers");
});
