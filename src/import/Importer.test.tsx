import { act } from "react";
import { renderIntoBody } from "../test-dom";
import Importer from "./Importer";
import ImportSelector from "./ImportSelector";
import { buildImportErrorReport } from "./process_imports";
import { getProcessedState } from "../routes";
import { ImportTypes } from "../types";

function selectFiles(input: HTMLInputElement, files: File[]) {
  Object.defineProperty(input, "files", { value: files, configurable: true });
  act(() => {
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

afterEach(() => {
  window.history.replaceState(null, "", "/");
});

it("stays on the importer and renders the error when graph JSON is invalid", async () => {
  window.history.replaceState(null, "", "/webpack");
  const div = renderIntoBody(
    <Importer graphFileName="stats.json" importType={ImportTypes.WEBPACK} />
  );
  const sourcemapInput = div.querySelector<HTMLInputElement>("#sourcemap");
  const statsInput = div.querySelector<HTMLInputElement>("#stats");
  if (!sourcemapInput || !statsInput) {
    throw new Error("expected file inputs");
  }

  selectFiles(sourcemapInput, [
    new File(
      [
        JSON.stringify({
          version: 3,
          sources: ["a.js"],
          names: [],
          mappings: "AAAA",
        }),
      ],
      "main.js.map"
    ),
  ]);
  selectFiles(statsInput, [new File(["{not valid json"], "stats.json")]);

  await vi.waitFor(async () => {
    await act(async () => {});
    expect(div.textContent).toContain("stats.json Error: importing graph contents");
  });
  expect(window.location.pathname).toBe("/webpack");
});

it("includes sourcemap filenames rather than array indices in error reports", () => {
  const { importError, importErrorUri } = buildImportErrorReport(
    { sourceMapProcessError: new Error("bad map") },
    {
      graphFile: { name: "stats.json" },
      sourceMapFiles: [new File([], "a.js.map"), new File([], "b.js.map")],
    }
  );
  expect(importError).toContain("a.js.map,b.js.map");
  expect(importError).not.toMatch(/^0,1/);
  expect(decodeURIComponent(importErrorUri)).toContain("a.js.map,b.js.map");
});

it("surfaces malformed esbuild metafile and corrupt project exports inline", async () => {
  window.history.replaceState(null, "", "/esbuild");
  const importer = renderIntoBody(
    <Importer graphFileName="esbuild.json" importType={ImportTypes.ESBUILD} />
  );
  const statsInput = importer.querySelector<HTMLInputElement>("#stats");
  if (!statsInput) throw new Error("expected stats input");
  selectFiles(statsInput, [new File(["{not json"], "esbuild.json")]);
  await vi.waitFor(async () => {
    await act(async () => {});
    expect(importer.textContent).toContain("esbuild.json");
    expect(importer.querySelector(".error")).not.toBeNull();
  });
  expect(window.location.pathname).toBe("/esbuild");

  selectFiles(statsInput, [
    new File([JSON.stringify({ errors: [], warnings: [] })], "result.json"),
  ]);
  await vi.waitFor(async () => {
    await act(async () => {});
    expect(importer.textContent).toContain("result.json");
    expect(importer.querySelector(".error")?.textContent).toContain(
      "esbuild metafile"
    );
  });
  expect(window.location.pathname).toBe("/esbuild");

  window.history.replaceState(null, "", "/");
  const selector = renderIntoBody(<ImportSelector />);
  const existing = selector.querySelector<HTMLInputElement>("input[accept='.json']");
  if (!existing) throw new Error("expected existing import input");
  selectFiles(existing, [new File(["not deflated data"], "broken.json")]);
  await vi.waitFor(async () => {
    await act(async () => {});
    expect(selector.querySelector(".error")?.textContent).toContain("broken.json");
  });
  expect(window.location.pathname).toBe("/");
});

it("imports sourcemaps-only directly into /bundle with per-bundle overlap and sourceCoverage", async () => {
  window.history.replaceState(null, "", "/sourcemaps");
  const importer = renderIntoBody(
    <Importer graphFileName="" importType={ImportTypes.SOURCEMAPS} />
  );
  expect(importer.querySelector("#stats")).toBeNull();
  const sourcemapInput = importer.querySelector<HTMLInputElement>("#sourcemap");
  if (!sourcemapInput) throw new Error("expected sourcemap input");

  selectFiles(sourcemapInput, [
    new File(
      [
        JSON.stringify({
          version: 3,
          sources: ["app/src/shared.js", "app/src/a.js"],
          sourcesContent: ["export const x = 1;", "console.log(1);"],
          names: [],
          mappings: "AAAA,KCAA",
        }),
      ],
      "chunk-a.js.map"
    ),
    new File(
      [
        JSON.stringify({
          version: 3,
          sources: ["app/src/shared.js", "app/src/b.js"],
          sourcesContent: ["export const x = 1;", "console.log(2);"],
          names: [],
          mappings: "AAAA,GCAA",
        }),
      ],
      "chunk-b.js.map"
    ),
  ]);

  await vi.waitFor(async () => {
    await act(async () => {});
    expect(window.location.pathname).toBe("/bundle");
  });

  const state = getProcessedState(window.history.state);
  expect(state?.rollups.bundles?.map((b) => b.name).sort()).toEqual([
    "chunk-a.js.map",
    "chunk-b.js.map",
  ]);
  expect(state?.crossBundleDuplicates?.length).toBe(1);
  expect(state?.crossBundleDuplicates?.[0].fileName).toBe("shared.js");
  expect(state?.sourceCoverage?.["shared.js"]?.content).toBe(
    "export const x = 1;"
  );
});

it("preserves single-file and shared-prefix filenames and surfaces errors in sourcemaps-only mode", async () => {
  window.history.replaceState(null, "", "/sourcemaps");
  const importer = renderIntoBody(
    <Importer graphFileName="" importType={ImportTypes.SOURCEMAPS} />
  );
  const sourcemapInput = importer.querySelector<HTMLInputElement>("#sourcemap");
  if (!sourcemapInput) throw new Error("expected sourcemap input");

  // Single-source map must NOT erase its filename to ""
  selectFiles(sourcemapInput, [
    new File(
      [
        JSON.stringify({
          version: 3,
          sources: ["src/index.js"],
          names: [],
          mappings: "AAAA",
        }),
      ],
      "single.js.map"
    ),
  ]);
  await vi.waitFor(async () => {
    await act(async () => {});
    expect(window.location.pathname).toBe("/bundle");
  });
  const singleState = getProcessedState(window.history.state);
  expect(singleState?.trimmedNetwork.nodes.map((n) => n.id)).toEqual([
    "src/index.js",
  ]);
  expect(singleState?.hierarchy.length).toBeGreaterThan(1);

  // Shared filename prefix (entry-a.js / entry-b.js) must only strip directory prefix
  window.history.replaceState(null, "", "/sourcemaps");
  selectFiles(sourcemapInput, [
    new File(
      [
        JSON.stringify({
          version: 3,
          sources: ["src/entry-a.js", "src/entry-b.js"],
          names: [],
          mappings: "AAAA,KCAA",
        }),
      ],
      "entries.js.map"
    ),
  ]);
  await vi.waitFor(async () => {
    await act(async () => {});
    expect(window.location.pathname).toBe("/bundle");
  });
  const prefixState = getProcessedState(window.history.state);
  expect(prefixState?.trimmedNetwork.nodes.map((n) => n.id).sort()).toEqual([
    "entry-a.js",
    "entry-b.js",
  ]);

  // Corrupt sourcemap stays on /sourcemaps and renders inline error
  window.history.replaceState(null, "", "/sourcemaps");
  selectFiles(sourcemapInput, [new File(["{corrupt"], "bad.js.map")]);
  await vi.waitFor(async () => {
    await act(async () => {});
    expect(importer.querySelector(".error")?.textContent).toContain("bad.js.map");
  });
  expect(window.location.pathname).toBe("/sourcemaps");
});

it("validates Vite graph.json shape and navigates to /vite/resolve on valid inputs", async () => {
  window.history.replaceState(null, "", "/vite");
  const importer = renderIntoBody(
    <Importer graphFileName="graph.json" importType={ImportTypes.VITE} />
  );
  const sourcemapInput = importer.querySelector<HTMLInputElement>("#sourcemap");
  const statsInput = importer.querySelector<HTMLInputElement>("#stats");
  if (!sourcemapInput || !statsInput) throw new Error("expected file inputs");

  selectFiles(sourcemapInput, [
    new File(
      [
        JSON.stringify({
          version: 3,
          sources: ["src/a.js", "src/b.js"],
          names: [],
          mappings: "AAAA,KCAA",
        }),
      ],
      "main.js.map"
    ),
  ]);

  // Non-array JSON must fail validation instead of silently succeeding
  selectFiles(statsInput, [new File([JSON.stringify("hello")], "graph.json")]);
  await vi.waitFor(async () => {
    await act(async () => {});
    expect(importer.querySelector(".error")?.textContent).toContain("graph JSON");
  });
  expect(window.location.pathname).toBe("/vite");

  // Valid graph.json navigates to /vite/resolve
  selectFiles(statsInput, [
    new File(
      [JSON.stringify([{ source: "src/a.js", target: "src/b.js" }])],
      "graph.json"
    ),
  ]);
  await vi.waitFor(async () => {
    await act(async () => {});
    expect(window.location.pathname).toBe("/vite/resolve");
  });
});

it("imports Rolldown analyze-data.json and Bun metafile.json without sourcemaps", async () => {
  window.history.replaceState(null, "", "/rolldown");
  const rdImporter = renderIntoBody(
    <Importer
      graphFileName="analyze-data.json"
      importType={ImportTypes.ROLLDOWN}
    />
  );
  expect(rdImporter.querySelector("#sourcemap")).toBeNull();
  const rdInput = rdImporter.querySelector<HTMLInputElement>("#stats");
  if (!rdInput) throw new Error("expected stats input");

  selectFiles(rdInput, [
    new File(
      [
        JSON.stringify({
          chunks: [{ name: "main.js", size: 100, moduleIndices: [0, 1] }],
          modules: [
            { path: "src/app.js", size: 60 },
            { path: "src/util.js", size: 40, importers: [0] },
          ],
        }),
      ],
      "analyze-data.json"
    ),
  ]);
  await vi.waitFor(async () => {
    await act(async () => {});
    expect(window.location.pathname).toBe("/rolldown/resolve");
  });

  window.history.replaceState(null, "", "/bun");
  const bunImporter = renderIntoBody(
    <Importer graphFileName="metafile.json" importType={ImportTypes.BUN} />
  );
  expect(bunImporter.querySelector("#sourcemap")).toBeNull();
  const bunInput = bunImporter.querySelector<HTMLInputElement>("#stats");
  if (!bunInput) throw new Error("expected stats input");

  selectFiles(bunInput, [
    new File(
      [
        JSON.stringify({
          inputs: { "src/a.ts": { bytes: 50, imports: [] } },
          outputs: {
            "dist/a.js": { bytes: 60, inputs: { "src/a.ts": { bytesInOutput: 50 } } },
          },
        }),
      ],
      "metafile.json"
    ),
  ]);
  await vi.waitFor(async () => {
    await act(async () => {});
    expect(window.location.pathname).toBe("/bun/resolve");
  });
});
