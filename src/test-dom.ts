import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach } from "vitest";

const mounted: Array<{ root: Root; div: HTMLDivElement }> = [];

export function renderIntoBody(element: ReactElement): HTMLDivElement {
  const div = document.createElement("div");
  document.body.appendChild(div);
  const root = createRoot(div);
  mounted.push({ root, div });
  act(() => {
    root.render(element);
  });
  return div;
}

afterEach(() => {
  for (let entry = mounted.pop(); entry; entry = mounted.pop()) {
    const { root, div } = entry;
    act(() => {
      root.unmount();
    });
    div.remove();
  }
});
