import React from "react";
import ReactDOM from "react-dom";
import DevPreview, { VIEWS } from "./Preview";

it.each(VIEWS)("renders /dev?view=%s without crashing", (view) => {
  window.history.replaceState(null, "", `/dev?view=${view}`);
  const div = document.createElement("div");
  document.body.appendChild(div);
  try {
    ReactDOM.render(<DevPreview />, div);
    expect(div.innerHTML.length).toBeGreaterThan(0);
  } finally {
    ReactDOM.unmountComponentAtNode(div);
    div.remove();
    window.history.replaceState(null, "", "/");
  }
});
