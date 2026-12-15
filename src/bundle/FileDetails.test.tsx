import React from "react";
import ReactDOM from "react-dom";
import { act } from "react-dom/test-utils";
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
  const div = document.createElement("div");
  document.body.appendChild(div);
  try {
    act(() => {
      ReactDOM.render(
        <FileDetails
          total={800}
          directoryColors={{ src: "#eee" }}
          directories={["src"]}
          network={{ nodes, edges: [] }}
          hierarchy={[{ parent: "", name: "rootNode" }]}
          selected={null}
          changeSelected={() => {}}
        />,
        div
      );
    });

    const names = () =>
      Array.from(div.querySelectorAll("tbody tr .name")).map(
        (el) => el.textContent
      );
    const headers = Array.from(div.querySelectorAll("thead th.bottom"));
    const nameHeader = headers[0] as HTMLTableCellElement;
    const sizeHeader = headers[1] as HTMLTableCellElement;
    const directImportsHeader = headers[2] as HTMLTableCellElement;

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
  } finally {
    ReactDOM.unmountComponentAtNode(div);
    div.remove();
  }
});
