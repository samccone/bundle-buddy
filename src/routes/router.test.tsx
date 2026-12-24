import { act } from "react";
import { renderIntoBody } from "../test-dom";
import {
  getProcessedState,
  getResolveState,
  navigateToBundle,
  navigateToResolve,
} from "./index";
import { Link, NavLink, matchesPrefix, useLocation } from "./router";

function Harness() {
  const { pathname, search } = useLocation();
  return (
    <div>
      <span data-testid="loc">{`${pathname}${search}`}</span>
      <Link to="/dev?view=header">dev</Link>
      <NavLink to="/webpack" className="no-link-underline">
        webpack
      </NavLink>
    </div>
  );
}

afterEach(() => {
  window.history.replaceState(null, "", "/");
});

it.each([
  ["/", "/", true],
  ["/webpack", "/", false],
  ["/webpack", "/webpack", true],
  ["/webpack/resolve", "/webpack", true],
  ["/webpack2", "/webpack", false],
  ["/rspack", "/webpack", false],
])("matchesPrefix(%s, %s) === %s", (pathname, prefix, expected) => {
  expect(matchesPrefix(pathname, prefix)).toBe(expected);
});

it("navigates on plain clicks, ignores modified clicks, tracks active links, and responds to popstate", () => {
  const div = renderIntoBody(<Harness />);

  const loc = () => div.querySelector("[data-testid='loc']")?.textContent;
  const [devLink, webpackLink] = Array.from(div.querySelectorAll("a"));

  let preventedByLink = true;
  window.addEventListener(
    "click",
    (e) => {
      preventedByLink = e.defaultPrevented;
      e.preventDefault();
    },
    { once: true }
  );
  act(() => {
    devLink.dispatchEvent(
      new MouseEvent("click", { bubbles: true, cancelable: true, metaKey: true })
    );
  });
  expect(preventedByLink).toBe(false);
  expect(loc()).toBe("/");

  act(() => devLink.click());
  expect(loc()).toBe("/dev?view=header");

  act(() => webpackLink.click());
  expect(loc()).toBe("/webpack");
  expect(webpackLink.classList.contains("active")).toBe(true);
  expect(webpackLink.getAttribute("aria-current")).toBe("page");

  const sampleState = {
    graphEdges: [],
    processedSourceMap: { files: {}, totalBytes: 0 },
  };
  act(() => navigateToResolve("/webpack/resolve", sampleState));
  expect(webpackLink.classList.contains("active")).toBe(true);
  expect(getResolveState(window.history.state)).toBe(sampleState);

  act(() => {
    window.history.replaceState(null, "", "/rspack");
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  expect(loc()).toBe("/rspack");
  expect(webpackLink.classList.contains("active")).toBe(false);
  expect(webpackLink.getAttribute("aria-current")).toBeNull();
  expect(getResolveState(window.history.state)).toBeUndefined();
});

it.each([null, undefined, "str", 123, {}, { route: "bundle" }, { route: "resolve" }])(
  "getResolveState rejects non-resolve history state %p",
  (state) => {
    expect(getResolveState(state)).toBeUndefined();
  }
);

it("keeps separate bundle and resolve state per history entry and reuses id on replace", () => {
  const empty = {
    trimmedNetwork: { nodes: [], edges: [] },
    hierarchy: [],
    rollups: { value: 1, fileTypes: [], directories: [] },
    duplicateNodeModules: [],
  };
  const bundleA = { ...empty, rollups: { ...empty.rollups, value: 100 } };
  const bundleB = { ...empty, rollups: { ...empty.rollups, value: 200 } };

  act(() => navigateToBundle(bundleA));
  const stateA = window.history.state;
  act(() => navigateToBundle(bundleB));
  const stateB = window.history.state;
  expect(getProcessedState(stateA)).toBe(bundleA);
  expect(getProcessedState(stateB)).toBe(bundleB);

  const res1 = { graphEdges: [], processedSourceMap: { files: {}, totalBytes: 1 } };
  const res2 = { graphEdges: [], processedSourceMap: { files: {}, totalBytes: 2 } };
  act(() => navigateToResolve("/webpack/resolve", res1));
  const rState1 = window.history.state;
  act(() => navigateToResolve("/webpack/resolve", res2, { replace: true }));
  expect(window.history.state).toEqual(rState1);
  expect(getResolveState(window.history.state)).toBe(res2);
});
