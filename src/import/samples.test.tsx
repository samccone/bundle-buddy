import fs from "node:fs";
import path from "node:path";
import { act } from "react";
import { renderIntoBody } from "../test-dom";
import { getProcessedState } from "../routes";
import { ImportTypes } from "../types";
import Importer from "./Importer";
import ImportSelector from "./ImportSelector";
import { BUNDLER_SAMPLES, getBundlerSample, loadBundlerSample } from "./samples";

function mockDiskFetch() {
  return vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
    const reqPath = String(input).replace(/^\//, "");
    const abs = path.resolve(process.cwd(), reqPath);
    if (!fs.existsSync(abs)) {
      return new Response("not found", { status: 404 });
    }
    return new Response(fs.readFileSync(abs, "utf8"), { status: 200 });
  });
}

afterEach(() => {
  vi.restoreAllMocks();
  window.history.replaceState(null, "", "/");
});

it("exposes samples for rspack, rollup, parcel, and esbuild (excluding webpack)", () => {
  expect(BUNDLER_SAMPLES.map((s) => s.id)).toEqual([
    ImportTypes.RSPACK,
    ImportTypes.ROLLUP,
    ImportTypes.PARCEL,
    ImportTypes.ESBUILD,
  ]);
  expect(getBundlerSample(ImportTypes.WEBPACK)).toBeUndefined();
});

it.each([
  [ImportTypes.RSPACK, 30],
  [ImportTypes.ROLLUP, 348],
  [ImportTypes.PARCEL, 81],
  [ImportTypes.ESBUILD, 1199],
])("loads and resolves the real %s sample straight to ProcessedImportState", async (id, expectedNodes) => {
  mockDiskFetch();
  const sample = getBundlerSample(id);
  if (!sample) throw new Error(`missing sample ${id}`);
  const result = await loadBundlerSample(sample);
  expect(result.trimmedNetwork.nodes.length).toBe(expectedNodes);
  expect(result.rollups.value).toBeGreaterThan(0);
  expect(result.hierarchy.length).toBeGreaterThan(1);
});

it("fails loudly when a sample asset returns non-OK HTTP status", async () => {
  vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("", { status: 404 }));
  const sample = getBundlerSample(ImportTypes.ESBUILD);
  if (!sample) throw new Error("missing esbuild sample");
  await expect(loadBundlerSample(sample)).rejects.toThrow("HTTP 404");
});

it("renders 4 sample buttons on Step 1 and navigates straight to /bundle on click", async () => {
  mockDiskFetch();
  const div = renderIntoBody(<ImportSelector />);
  const sampleButtons = Array.from(
    div.querySelectorAll<HTMLButtonElement>(".sample-bar button")
  );
  expect(sampleButtons.map((b) => b.textContent)).toEqual([
    "Rspack",
    "Rollup",
    "Parcel",
    "ESBuild",
  ]);

  act(() => sampleButtons[0].click());
  await vi.waitFor(async () => {
    await act(async () => {});
    expect(window.location.pathname).toBe("/bundle");
  });
  expect(getProcessedState(window.history.state)?.trimmedNetwork.nodes.length).toBe(30);
});

it("shows Try sample in Step 2 for sampled bundlers only and skips Step 3", async () => {
  mockDiskFetch();
  const wp = renderIntoBody(
    <Importer graphFileName="stats.json" importType={ImportTypes.WEBPACK} />
  );
  expect(wp.querySelector(".sample-button")).toBeNull();

  window.history.replaceState(null, "", "/rspack");
  const rspack = renderIntoBody(
    <Importer graphFileName="stats.json" importType={ImportTypes.RSPACK} />
  );
  const btn = rspack.querySelector<HTMLButtonElement>(".sample-button");
  if (!btn) throw new Error("expected sample button");
  expect(btn.textContent).toBe("Try Rspack sample");

  act(() => btn.click());
  await vi.waitFor(async () => {
    await act(async () => {});
    expect(window.location.pathname).toBe("/bundle");
  });
  expect(getProcessedState(window.history.state)?.trimmedNetwork.nodes.length).toBe(30);
});

it("surfaces sample fetch errors inline in Step 1 and Step 2", async () => {
  vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("", { status: 500 }));
  const selector = renderIntoBody(<ImportSelector />);
  const step1Btn = selector.querySelector<HTMLButtonElement>(".sample-bar button");
  if (!step1Btn) throw new Error("expected step 1 sample button");
  act(() => step1Btn.click());
  await vi.waitFor(async () => {
    await act(async () => {});
    expect(selector.querySelector(".error")?.textContent).toContain("HTTP 500");
  });

  const importer = renderIntoBody(
    <Importer graphFileName="esbuild.json" importType={ImportTypes.ESBUILD} />
  );
  const step2Btn = importer.querySelector<HTMLButtonElement>(".sample-button");
  if (!step2Btn) throw new Error("expected step 2 sample button");
  act(() => step2Btn.click());
  await vi.waitFor(async () => {
    await act(async () => {});
    expect(importer.querySelector(".error")?.textContent).toContain("HTTP 500");
  });
});

it("does not hijack navigation if user clicks another bundler while Step 1 sample is loading", async () => {
  let resolveFetch: ((res: Response) => void) | undefined;
  vi.spyOn(globalThis, "fetch").mockImplementation(
    () =>
      new Promise<Response>((resolve) => {
        resolveFetch = resolve;
      })
  );
  const selector = renderIntoBody(<ImportSelector />);
  const esbuildBtn = Array.from(
    selector.querySelectorAll<HTMLButtonElement>(".sample-bar button")
  ).find((b) => b.textContent === "ESBuild");
  const rollupLink = selector.querySelector<HTMLAnchorElement>("a[href='/rollup']");
  if (!esbuildBtn || !rollupLink) throw new Error("expected controls");

  act(() => esbuildBtn.click());
  expect(esbuildBtn.disabled).toBe(true);
  act(() => rollupLink.click());
  expect(window.location.pathname).toBe("/rollup");

  const meta = fs.readFileSync(path.resolve(process.cwd(), "samples/esbuild/stats.json"), "utf8");
  await act(async () => {
    resolveFetch?.(new Response(meta, { status: 200 }));
  });
  await vi.waitFor(async () => {
    await act(async () => {});
    expect(esbuildBtn.disabled).toBe(false);
  });
  expect(window.location.pathname).toBe("/rollup");
});
