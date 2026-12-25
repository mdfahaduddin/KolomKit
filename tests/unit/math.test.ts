import { defaultToolbar } from "../../src";
import { mathFormulas, renderSavedMath, type MathRenderer } from "../../src/math";
import { make, select, typeKeys } from "./helpers";

const calls: [string, boolean][] = [];
const render: MathRenderer = (latex, element, isBlock) => {
  calls.push([latex, isBlock]);
  if (latex === "bad") throw new Error("no");
  element.innerHTML = "<b>drawn</b>";
};
const editorWith = (content = "", options = {}) => make({ content, extensions: [mathFormulas(render)], ...options }).editor;
const inline = '<p>a <span class="kolom-math">x &lt; y^2</span> b</p>';
const block = '<p class="kolom-math">\\frac{a}{b}</p>';

test("formulas are saved as LaTeX and drawn in the editor", () => {
  calls.length = 0;
  const editor = editorWith(inline + block);
  expect(editor.getHTML()).toBe(inline + block);
  expect(calls).toEqual([["x < y^2", false], ["\\frac{a}{b}", true]]);
  expect(editor.root.querySelectorAll(".kolom-math b")).toHaveLength(2);
  expect(editor.getText()).toContain("x < y^2");
});

test("setMath adds, changes and moves a formula to its own line", () => {
  const editor = editorWith("<p>ab</p>");
  select(editor, "a", true);
  expect(editor.run("setMath", { latex: " x^2 " })).toBe(true);
  expect(editor.getHTML()).toBe('<p>a<span class="kolom-math">x^2</span>b</p>');
  for (const bad of [{ latex: "" }, { latex: 1 }, {}, undefined, { latex: "x".repeat(5001) }]) expect(editor.run("setMath", bad)).toBe(false);
  const own = editorWith("<p>a</p>");
  select(own, "a", true);
  own.run("setMath", { latex: "x", block: true });
  expect(own.getHTML()).toBe('<p>a</p><p class="kolom-math">x</p><p></p>');
});

test("$$x$$ becomes a formula, prices do not", () => {
  const editor = editorWith();
  typeKeys(editor, "is $$x^2$$ or $5 and $6$.");
  expect(editor.getHTML()).toBe('<p>is <span class="kolom-math">x^2</span> or $5 and $6$.</p>');
});

test("a formula that cannot be drawn shows its text", () => {
  const editor = editorWith('<p><span class="kolom-math">bad</span></p>');
  expect(editor.root.querySelector(".kolom-math")!.textContent).toBe("bad");
  expect(editor.getHTML()).toBe('<p><span class="kolom-math">bad</span></p>');
});

test("saved formulas are drawn once", () => {
  const box = document.createElement("div");
  box.innerHTML = inline + block + '<p class="kolom-math">bad</p>';
  calls.length = 0;
  renderSavedMath(box, render);
  renderSavedMath(box, render);
  expect(calls).toHaveLength(3);
  expect(box.querySelectorAll("b")).toHaveLength(2);
  expect(box.lastElementChild!.textContent).toBe("bad");
});

test("the button is in the default toolbar only with the extension, and disable works", () => {
  expect(defaultToolbar).not.toContain("math");
  expect(make().editor.hasToolbarItem("math")).toBe(false);
  expect(editorWith().hasToolbarItem("math")).toBe(true);
  expect(editorWith("", { toolbar: ["bold"] }).hasToolbarItem("math")).toBe(false);
  const off = editorWith("", { disable: ["math"] });
  expect(off.hasToolbarItem("math")).toBe(false);
  expect(off.run("setMath", { latex: "x" })).toBe(false);
});

test("without the extension, the LaTeX stays as text", () => {
  expect(make({ content: inline }).editor.getHTML()).toBe("<p>a x &lt; y^2 b</p>");
});
