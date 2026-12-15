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

it("catches missing /bundle state in ErrorBoundry", () => {
  const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    window.history.replaceState(null, "", "/bundle");
    const div = renderIntoBody(<App />);
    expect(div.textContent).toContain("error encountered");
    expect(div.textContent).toContain("invalid state");
  } finally {
    errorSpy.mockRestore();
  }
});
