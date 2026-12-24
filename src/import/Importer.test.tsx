import { act } from "react";
import { renderIntoBody } from "../test-dom";
import Importer from "./Importer";
import ImportSelector from "./ImportSelector";
import { buildImportErrorReport } from "./process_imports";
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
