import {
  calculateSourcemapFileContents,
  mergeProcessedBundles,
  transformBundleFileNames,
} from "./process_sourcemaps";

function encodeMap(map: object, prefix = ""): string {
  return `${prefix}${JSON.stringify({ version: 3, names: [], ...map })}`;
}

it("computes column spans across lines with 1 byte for each trailing segment", () => {
  const result = calculateSourcemapFileContents(
    encodeMap({
      sources: ["a.js", "b.js"],
      // line 1: a@0..4 (5), b@5 (1); line 2: b@0..1 (2), a@2 (1)
      mappings: "AAAA,KCAA;AAAA,EDAA",
    })
  );
  expect(result).toEqual({
    totalBytes: 9,
    files: {
      "a.js": { totalBytes: 6 },
      "b.js": { totalBytes: 3 },
    },
  });
});

it("closes the preceding span on an unmapped segment without counting it", () => {
  const result = calculateSourcemapFileContents(
    encodeMap({
      sources: ["a.js"],
      // a@0..4 (5), unmapped@5..9 (skipped), a@10 (1)
      mappings: "AAAA,K,KAAA",
    })
  );
  expect(result).toEqual({
    totalBytes: 6,
    files: { "a.js": { totalBytes: 6 } },
  });
});

it("gives 0 bytes to an overwritten duplicate column instead of inflating counts", () => {
  const result = calculateSourcemapFileContents(
    encodeMap({
      sources: ["a.js", "b.js"],
      // a@0 (overwritten by b@0), b@0..4 (5), b@5 (1)
      mappings: "AAAA,ACAA,KAAA",
    })
  );
  expect(result).toEqual({
    totalBytes: 6,
    files: {
      "a.js": { totalBytes: 0 },
      "b.js": { totalBytes: 6 },
    },
  });
});

it("normalizes /./, applies sourceRoot, keeps spaces unencoded, and strips XSSI prefix", () => {
  const result = calculateSourcemapFileContents(
    encodeMap(
      {
        sourceRoot: "webpack://app",
        sources: ["./src/a.js", "./src/my file.js"],
        mappings: "AAAA,ECAA",
      },
      ")]}'\n"
    )
  );
  expect(result).toEqual({
    totalBytes: 3,
    files: {
      "webpack://app/src/a.js": { totalBytes: 2 },
      "webpack://app/src/my file.js": { totalBytes: 1 },
    },
  });
});

it("extracts sourceContent and sorted 1-based mappedLines when sourcesContent is present", () => {
  const result = calculateSourcemapFileContents(
    encodeMap({
      sources: ["a.js", "b.js"],
      sourcesContent: ["line1\nline2\nline3", null],
      // line 1: a@origLine 1 (5 bytes), b@origLine 1 (1 byte);
      // line 2: a@origLine 3 (2 bytes), a@origLine 1 again (1 byte)
      mappings: "AAAA,KCAA;ADEA,EAFA",
    })
  );
  expect(result).toEqual({
    totalBytes: 9,
    files: {
      "a.js": {
        totalBytes: 8,
        sourceContent: "line1\nline2\nline3",
        mappedLines: [1, 3],
      },
      "b.js": { totalBytes: 1 },
    },
  });
});

it("merges multiple bundles preserving per-bundle bytes, summed totals, and per-bundle line coverage", () => {
  const bundleA = calculateSourcemapFileContents(
    encodeMap({
      sources: ["shared.js", "a.js"],
      sourcesContent: ["const x = 1;\nconst y = 2;", "console.log(1);"],
      mappings: "AAAA,KCAA",
    })
  );
  const bundleB = calculateSourcemapFileContents(
    encodeMap({
      sources: ["shared.js", "b.js"],
      sourcesContent: ["const x = 1;\nconst y = 2;", "console.log(2);"],
      // shared.js origLine 2 (3 bytes), b.js origLine 1 (1 byte)
      mappings: "AACA,GCAA",
    })
  );

  const merged = mergeProcessedBundles({
    "chunk-a.js.map": bundleA,
    "chunk-b.js.map": bundleB,
  });

  expect(merged.totalBytes).toBe(bundleA.totalBytes + bundleB.totalBytes);
  expect(merged.bundleNames).toEqual(["chunk-a.js.map", "chunk-b.js.map"]);
  expect(merged.files["shared.js"]).toEqual({
    totalBytes: 8,
    bundles: {
      "chunk-a.js.map": 5,
      "chunk-b.js.map": 3,
    },
    sourceContent: "const x = 1;\nconst y = 2;",
    bundleLines: {
      "chunk-a.js.map": [1],
      "chunk-b.js.map": [2],
    },
  });
  expect(merged.files["a.js"].bundles).toEqual({ "chunk-a.js.map": 1 });
  expect(merged.files["b.js"].bundles).toEqual({ "chunk-b.js.map": 1 });
});

