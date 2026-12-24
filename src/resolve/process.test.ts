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
