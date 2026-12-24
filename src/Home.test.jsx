import { act } from "react";
import { renderIntoBody } from "./test-dom";
import App from "./App";
import ErrorBoundry from "./ErrorBoundry";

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

it("renders empty state on /bundle without state and navigates home", async () => {
  await import("./home/Home");
  const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    window.history.replaceState(null, "", "/bundle");
    const div = renderIntoBody(<App />);
    expect(div.textContent).toContain("No bundle is loaded in this tab");
    expect(errorSpy).not.toHaveBeenCalled();

    const homeLink = div.querySelector('.padding a[href="/"]');
    if (!homeLink) {
      throw new Error("expected Return home link");
    }
    act(() => {
      homeLink.click();
    });
    expect(window.location.pathname).toBe("/");
    await vi.waitFor(async () => {
      await act(async () => {});
      expect(div.textContent).toContain("Select the bundler you are using");
    });
    expect(errorSpy).not.toHaveBeenCalled();
  } finally {
    errorSpy.mockRestore();
  }
});

it("catches throwing children in ErrorBoundry", () => {
  function Boom() {
    throw new Error("boom");
  }
  const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    const div = renderIntoBody(
      <ErrorBoundry>
        <Boom />
      </ErrorBoundry>
    );
    expect(div.textContent).toContain("error encountered");
    expect(div.textContent).toContain("boom");
  } finally {
    errorSpy.mockRestore();
  }
});
