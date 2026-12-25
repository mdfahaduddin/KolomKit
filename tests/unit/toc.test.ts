import { tocEntries } from "../../src/core/toc";
import { make, select } from "./helpers";

const nav = (...items: [number, string, string][]) =>
  `<nav class="kolom-toc"><ul>${items.map(([level, id, text]) => `<li data-level="${level}"><a href="#${id}">${text}</a></li>`).join("")}</ul></nav>`;

test("the saved list links to every heading with text", () => {
  const { editor } = make({ content: '<nav class="kolom-toc"></nav><h2>My <b>plan</b></h2><h3>বাংলা লেখা</h3><h2></h2><h2>My plan</h2>' });
  expect(editor.getHTML()).toBe(
    nav([1, "kolom-my-plan", "My plan"], [2, "kolom-বাংলা-লেখা", "বাংলা লেখা"], [1, "kolom-my-plan-2", "My plan"]) +
    '<h2 id="kolom-my-plan">My <strong>plan</strong></h2><h3 id="kolom-বাংলা-লেখা">বাংলা লেখা</h3><h2></h2><h2 id="kolom-my-plan-2">My plan</h2>');
  expect(make({ content: editor.getHTML() }).editor.getHTML()).toBe(editor.getHTML());
});

test("without the list, headings have no id", () => {
  expect(make({ content: '<h2 id="x">A</h2>' }).editor.getHTML()).toBe("<h2>A</h2>");
});

test("a heading cannot put anything but text in the list", () => {
  const { editor } = make({ content: '<nav class="kolom-toc"></nav><h1>&lt;img src=x onerror=alert(1)&gt; "q"</h1>' });
  const box = document.createElement("div");
  box.innerHTML = editor.getHTML();
  expect(box.querySelector("img")).toBeNull();
  expect(box.querySelector("nav a")!.textContent).toBe('<img src=x onerror=alert(1)> "q"');
  expect(box.querySelector("h1")!.id).toBe("kolom-img-src-x-onerror-alert-1-q");
});

test("the list in the editor follows the headings, and a click goes to one", () => {
  const { editor } = make({ content: "<p>x</p><h2>One</h2><p>y</p>" });
  select(editor, "x", true);
  expect(editor.run("insertTableOfContents")).toBe(true);
  const list = () => [...editor.root.querySelectorAll(".kolom-toc a")].map((a) => a.textContent);
  expect(list()).toEqual(["One"]);
  select(editor, "y");
  editor.run("setHeading", 3);
  expect(list()).toEqual(["One", "y"]);
  Object.assign(Range.prototype, { getClientRects: () => [], getBoundingClientRect: () => new DOMRect() });
  editor.root.querySelectorAll<HTMLElement>(".kolom-toc a")[0].click();
  expect(editor.view.state.selection.$from.parent.textContent).toBe("One");
});

test("thousands of headings with the same text get their ids quickly", () => {
  const start = performance.now();
  const ids = tocEntries(Array.from({ length: 20_000 }, () => ({ level: 2, text: "x" }))).map(({ id }) => id);
  expect(performance.now() - start).toBeLessThan(1000);
  expect(ids.slice(0, 3)).toEqual(["kolom-x", "kolom-x-2", "kolom-x-3"]);
  expect(new Set(ids).size).toBe(20_000);
});

test("a heading that already looks numbered keeps ids apart", () => {
  const ids = tocEntries(["x", "x 2", "x", "x 2", "x"].map((text) => ({ level: 1, text }))).map(({ id }) => id);
  expect(ids).toEqual(["kolom-x", "kolom-x-2", "kolom-x-3", "kolom-x-2-2", "kolom-x-4"]);
});
