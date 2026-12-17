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
