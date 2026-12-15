import { renderIntoBody } from "../test-dom";
import DevPreview, { VIEWS } from "./Preview";

afterEach(() => {
  window.history.replaceState(null, "", "/");
});

it.each(VIEWS)("renders /dev?view=%s without crashing", (view) => {
  window.history.replaceState(null, "", `/dev?view=${view}`);
  const div = renderIntoBody(<DevPreview />);
  expect(div.innerHTML.length).toBeGreaterThan(0);
});
