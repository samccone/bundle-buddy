import React from "react";
import ReactDOM from "react-dom";
import { MemoryRouter, Route } from "react-router-dom";
import DevPreview, { VIEWS } from "./Preview";

it.each(VIEWS)("renders /dev?view=%s without crashing", (view) => {
  const div = document.createElement("div");
  document.body.appendChild(div);
  try {
    ReactDOM.render(
      <MemoryRouter initialEntries={[`/dev?view=${view}`]}>
        <Route path="/dev" component={DevPreview} />
      </MemoryRouter>,
      div
    );
    expect(div.innerHTML.length).toBeGreaterThan(0);
  } finally {
    ReactDOM.unmountComponentAtNode(div);
    div.remove();
  }
});
