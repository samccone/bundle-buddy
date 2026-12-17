import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderIntoBody } from "../test-dom";
import Resolve from "./Resolve";
import { getProcessedState, getResolveState } from "../routes";

function setInput(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    "value"
  )?.set;
  act(() => {
    setter?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

function submitRule(
  form: HTMLFormElement,
  rule: { stripPrefix?: string; pattern?: string; replacement?: string }
) {
  for (const [name, value] of Object.entries(rule)) {
    const input = form.querySelector<HTMLInputElement>(`input[name='${name}']`);
    if (!input) throw new Error(`missing input ${name}`);
    setInput(input, value);
  }
  act(() => {
    form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  });
}

afterEach(() => {
  window.history.replaceState(null, "", "/");
});

it("hides webpack/runtime files from unresolved list while keeping their bytes", () => {
  window.history.replaceState(null, "", "/");
  const div = renderIntoBody(
    <Resolve
      graphEdges={[{ source: "src/index.js", target: "src/util.js" }]}
      processedBundle={{
        totalBytes: 570,
        files: {
          "webpack://app/src/index.js": { totalBytes: 100 },
          "webpack://app/src/util.js": { totalBytes: 200 },
          "webpack://app/webpack/runtime/define_property_getters": {
            totalBytes: 120
          },
          "webpack://app/my-webpack/runtime/keep.js": { totalBytes: 150 }
        }
      }}
    />
  );

  const summary = div.querySelector("small");
  expect(summary?.textContent).toContain(
    "1 source map files of 3 total need resolving"
  );
  const unmatchedItems = Array.from(
    div.querySelectorAll("ul")[0].children
  ).map(el => el.textContent);
  expect(unmatchedItems).toEqual(["my-webpack/runtime/keep.js"]);

  const button = div.querySelector("button.good");
  if (!(button instanceof HTMLButtonElement)) {
    throw new Error("expected submit button");
  }
  act(() => {
    button.click();
  });

  expect(window.location.pathname).toBe("/bundle");
  const processed = getProcessedState(window.history.state);
  expect(processed?.rollups.value).toBe(570);
  expect(
    processed?.trimmedNetwork.nodes.find(
      n => n.id === "webpack/runtime/define_property_getters"
    )?.totalBytes
  ).toBe(120);
});

it("applies stripPrefix before regex replace, ignores empty pattern, and rejects invalid regex inline", () => {
  window.history.replaceState(null, "", "/webpack/resolve");
  const div = renderIntoBody(
    <Resolve
      graphEdges={[{ source: "src/app.js", target: "src/util.js" }]}
      processedBundle={{
        totalBytes: 300,
        files: {
          "pkg/lib/app.ts": { totalBytes: 100 },
          "pkg/lib/util.ts": { totalBytes: 200 },
        },
      }}
    />
  );
  const [smForm] = Array.from(div.querySelectorAll("form"));

  // Empty pattern must not prepend replacement.
  submitRule(smForm, { replacement: "SHOULD_NOT_PREPEND/" });
  expect(Array.from(div.querySelectorAll("ul")[0].children).map((e) => e.textContent)).toEqual([
    "pkg/lib/app.ts",
    "pkg/lib/util.ts",
  ]);

  // stripPrefix runs before first-match regex replacement.
  submitRule(smForm, { stripPrefix: "pkg/", pattern: "^lib/(.+)\\.ts$", replacement: "src/$1.js" });
  expect(div.querySelector(".error")).toBeNull();
  expect(div.querySelectorAll("ul")[0].children.length).toBe(0);

  // Invalid regex surfaces inline and leaves prior valid rule active.
  submitRule(smForm, { pattern: "[unclosed" });
  expect(div.querySelector(".error")?.textContent).toBeTruthy();
  expect(div.querySelectorAll("ul")[0].children.length).toBe(0);
});

it("does not mutate graphEdges on import, avoids double-apply on remount, and checks duplicates after transform", () => {
  window.history.replaceState(null, "", "/webpack/resolve");
  // Use distinct extensions so findTrims doesn't pre-strip "old/" before the rule runs.
  const graphEdges = [{ source: "old/old/index.ts", target: "old/old/util.ts" }];
  const processedBundle = {
    totalBytes: 300,
    files: {
      "old/index.js": { totalBytes: 100 },
      "old/util.js": { totalBytes: 100 },
      "vendor/dup/index.js": { totalBytes: 50 },
      "vendor/a/node_modules/dup/index.js": { totalBytes: 50 },
    },
  };
  const first = renderIntoBody(
    <Resolve graphEdges={graphEdges} processedBundle={processedBundle} />
  );
  const [smForm, graphForm] = Array.from(first.querySelectorAll("form"));
  submitRule(smForm, { pattern: "^vendor/", replacement: "node_modules/" });
  submitRule(graphForm, { stripPrefix: "old/", pattern: "\\.ts$", replacement: ".js" });
  const savedHistoryState = window.history.state;

  const btn = first.querySelector<HTMLButtonElement>("button.good");
  if (!btn) throw new Error("expected submit button");
  act(() => btn.click());

  // Original edges stayed untouched and duplicate detection saw transformed paths.
  expect(graphEdges).toEqual([{ source: "old/old/index.ts", target: "old/old/util.ts" }]);
  const processed = getProcessedState(window.history.state);
  expect(processed?.trimmedNetwork.edges).toEqual([
    { fileName: "old/index.js", imported: "old/util.js", importedFileNames: [] },
  ]);
  expect(processed?.duplicateNodeModules).toEqual([
    { key: "dup", value: ["<PROJECT ROOT>", "a"] },
  ]);

  // Verify remounting with saved state does not double-strip "old/".
  const restored = getResolveState(savedHistoryState);
  if (!restored) throw new Error("expected saved resolve state");
  expect(restored.graphFileTransform).toEqual({
    stripPrefix: "old/",
    pattern: "\\.ts$",
    replacement: ".js",
  });
  const second = renderIntoBody(
    <Resolve
      graphEdges={restored.graphEdges}
      processedBundle={restored.processedSourceMap}
      graphFileTransform={restored.graphFileTransform}
      sourceMapFileTransform={restored.bundledFilesTransform}
    />
  );
  const graphPrefix = second.querySelectorAll<HTMLInputElement>("input[name='stripPrefix']")[1];
  expect(graphPrefix.value).toBe("old/");
  expect(second.querySelectorAll("ul")[1].children.length).toBe(0);
});

it("resets rules, draft inputs, and regex error when a new bundle arrives while mounted", () => {
  window.history.replaceState(null, "", "/webpack/resolve");
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  try {
    act(() => {
      root.render(
        <Resolve
          graphEdges={[{ source: "a.js", target: "b.js" }]}
          processedBundle={{ totalBytes: 10, files: { "old/a.js": { totalBytes: 10 } } }}
        />
      );
    });
    const form = host.querySelector("form");
    if (!form) throw new Error("expected form");
    submitRule(form, { stripPrefix: "old/" });
    submitRule(form, { pattern: "[bad" });
    expect(host.querySelector(".error")).not.toBeNull();

    // New bundle upload / popstate entry clears stale rule, draft, and error.
    act(() => {
      root.render(
        <Resolve
          graphEdges={[{ source: "x.js", target: "y.js" }]}
          processedBundle={{ totalBytes: 20, files: { "old/z.js": { totalBytes: 20 } } }}
        />
      );
    });
    expect(host.querySelector(".error")).toBeNull();
    expect(host.querySelector<HTMLInputElement>("input[name='stripPrefix']")?.value).toBe("");
    expect(host.querySelector<HTMLInputElement>("input[name='pattern']")?.value).toBe("");
    expect(Array.from(host.querySelectorAll("ul")[0].children).map((e) => e.textContent)).toEqual([
      "old/z.js",
    ]);
  } finally {
    act(() => root.unmount());
    host.remove();
  }
});
