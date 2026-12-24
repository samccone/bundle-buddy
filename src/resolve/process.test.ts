import { getTrimmedNetwork, transform } from "./process";

it("creates nodes from ", () => {
  expect(
    getTrimmedNetwork(
      [
        {
          source: "src/DisplayComment.js",
          target: "node_modules/react/react.js",
        },
        {
          source: "src/DisplayComment.js",
          target: "node_modules/react/test.js",
        },
      ],
      {
        files: {
          "src/DisplayComment.js": { totalBytes: 833 },
          "node_modules/react/react.js": { totalBytes: 145 },
          "node_modules/react/test.js": { totalBytes: 20 },
        },
        totalBytes: 0,
      }
    )
  ).toEqual({
    nodes: [
      {
        requiredBy: [],
        requires: ["node_modules/react"],
        transitiveRequiredBy: [],
        transitiveRequires: ["node_modules/react"],
        transitiveRequiresSize: 165,
        directory: "src",
        fileName: "DisplayComment.js",
        id: "src/DisplayComment.js",
        text: "DisplayComment.js",
        totalBytes: 833,
      },
      {
        requiredBy: ["src/DisplayComment.js"],
        requires: [],
        transitiveRequiredBy: ["src/DisplayComment.js"],
        transitiveRequires: [],
        transitiveRequiresSize: 0,
        directory: "node_modules",
        fileName: "react",
        id: "node_modules/react",
        text: "react",
        totalBytes: 165,
      },
    ],
    edges: [
      {
        fileName: "src/DisplayComment.js",
        imported: "node_modules/react",
        importedFileNames: [
          "node_modules/react/react.js",
          "node_modules/react/test.js",
        ],
      },
    ],
  });
});

it("preserves @scope/pkg and relative node_modules package names", () => {
  const network = getTrimmedNetwork(
    [
      { source: "src/app.js", target: "node_modules/@babel/runtime/helpers/a.js" },
      { source: "src/app.js", target: "../node_modules/@babel/core/index.js" },
    ],
    {
      files: {
        "src/app.js": { totalBytes: 100 },
        "node_modules/@babel/runtime/helpers/a.js": { totalBytes: 40 },
        "../node_modules/@babel/core/index.js": { totalBytes: 60 },
      },
      totalBytes: 200,
    }
  );
  expect(network.nodes.map((n) => [n.id, n.text, n.totalBytes])).toEqual([
    ["src/app.js", "app.js", 100],
    ["node_modules/@babel/runtime", "@babel/runtime", 40],
    ["node_modules/@babel/core", "@babel/core", 60],
  ]);
});

it("aggregates node_modules bytes independently of edge order and includes edgeless files", () => {
  const sizes = {
    files: {
      "src/app.js": { totalBytes: 10 },
      "node_modules/react/index.js": { totalBytes: 100 },
      "node_modules/react/cjs.js": { totalBytes: 200 },
      "node_modules/react/extra.js": { totalBytes: 50 },
      "node_modules/scheduler/index.js": { totalBytes: 25 },
    },
    totalBytes: 385,
  };
  const forward = getTrimmedNetwork(
    [
      { source: "src/app.js", target: "node_modules/react/index.js" },
      { source: "node_modules/react/index.js", target: "node_modules/react/cjs.js" },
    ],
    sizes
  );
  const reversed = getTrimmedNetwork(
    [
      { source: "node_modules/react/index.js", target: "node_modules/react/cjs.js" },
      { source: "src/app.js", target: "node_modules/react/index.js" },
    ],
    sizes
  );
  const byId = (n: typeof forward) =>
    Object.fromEntries(n.nodes.map((node) => [node.id, node.totalBytes]));
  expect(byId(forward)).toEqual({
    "src/app.js": 10,
    "node_modules/react": 350,
    "node_modules/scheduler": 25,
  });
  expect(byId(reversed)).toEqual(byId(forward));
});

it("includes extensionless files in rollups and avoids NaN on zero total", () => {
  const { rollups } = transform(
    [],
    {
      files: {
        "src/app.js": { totalBytes: 75 },
        "webpack/runtime/define_property_getters": { totalBytes: 25 },
      },
      totalBytes: 100,
    },
    []
  );
  expect(rollups.value).toBe(100);
  expect(rollups.fileTypes).toEqual([
    { name: "js", totalBytes: 75, pct: 0.75 },
    { name: "No Extension", totalBytes: 25, pct: 0.25 },
  ]);
  expect(rollups.directories).toEqual([
    { name: "src", totalBytes: 75, pct: 0.75 },
    { name: "webpack", totalBytes: 25, pct: 0.25 },
  ]);

  const empty = transform([], { files: { "a.js": { totalBytes: 0 } }, totalBytes: 0 }, []);
  expect(empty.rollups.fileTypes[0].pct).toBe(0);
  expect(empty.rollups.directories[0].pct).toBe(0);
});

