import { contrast, ensureContrast, isDark, parseColor, toCSS, type RGB } from "../../src/core/color";
import { make } from "./helpers";

test("contrast", () => expect(contrast([0, 0, 0], [255, 255, 255])).toBeCloseTo(21));
test.each([[[11, 15, 25]], [[33, 37, 41]], [[244, 236, 216]], [[255, 255, 255]], [[128, 128, 128]]])(
  "readable on %j",
  (bg) => {
    for (const c of [[0, 0, 0], [255, 255, 255], [37, 99, 235]] as RGB[])
      expect(contrast(ensureContrast(c, bg as RGB), bg as RGB)).toBeGreaterThanOrEqual(4.5);
  },
);
test("a readable colour is unchanged", () =>
  expect(ensureContrast([0, 0, 0], [255, 255, 255])).toEqual([0, 0, 0]));
test("parses hex and rgb", () => {
  expect(parseColor("#fff")).toEqual([255, 255, 255, 1]);
  expect(parseColor("#0b0f19")).toEqual([11, 15, 25, 1]);
  expect(parseColor("rgb(1, 2, 3)")).toEqual([1, 2, 3, 1]);
  expect(parseColor("rgba(1, 2, 3, 0.5)")).toEqual([1, 2, 3, 0.5]);
});
test("isDark and toCSS", () => {
  expect(isDark([11, 15, 25])).toBe(true);
  expect(isDark([244, 236, 216])).toBe(false);
  expect(toCSS([1, 2, 3])).toBe("rgb(1, 2, 3)");
});

describe("adaptColors", () => {
  const html = '<p><span style="color: rgb(255, 255, 255);">white</span></p>';
  const shown = (editor: ReturnType<typeof make>["editor"]) =>
    [...editor.view.dom.querySelectorAll<HTMLElement>("span")].map((span) => span.style.color);
  test("is off by default: a colour shows exactly as chosen", () => {
    expect(shown(make({ content: html, theme: "light" }).editor)).toEqual(["rgb(255, 255, 255)"]);
  });
  test("off shows the colour as chosen, and can be switched later", () => {
    const { editor } = make({ content: html, theme: "light" });
    expect(shown(editor)).toEqual(["rgb(255, 255, 255)"]);
    editor.setAdaptColors(true);
    expect(shown(editor)).not.toEqual(["rgb(255, 255, 255)"]);
    editor.setAdaptColors(false);
    expect(shown(editor)).toEqual(["rgb(255, 255, 255)"]);
    expect(editor.getHTML()).toBe(html);
  });
});
test("the default accent is the brand green, in a shade that is readable on the page", () => {
  const accentOn = (background: string) => {
    document.body.style.background = background;
    const { element } = make({ content: "<p>a</p>" });
    document.body.style.background = "";
    return parseColor(element.querySelector<HTMLElement>(".kolom")!.style.getPropertyValue("--kolom-auto-accent"))!;
  };
  expect(accentOn("#ffffff").slice(0, 3)).toEqual([15, 118, 110]);
  const [r, g, b] = accentOn("#0b0f19");
  expect(contrast([r, g, b], [11, 15, 25])).toBeGreaterThanOrEqual(4.5);
  expect(g).toBeGreaterThan(r);
});
