import React from "react";
import ReactDOM from "react-dom";
import { createMemoryHistory } from "history";
import Resolve from "./Resolve";
import { stateFromProcessedKey } from "../routes";

it("hides webpack/runtime files from unresolved list while keeping their bytes", () => {
  const history = createMemoryHistory<{ key: string }>();
  const div = document.createElement("div");
  document.body.appendChild(div);
  try {
    ReactDOM.render(
      <Resolve
        history={history}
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

    expect(history.location.pathname).toBe("/bundle");
    const key = history.location.state?.key;
    if (!key) {
      throw new Error("expected processed state key");
    }
    const processed = stateFromProcessedKey(key);
    expect(processed?.rollups.value).toBe(570);
    expect(
      processed?.trimmedNetwork.nodes.find(
        n => n.id === "webpack/runtime/define_property_getters"
      )?.totalBytes
    ).toBe(120);
  } finally {
    ReactDOM.unmountComponentAtNode(div);
    div.remove();
  }
});
