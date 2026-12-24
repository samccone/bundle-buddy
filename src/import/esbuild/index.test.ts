import { parseEsBuildMetadata, toEdges, toProcessedBundles } from ".";

it("handles the empty case for toEdges", () => {
  expect(
    toEdges({
      outputs: {},
      inputs: {},
    })
  ).toEqual([]);
});

it("handles generating edges", () => {
  expect(
    toEdges({
      outputs: {},
      inputs: {
        "foo.js": {
          bytes: 0,
          imports: [
            {
              path: "tap.js",
            },
            {
              path: "lap.js",
            },
          ],
        },
        "wow.js": {
          bytes: 0,
          imports: [
            {
              path: "tap.js",
            },
          ],
        },
      },
    })
  ).toEqual([
    {
      source: "foo.js",
      target: "tap.js",
    },
    {
      source: "foo.js",
      target: "lap.js",
    },
    {
      source: "wow.js",
      target: "tap.js",
    },
  ]);
});

it("handles the empty case for toProcessedBundles", () => {
  expect(
    toProcessedBundles({
      outputs: {},
      inputs: {},
    })
  ).toEqual({});
});

it("converts into a processed bundle format", () => {
  expect(
    toProcessedBundles({
      outputs: {
        "foo.min.js": {
          bytes: 0,
          inputs: {
            "foo.js": {
              bytesInOutput: 0,
            },
            "tap.js": {
              bytesInOutput: 0,
            },
          },
        },
        "zap.min.js": {
          bytes: 0,
          inputs: {
            "zap.js": {
              bytesInOutput: 0,
            },
          },
        },
      },
      inputs: {},
    })
  ).toEqual({
    "foo.min.js": {
      files: {
        "foo.js": {
          totalBytes: 0,
        },
        "tap.js": {
          totalBytes: 0,
        },
      },
      totalBytes: 0,
    },
    "zap.min.js": {
      files: {
        "zap.js": {
          totalBytes: 0,
        },
      },
      totalBytes: 0,
    },
  });
});

it("parses direct CLI metafile and wrapped programmatic BuildResult.metafile", () => {
  const metafile = {
    inputs: {
      "src/index.ts": {
        bytes: 42,
        imports: [{ path: "src/dep.ts" }],
      },
    },
    outputs: {
      "dist/index.js": {
        bytes: 100,
        inputs: {
          "src/index.ts": { bytesInOutput: 42 },
        },
      },
    },
  };

  expect(parseEsBuildMetadata(metafile)).toEqual(metafile);
  expect(
    parseEsBuildMetadata({
      errors: [],
      warnings: [],
      metafile,
    })
  ).toEqual(metafile);
});

it.each([
  null,
  "str",
  {},
  { inputs: {} },
  { outputs: {} },
  { errors: [], warnings: [] },
  { metafile: null },
  { inputs: { "a.js": { bytes: 1, imports: "not-an-array" } }, outputs: {} },
  { inputs: {}, outputs: { "out.js": { bytes: 1, inputs: { "a.js": {} } } } },
])("rejects invalid esbuild metafile shape %p", (raw) => {
  expect(() => parseEsBuildMetadata(raw)).toThrow(/esbuild metafile/i);
});
