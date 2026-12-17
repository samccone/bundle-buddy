import {
  requiredBy,
  calculateTransitiveRequires,
  edgesToGraph,
} from ".";

it("generates a flattend graph", () => {
  const flat = edgesToGraph([
    {
      fileName: "susie",
      imported: "randy",
    },
    {
      fileName: "susie",
      imported: "sam",
    },
    {
      fileName: "sam",
      imported: "randy",
    },
  ]);

  expect(Array.from(flat["randy"].requires).sort()).toEqual([]);
  expect(Array.from(flat["randy"].requiredBy).sort()).toEqual(["sam", "susie"]);

  expect(Array.from(flat["susie"].requires).sort()).toEqual(["randy", "sam"]);
  expect(Array.from(flat["susie"].requiredBy).sort()).toEqual([]);

  expect(Array.from(flat["sam"].requires).sort()).toEqual(["randy"]);
  expect(Array.from(flat["sam"].requiredBy).sort()).toEqual(["susie"]);
});

it("calculate transitive requires cycles", () => {
  const shared = {
    a: { requires: new Set(["b", "c"]) },
    b: { requires: new Set(["a"]) },
    c: { requires: new Set(["b"]) },
  };
  expect(Array.from(calculateTransitiveRequires("a", shared)).sort()).toEqual([
    "b",
    "c",
  ]);
  expect(Array.from(calculateTransitiveRequires("b", shared)).sort()).toEqual([
    "a",
    "c",
  ]);
  expect(Array.from(calculateTransitiveRequires("c", shared)).sort()).toEqual([
    "a",
    "b",
  ]);
  expect(Array.from(shared.a.requires).sort()).toEqual(["b", "c"]);
});

it("calculate transitive requires", () => {
  const graph = {
    a: { requires: new Set(["c", "z"]) },
    b: { requires: new Set(["a"]) },
    c: { requires: new Set(["q"]) },
  };

  // handles when a node is not in the graph
  expect(Array.from(calculateTransitiveRequires("foo", graph)).sort()).toEqual(
    []
  );

  expect(Array.from(calculateTransitiveRequires("a", graph)).sort()).toEqual([
    "c",
    "q",
    "z",
  ]);
});

it("calulates transitive required by (required by)", () => {
  const input = {
    a: { requiredBy: ["b"] },
    b: { requiredBy: [] },
    c: { requiredBy: ["a", "b"] },
    d: { requiredBy: ["a"] },
  };

  const ret = requiredBy(input);

  expect(ret["a"].transitiveRequiredBy).toEqual(["b"]);
  expect(ret["b"].transitiveRequiredBy).toEqual([]);
  expect(ret["c"].transitiveRequiredBy.sort()).toEqual(["a", "b"].sort());
  expect(ret["d"].transitiveRequiredBy.sort()).toEqual(["a", "b"].sort());
});

it("does not cycle", () => {
  const input = {
    a: { requiredBy: ["b"] },
    b: { requiredBy: ["a"] },
  };

  const ret = requiredBy(input);

  expect(ret["a"].transitiveRequiredBy).toEqual(["b"]);
  expect(ret["b"].transitiveRequiredBy).toEqual(["a"]);
});