it("does not record mappedLines for 0-byte overwritten mappings", () => {
  const result = calculateSourcemapFileContents(
    encodeMap({
      sources: ["a.js", "b.js"],
      sourcesContent: ["const a = 1;", "const b = 2;"],
      // a@0 overwritten by b@0 -> a gets 0 bytes, b gets 6 bytes
      mappings: "AAAA,ACAA,KAAA",
    })
  );
  expect(result.files["a.js"]).toEqual({
    totalBytes: 0,
    sourceContent: "const a = 1;",
  });
  expect(result.files["b.js"]).toEqual({
    totalBytes: 6,
    sourceContent: "const b = 2;",
    mappedLines: [1],
  });
});

it("handles prototype-key filenames and bundle names safely during merge and transform", () => {
  const bundleA = calculateSourcemapFileContents(
    encodeMap({
      sources: ["__proto__", "a/file.js"],
      sourcesContent: ["proto", "same"],
      mappings: "AAAA,KCAA",
    })
  );
  const bundleB = calculateSourcemapFileContents(
    encodeMap({
      sources: ["b/file.js"],
      sourcesContent: ["same"],
      mappings: "AAAA",
    })
  );

  const merged = mergeProcessedBundles({
    toString: bundleA,
    constructor: bundleB,
  });

  expect(Object.hasOwn(merged.files, "__proto__")).toBe(true);
  expect(merged.files["__proto__"].totalBytes).toBe(5);

  const transformed = transformBundleFileNames(merged, (name) =>
    name.endsWith("/file.js") ? "file.js" : name
  );

  expect(transformed.files["file.js"]).toEqual({
    totalBytes: 2,
    bundles: { toString: 1, constructor: 1 },
    sourceContent: "same",
    bundleLines: { toString: [1], constructor: [1] },
  });
});

it("does not merge bundleLines when colliding transformed files have differing sourceContent", () => {
  const merged = mergeProcessedBundles({
    "a.js": {
      totalBytes: 10,
      files: {
        "v1/index.js": {
          totalBytes: 10,
          sourceContent: "line1",
          mappedLines: [1],
        },
      },
    },
    "b.js": {
      totalBytes: 20,
      files: {
        "v2/index.js": {
          totalBytes: 20,
          sourceContent: "line1\nline2\nline3",
          mappedLines: [3],
        },
      },
    },
  });

  const transformed = transformBundleFileNames(merged, () => "index.js");
  expect(transformed.files["index.js"].totalBytes).toBe(30);
  expect(transformed.files["index.js"].bundles).toEqual({ "a.js": 10, "b.js": 20 });
  expect(transformed.files["index.js"].sourceContent).toBe("line1");
  expect(transformed.files["index.js"].bundleLines).toEqual({ "a.js": [1] });
});

it("does not attach bundleLines from a conflicting sourceContent in mergeProcessedBundles", () => {
  const merged = mergeProcessedBundles({
    "a.js": {
      totalBytes: 10,
      files: {
        "src/config.js": {
          totalBytes: 10,
          sourceContent: "line1",
          mappedLines: [1],
        },
      },
    },
    "b.js": {
      totalBytes: 20,
      files: {
        "src/config.js": {
          totalBytes: 20,
          sourceContent: "line1\nline2\nline3\nline4",
          mappedLines: [4],
        },
      },
    },
  });

  expect(merged.files["src/config.js"].totalBytes).toBe(30);
  expect(merged.files["src/config.js"].sourceContent).toBe("line1");
  expect(merged.files["src/config.js"].bundleLines).toEqual({ "a.js": [1] });
});
