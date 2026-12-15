import { act } from "react";
import { renderIntoBody } from "../test-dom";
import FileDetails from "./FileDetails";
import { TrimmedDataNode } from "../types";

function makeNode(
  id: string,
  totalBytes: number,
  requires: string[] = []
): TrimmedDataNode {
  return {
    id,
    totalBytes,
    directory: "src",
    fileName: id,
    text: id,
    requiredBy: [],
    requires,
    transitiveRequiredBy: [],
    transitiveRequires: requires,
    transitiveRequiresSize: totalBytes,
  };
}

it("sorts by totalBytes descending initially and toggles columns without removing sort", () => {
  const nodes = [
    makeNode("beta.js", 200, ["a", "b"]),
    makeNode("Alpha.js", 500, []),
    makeNode("gamma.js", 100, ["a"]),
  ];
  const div = renderIntoBody(
    <FileDetails
      total={800}
      directoryColors={{ src: "#eee" }}
      directories={["src"]}
      network={{ nodes, edges: [] }}
      hierarchy={[{ parent: "", name: "rootNode" }]}
      selected={null}
      changeSelected={() => {}}
    />
  );

  const names = () =>
    Array.from(div.querySelectorAll("tbody tr .name")).map(
      (el) => el.textContent
    );
  const headers = Array.from(
    div.querySelectorAll<HTMLTableCellElement>("thead th.bottom")
  );
  const nameHeader = headers[0];
  const sizeHeader = headers[1];
  const directImportsHeader = headers[2];

  expect(names()).toEqual(["Alpha.js", "beta.js", "gamma.js"]);
  expect(sizeHeader.getAttribute("aria-sort")).toBe("descending");

  act(() => sizeHeader.click());
  expect(names()).toEqual(["gamma.js", "beta.js", "Alpha.js"]);
  expect(sizeHeader.getAttribute("aria-sort")).toBe("ascending");

  act(() => sizeHeader.click());
  expect(names()).toEqual(["Alpha.js", "beta.js", "gamma.js"]);

  act(() => nameHeader.click());
  expect(names()).toEqual(["Alpha.js", "beta.js", "gamma.js"]);
  expect(nameHeader.getAttribute("aria-sort")).toBe("ascending");

  act(() => nameHeader.click());
  expect(names()).toEqual(["gamma.js", "beta.js", "Alpha.js"]);

  act(() => directImportsHeader.click());
  expect(names()).toEqual(["beta.js", "gamma.js", "Alpha.js"]);
  expect(directImportsHeader.getAttribute("aria-sort")).toBe("descending");
});
