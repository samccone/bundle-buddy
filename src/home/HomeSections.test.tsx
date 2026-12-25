import fs from "node:fs";
import path from "node:path";
import { act } from "react";
import { renderIntoBody } from "../test-dom";
import Examples, { EXAMPLE_PROJECTS } from "./Examples";
import BundlerPrompts, { BUNDLER_PROMPTS } from "./BundlerPrompts";
import { isProcessedImportState } from "../import/validate";
import { getProcessedState } from "../routes";
import { ImportTypes } from "../types";

afterEach(() => {
  vi.restoreAllMocks();
  window.history.replaceState(null, "", "/");
});

it("ships valid ProcessedImportState JSON without leaked local paths for every example", () => {
  for (const example of EXAMPLE_PROJECTS) {
    const filePath = path.resolve(
      process.cwd(),
      "public/examples",
      example.fileName
    );
    expect(fs.existsSync(filePath)).toBe(true);
    const raw = fs.readFileSync(filePath, "utf8");
    expect(raw).not.toMatch(/(?:^|["/\\])(Users|Volumes|var\/folders)\//i);
    const data = JSON.parse(raw);
    expect(isProcessedImportState(data)).toBe(true);
    expect(data.trimmedNetwork.nodes.length).toBeGreaterThan(0);
    expect(data.rollups.value).toBeGreaterThan(0);
  }
});

it("loads an open-source example on click, scrolls to top, and navigates to /bundle", async () => {
  const sampleData = JSON.parse(
    fs.readFileSync(
      path.resolve(process.cwd(), "public/examples/d3-esbuild-multichunk.json"),
      "utf8"
    )
  );
  vi.spyOn(globalThis, "fetch").mockResolvedValue({
    ok: true,
    status: 200,
    json: async () => sampleData,
  } as Response);
  const scrollSpy = vi.spyOn(window, "scrollTo").mockImplementation(() => {});

  const div = renderIntoBody(<Examples />);
  const btn = div.querySelector<HTMLButtonElement>(".example-open-btn");
  if (!btn) throw new Error("expected example open button");

  act(() => btn.click());
  await vi.waitFor(async () => {
    await act(async () => {});
    expect(window.location.pathname).toBe("/bundle");
  });

  expect(scrollSpy).toHaveBeenCalledWith(0, 0);
  const state = getProcessedState(window.history.state);
  expect(state?.crossBundleDuplicates?.length).toBeGreaterThan(0);
});

it("surfaces an inline alert on HTTP error or malformed example JSON", async () => {
  vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
    ok: false,
    status: 500,
    json: async () => ({}),
  } as Response);

  const div = renderIntoBody(<Examples />);
  const btn = div.querySelector<HTMLButtonElement>(".example-open-btn");
  if (!btn) throw new Error("expected example open button");

  act(() => btn.click());
  await vi.waitFor(async () => {
    await act(async () => {});
    expect(div.querySelector("[role='alert']")?.textContent).toContain("HTTP 500");
  });
  expect(window.location.pathname).toBe("/");

  // Shallow malformed payload must be rejected by isProcessedImportState
  vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
    ok: true,
    status: 200,
    json: async () => ({
      trimmedNetwork: {},
      rollups: {},
      duplicateNodeModules: [],
      hierarchy: [],
    }),
  } as Response);

  act(() => btn.click());
  await vi.waitFor(async () => {
    await act(async () => {});
    expect(div.querySelector("[role='alert']")?.textContent).toContain(
      "Invalid example dataset"
    );
  });
  expect(window.location.pathname).toBe("/");
});

it("renders a quick-start CTA prompt for every ImportTypes bundler and handles clipboard copy", async () => {
  const allTypes = Object.values(ImportTypes).sort();
  const promptTypes = BUNDLER_PROMPTS.map((p) => p.type).sort();
  expect(promptTypes).toEqual(allTypes);

  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", {
    value: { writeText },
    configurable: true,
  });

  const selectedCalls: number[] = [];
  const div = renderIntoBody(
    <BundlerPrompts onSelectBundler={() => selectedCalls.push(1)} />
  );
  const cards = div.querySelectorAll(".prompt-card");
  expect(cards.length).toBe(allTypes.length);

  // Copy button writes command and updates text + live region
  const copyBtn = div.querySelector<HTMLButtonElement>(".prompt-copy-btn");
  if (!copyBtn) throw new Error("expected copy button");
  act(() => copyBtn.click());
  await vi.waitFor(async () => {
    await act(async () => {});
    expect(copyBtn.textContent).toBe("Copied");
  });
  expect(writeText).toHaveBeenCalledTimes(1);

  // Clicking a CTA link invokes onSelectBundler
  const ctaLink = div.querySelector<HTMLAnchorElement>(".prompt-cta-link");
  if (!ctaLink) throw new Error("expected CTA link");
  act(() => ctaLink.click());
  expect(selectedCalls.length).toBe(1);
});
