import { act } from "react";
import { renderIntoBody } from "./test-dom";
import App from "./App";

afterEach(() => {
  window.history.replaceState(null, "", "/");
});

it("renders without crashing", async () => {
  await import("./home/Home");
  const div = renderIntoBody(<App />);
  await vi.waitFor(async () => {
    await act(async () => {});
    expect(div.textContent).toContain("Bundle Buddy");
  });
});
