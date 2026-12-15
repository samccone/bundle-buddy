import React from "react";
import ReactDOM from "react-dom";
import { act } from "react-dom/test-utils";
import Bundle from "./Bundle";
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
  const div = document.createElement("div");
  document.body.appendChild(div);
  try {
    act(() => {
      ReactDOM.render(<Bundle {...STATE} />, div);
    });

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
  } finally {
    ReactDOM.unmountComponentAtNode(div);
    div.remove();
  }
});
