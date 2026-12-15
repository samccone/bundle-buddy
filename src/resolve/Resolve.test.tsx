import React from "react";
import ReactDOM from "react-dom";
import Resolve from "./Resolve";
import { getProcessedState } from "../routes";

it("hides webpack/runtime files from unresolved list while keeping their bytes", () => {
  window.history.replaceState(null, "", "/");
  const div = document.createElement("div");
  document.body.appendChild(div);
  try {
    ReactDOM.render(
      <Resolve
        graphEdges={[{ source: "src/index.js", target: "src/util.js" }]}
        processedBundle={{
          totalBytes: 570,
          files: {
            "webpack://app/src/index.js": { totalBytes: 100 },
            "webpack://app/src/util.js": { totalBytes: 200 },
            "webpack://app/webpack/runtime/define_property_getters": {
              totalBytes: 120
            },
            "webpack://app/my-webpack/runtime/keep.js": { totalBytes: 150 }
          }
        }}
      />,
      div
    );

    const summary = div.querySelector("small");
    expect(summary?.textContent).toContain(
      "1 source map files of 3 total need resolving"
    );
    const unmatchedItems = Array.from(
      div.querySelectorAll("ul")[0].children
    ).map(el => el.textContent);
    expect(unmatchedItems).toEqual(["my-webpack/runtime/keep.js"]);

    const button = div.querySelector("button.good");
    if (!(button instanceof HTMLButtonElement)) {
      throw new Error("expected submit button");
    }
    button.click();

    expect(window.location.pathname).toBe("/bundle");
    const processed = getProcessedState(window.history.state);
    expect(processed?.rollups.value).toBe(570);
    expect(
      processed?.trimmedNetwork.nodes.find(
        n => n.id === "webpack/runtime/define_property_getters"
      )?.totalBytes
    ).toBe(120);
  } finally {
    ReactDOM.unmountComponentAtNode(div);
    div.remove();
    window.history.replaceState(null, "", "/");
  }
});
