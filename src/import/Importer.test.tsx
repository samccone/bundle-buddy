import { act } from "react";
import { renderIntoBody } from "../test-dom";
import Importer from "./Importer";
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