it("computes per-bundle summaries, cross-bundle duplicates, node bundle membership, and sourceCoverage", () => {
  const result = transform(
    [
      { source: "src/app.js", target: "src/shared.js" },
      { source: "src/admin.js", target: "src/shared.js" },
      { source: "src/app.js", target: "node_modules/pkg/index.js" },
    ],
    {
      totalBytes: 500,
      bundleNames: ["main.js", "admin.js"],
      files: {
        "src/app.js": {
          totalBytes: 100,
          bundles: { "main.js": 100 },
          sourceContent: "import './shared';",
          bundleLines: { "main.js": [1] },
        },
        "src/admin.js": {
          totalBytes: 100,
          bundles: { "admin.js": 100 },
        },
        "src/shared.js": {
          totalBytes: 220,
          bundles: { "main.js": 120, "admin.js": 100 },
          sourceContent: "export const a = 1;\nexport const b = 2;",
          bundleLines: { "main.js": [1, 2], "admin.js": [1] },
        },
        "node_modules/pkg/index.js": {
          totalBytes: 80,
          bundles: { "main.js": 80, "admin.js": 0 },
        },
      },
    },
    ["src/app.js", "src/admin.js", "src/shared.js", "node_modules/pkg/index.js"]
  );

  expect(result.rollups.bundles).toEqual([
    {
      name: "main.js",
      totalBytes: 300,
      uniqueBytes: 180,
      duplicateBytes: 120,
      sharedWith: ["admin.js"],
      overlapBuckets: [
        { bundleCount: 1, bytes: 180 },
        { bundleCount: 2, bytes: 120 },
      ],
    },
    {
      name: "admin.js",
      totalBytes: 200,
      uniqueBytes: 100,
      duplicateBytes: 100,
      sharedWith: ["main.js"],
      overlapBuckets: [
        { bundleCount: 1, bytes: 100 },
        { bundleCount: 2, bytes: 100 },
      ],
    },
  ]);

  // Zero-byte entry for node_modules/pkg/index.js in admin.js must NOT count as duplicate.
  expect(result.crossBundleDuplicates).toEqual([
    {
      fileName: "src/shared.js",
      bundles: [
        { name: "main.js", bytes: 120 },
        { name: "admin.js", bytes: 100 },
      ],
      totalBytes: 220,
      wastedBytes: 100,
    },
  ]);

  expect(result.sourceCoverage).toEqual({
    "src/app.js": {
      content: "import './shared';",
      bundleLines: { "main.js": [1] },
    },
    "src/shared.js": {
      content: "export const a = 1;\nexport const b = 2;",
      bundleLines: { "main.js": [1, 2], "admin.js": [1] },
    },
  });

  const byId = Object.fromEntries(
    result.trimmedNetwork.nodes.map((n) => [n.id, n.bundles])
  );
  expect(byId).toEqual({
    "src/app.js": ["main.js"],
    "src/admin.js": ["admin.js"],
    "src/shared.js": ["admin.js", "main.js"],
    "node_modules/pkg": ["main.js"],
  });
});

it("handles 3-bundle overlap buckets, empty known bundles, and isolates sourceCoverage line arrays", () => {
  const inputLines = [1, 4];
  const result = transform(
    [],
    {
      totalBytes: 300,
      bundleNames: ["a.js", "b.js", "c.js", "empty.js"],
      files: {
        "src/common.js": {
          totalBytes: 150,
          bundles: { "a.js": 60, "b.js": 50, "c.js": 40 },
          sourceContent: "a\nb\nc\nd",
          bundleLines: { "a.js": inputLines },
        },
        "src/ab.js": {
          totalBytes: 100,
          bundles: { "a.js": 50, "b.js": 50 },
        },
        "src/only-a.js": {
          totalBytes: 50,
          bundles: { "a.js": 50 },
        },
      },
    },
    []
  );

  const bundleA = result.rollups.bundles?.find((b) => b.name === "a.js");
  expect(bundleA).toEqual({
    name: "a.js",
    totalBytes: 160,
    uniqueBytes: 50,
    duplicateBytes: 110,
    sharedWith: ["b.js", "c.js"],
    overlapBuckets: [
      { bundleCount: 1, bytes: 50 },
      { bundleCount: 2, bytes: 50 },
      { bundleCount: 3, bytes: 60 },
    ],
  });

  const emptyBundle = result.rollups.bundles?.find((b) => b.name === "empty.js");
  expect(emptyBundle).toEqual({
    name: "empty.js",
    totalBytes: 0,
    uniqueBytes: 0,
    duplicateBytes: 0,
    sharedWith: [],
    overlapBuckets: [],
  });

  // Mutating inputLines must not mutate extracted sourceCoverage
  inputLines.push(99);
  expect(result.sourceCoverage?.["src/common.js"].bundleLines["a.js"]).toEqual([
    1, 4,
  ]);
});

it("handles prototype-key filenames, directories, and extensions in transform without polluting Object.prototype", () => {
  const files = {
    ["__proto__"]: { totalBytes: 10, bundles: { toString: 10 } },
    "toString/file.constructor": { totalBytes: 20, bundles: { toString: 20 } },
  };
  const result = transform([], { totalBytes: 30, bundleNames: ["toString"], files }, []);

  expect((Object.prototype as Record<string, unknown>).bundles).toBeUndefined();
  expect((Object.prototype as Record<string, unknown>).totalBytes).toBeUndefined();
  expect(result.trimmedNetwork.nodes.map((n) => n.id).sort()).toEqual([
    "__proto__",
    "toString/file.constructor",
  ]);
  expect(result.rollups.value).toBe(30);
  expect(result.rollups.directories.reduce((s, d) => s + d.totalBytes, 0)).toBe(30);
  expect(result.rollups.fileTypes.reduce((s, d) => s + d.totalBytes, 0)).toBe(30);
});
