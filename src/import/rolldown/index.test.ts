import {
  parseRolldownAnalyzeData,
  toEdges,
  toProcessedBundles,
} from "./index";
import { mergeProcessedBundles } from "../process_sourcemaps";
import { transform } from "../../resolve/process";

it("parses valid Rolldown bundleAnalyzerPlugin JSON and converts to edges and bundles", () => {
  const data = parseRolldownAnalyzeData({
    meta: { bundler: "rolldown", version: "1.4.0" },
    chunks: [
      { name: "entry-a.js", size: 200, moduleIndices: [0, 2] },
      { name: "entry-b.js", size: 180, moduleIndices: [1, 2] },
    ],
    modules: [
      { path: "/repo/src/pages/entry-a.js", size: 50 },
      { path: "/repo/src/pages/entry-b.js", size: 60 },
      { path: "/repo/src/utils/shared.js", size: 120, importers: [0, 1] },
    ],
  });

  const edges = toEdges(data);
  expect(edges).toEqual([
    { source: "pages/entry-a.js", target: "utils/shared.js" },
    { source: "pages/entry-b.js", target: "utils/shared.js" },
  ]);

  const merged = mergeProcessedBundles(toProcessedBundles(data));
  const analysis = transform(edges, merged, Object.keys(merged.files));

  expect(analysis.rollups.bundles?.map((b) => b.name).sort()).toEqual([
    "entry-a.js",
    "entry-b.js",
  ]);
  expect(analysis.crossBundleDuplicates).toEqual([
    {
      fileName: "utils/shared.js",
      bundles: [
        { name: "entry-a.js", bytes: 120 },
        { name: "entry-b.js", bytes: 120 },
      ],
      totalBytes: 240,
      wastedBytes: 120,
    },
  ]);
});

it("ignores out-of-bounds indices, self-importers, and strips leading null bytes", () => {
  const data = parseRolldownAnalyzeData({
    chunks: [{ name: "main.js", size: 0, moduleIndices: [0, 99] }],
    modules: [{ path: "\u0000virtual:entry", size: 42, importers: [0, 99] }],
  });

  expect(toEdges(data)).toEqual([]);
  const bundles = toProcessedBundles(data);
  expect(bundles["main.js"]).toEqual({
    totalBytes: 42,
    files: { "virtual:entry": { totalBytes: 42 } },
  });
});

it("strips literal \\0 virtual prefixes without breaking common-prefix normalization on real paths", () => {
  const data = parseRolldownAnalyzeData({
    chunks: [
      { name: "main.js", size: 300, moduleIndices: [0, 1, 2, 2] },
      { name: "empty.js", size: 0, moduleIndices: [] },
    ],
    modules: [
      { path: "\\0rolldown:runtime", size: 20 },
      { path: "/repo/src/pages/app.js", size: 100, importers: [0] },
      { path: "/repo/src/utils/math.js", size: 80, importers: [1] },
    ],
  });

  expect(toEdges(data)).toEqual([
    { source: "rolldown:runtime", target: "pages/app.js" },
    { source: "pages/app.js", target: "utils/math.js" },
  ]);

  const bundles = toProcessedBundles(data);
  // Empty chunk skipped; duplicate moduleIndex 2 not double-counted
  expect(Object.keys(bundles)).toEqual(["main.js"]);
  expect(bundles["main.js"].files["utils/math.js"].totalBytes).toBe(80);
});

it.each([
  null,
  {},
  { chunks: "bad", modules: [] },
  { chunks: [], modules: [{ path: "a.js", size: "10" }] },
  { chunks: [], modules: [{ path: "a.js", size: NaN }] },
  { chunks: [], modules: [{ path: "a.js", size: Infinity }] },
  { chunks: [], modules: [{ path: "a.js", size: -1 }] },
  { chunks: [{ name: "a.js", size: -5, moduleIndices: [] }], modules: [] },
  { chunks: [{ name: "a.js", size: 10, moduleIndices: [-1] }], modules: [] },
  { chunks: [], modules: [{ path: "a.js", size: 10, importers: ["0"] }] },
])("rejects invalid Rolldown analyze JSON shape %p", (raw) => {
  expect(() => parseRolldownAnalyzeData(raw)).toThrow(/Rolldown/i);
});
