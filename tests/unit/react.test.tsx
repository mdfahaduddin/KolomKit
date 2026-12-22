// @vitest-environment node
import { renderToString } from "react-dom/server";
import { KolomKit } from "../../src/react";

test("renderToString gives an empty placeholder with min height", () => {
  expect(typeof document).toBe("undefined");
  const html = renderToString(<KolomKit value="<p>a</p>" minHeight={200} />);
  expect(html).toContain("min-height:200px");
  expect(html).not.toContain("contenteditable");
});
