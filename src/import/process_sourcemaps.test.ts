import { calculateSourcemapFileContents } from "./process_sourcemaps";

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
