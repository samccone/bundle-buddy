import {
  findDuplicateModules,
  splitBySemanticModulePath
} from "./duplicateModules";

it("handles non-scoped packages", () => {
  const ret = splitBySemanticModulePath("foo/node_modules/zap/tap");
  expect(ret).toEqual(["foo", "node_modules", "zap", "tap"]);
});

it("handles @scoped packages", () => {
  const ret = splitBySemanticModulePath("foo/node_modules/@zap/tap");
  expect(ret).toEqual(["foo", "node_modules", "@zap/tap"]);
});

it("handles one module", () => {
  const ret = findDuplicateModules(["foo/zap/node_modules/tap"]);

  expect(ret.length).toBe(0);
});

it("handles multiple modules", () => {
  const ret = findDuplicateModules([
    "foo/zap/node_modules/tap",
    "foo/zap/node_modules/bar"
  ]);

  expect(ret.length).toBe(0);
});

it("correctly splits @ scoped modules", () => {
  const ret = findDuplicateModules([
    "foo/zap/node_modules/@tap/wow",
    "foo/zap/node_modules/no/node_modules/@tap/zap"
  ]);

  expect(ret.length).toBe(0);
});

it("correctly find duplicated @ scoped modules", () => {
  const ret = findDuplicateModules([
    "foo/zap/node_modules/@tap/wow",
    "foo/zap/node_modules/no/node_modules/@tap/wow"
  ]);

  expect(ret.length).toBe(1);
  expect(ret[0].key).toBe("@tap/wow");
  expect(ret[0].value.sort()).toEqual(["<PROJECT ROOT>", "no"]);
});

it("handles duplicate modules", () => {
  const ret = findDuplicateModules([
    "foo/zap/node_modules/tap",
    "foo/zap/node_modules/bar/node_modules/tap"
  ]);

  expect(ret.length).toBe(1);
  expect(ret[0].key).toBe("tap");
  expect(ret[0].value.sort()).toEqual(["<PROJECT ROOT>", "bar"]);
});

it("handles multiple duplicate modules", () => {
  const ret = findDuplicateModules([
    "foo/zap/node_modules/tap",
    "foo/zap/node_modules/bar/node_modules/tap",
    "foo/zap/node_modules/lap",
    "foo/zap/node_modules/wow/node_modules/lap"
  ]);

  expect(ret.length).toBe(2);
  expect(ret[0].key).toBe("tap");
  expect(ret[0].value.sort()).toEqual(["<PROJECT ROOT>", "bar"]);

  expect(ret[1].key).toBe("lap");
  expect(ret[1].value.sort()).toEqual(["<PROJECT ROOT>", "wow"]);
});

it("reports nested duplicate packages even when there is no root copy", () => {
  const ret = findDuplicateModules([
    "node_modules/a/node_modules/tap/index.js",
    "node_modules/b/node_modules/tap/index.js",
  ]);
  expect(ret.length).toBe(1);
  expect(ret[0].key).toBe("tap");
  expect(ret[0].value.sort()).toEqual(["a", "b"]);

  const three = findDuplicateModules([
    "node_modules/a/node_modules/tap/index.js",
    "node_modules/b/node_modules/tap/index.js",
    "node_modules/c/node_modules/tap/index.js",
  ]);
  expect(three[0].value.sort()).toEqual(["a", "b", "c"]);
});

it("ignores trailing node_modules paths without a package name", () => {
  expect(
    findDuplicateModules([
      "node_modules",
      "node_modules/",
      "node_modules/@scope",
      "a/node_modules/",
      "b/node_modules",
    ])
  ).toEqual([]);
});
