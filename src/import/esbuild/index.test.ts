import { parseEsBuildMetadata, toEdges, toProcessedBundles } from ".";
import { mergeProcessedBundles } from "../process_sourcemaps";
import { transform } from "../../resolve/process";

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

it("preserves per-bundle attribution and cross-bundle duplicates from multi-output esbuild metafile", () => {
  const metafile = parseEsBuildMetadata({
    inputs: {
      "src/entry-a.js": { bytes: 50, imports: [{ path: "src/shared.js" }] },
      "src/entry-b.js": { bytes: 60, imports: [{ path: "src/shared.js" }] },
      "src/shared.js": { bytes: 200, imports: [] },
    },
    outputs: {
      "dist/a.js": {
        bytes: 260,
        inputs: {
          "src/entry-a.js": { bytesInOutput: 50 },
          "src/shared.js": { bytesInOutput: 200 },
        },
      },
      "dist/b.js": {
        bytes: 270,
        inputs: {
          "src/entry-b.js": { bytesInOutput: 60 },
          "src/shared.js": { bytesInOutput: 190 },
        },
      },
    },
  });

  const merged = mergeProcessedBundles(toProcessedBundles(metafile));
  const result = transform(
    toEdges(metafile),
    merged,
    Object.keys(merged.files)
  );

  expect(
    result.rollups.bundles?.map((b) => [b.name, b.totalBytes, b.duplicateBytes])
  ).toEqual([
    ["dist/a.js", 250, 200],
    ["dist/b.js", 250, 190],
  ]);
  expect(result.crossBundleDuplicates).toEqual([
    {
      fileName: "src/shared.js",
      bundles: [
        { name: "dist/a.js", bytes: 200 },
        { name: "dist/b.js", bytes: 190 },
      ],
      totalBytes: 390,
      wastedBytes: 190,
    },
  ]);
});
