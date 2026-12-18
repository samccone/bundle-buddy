import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderIntoBody } from "../test-dom";
import Treemap from "./Treemap";

const HIERARCHY = [
  { parent: "", name: "rootNode" },
  { parent: "rootNode", name: "src" },
  { parent: "src", name: "src/a.js", totalBytes: 100 },
];

it("resets zoom when clicking rootNode repeatedly and tolerates stale zoom on hierarchy change", () => {
  const div = renderIntoBody(
    <Treemap hierarchy={HIERARCHY} bgColorsMap={{}} directories={["src"]} changeSelected={() => {}} />
  );
  const srcLabel = Array.from(div.querySelectorAll<HTMLElement>(".treemap__label--children")).find(
    (el) => el.textContent?.includes("src")
  );
  if (!srcLabel) throw new Error("expected src label");
  act(() => srcLabel.click());
  expect(Array.from(div.querySelectorAll("button")).map((b) => b.textContent)).toEqual([
    "rootNode",
    "src",
  ]);

  const rootBtn = div.querySelector<HTMLButtonElement>("button");
  if (!rootBtn) throw new Error("expected rootNode button");
  act(() => rootBtn.click());
  expect(div.textContent).toContain("Fully zoomed out");
  expect(div.querySelectorAll("button").length).toBe(0);

  // Clicking rootNode label in the treemap when already at root does not throw.
  const rootLabel = div.querySelector<HTMLElement>(".treemap__label--children");
  if (rootLabel) {
    act(() => rootLabel.click());
    act(() => rootLabel.click());
  }

  // Re-render with a hierarchy missing the zoomed node does not throw.
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  try {
    act(() => {
      root.render(
        <Treemap hierarchy={HIERARCHY} bgColorsMap={{}} directories={["src"]} changeSelected={() => {}} />
      );
    });
    const label = Array.from(host.querySelectorAll<HTMLElement>(".treemap__label--children")).find(
      (el) => el.textContent?.includes("src")
    );
    if (!label) throw new Error("expected src label");
    act(() => label.click());
    act(() => {
      root.render(
        <Treemap
          hierarchy={[{ parent: "", name: "rootNode" }, { parent: "rootNode", name: "other.js", totalBytes: 50 }]}
          bgColorsMap={{}}
          directories={[]}
          changeSelected={() => {}}
        />
      );
    });
    expect(host.textContent).toContain("Fully zoomed out");
  } finally {
    act(() => root.unmount());
    host.remove();
  }
});
