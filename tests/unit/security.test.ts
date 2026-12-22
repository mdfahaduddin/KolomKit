import { make } from "./helpers";

type Editor = ReturnType<typeof make>["editor"];
const paste = (editor: Editor, html: string) => editor.view.pasteHTML(html, new Event("paste") as ClipboardEvent);
/** Every tag and attribute in the saved HTML, and the editor's own DOM, must be one the editor writes. */
const tags = (html: string) => {
  const box = document.createElement("div");
  box.innerHTML = html;
  return [...box.querySelectorAll("*")].map((e) => e.tagName.toLowerCase());
};

describe("a pasted ProseMirror context cannot create unsafe nodes", () => {
  test("a heading level that names a script element", () => {
    const { editor } = make();
    paste(editor, `<span data-pm-slice='0 0 ["heading",{"level":"ttp://www.w3.org/1999/xhtml script"}]'>alert(1)</span>`);
    expect(editor.getHTML()).not.toMatch(/script/i);
    expect(editor.view.dom.querySelector("script")).toBeNull();
  });

  test("block settings with CSS in them", () => {
    const { editor } = make();
    paste(editor,
      `<span data-pm-slice='0 0 ["paragraph",{"align":"left; position: fixed; inset: 0","lineHeight":"1; background: url(//x)","indent":"1; x: y","dir":"rtl\\" onclick=\\"x"}]'>hello</span>`);
    expect(editor.getHTML()).not.toMatch(/position|url|onclick|x: y/);
  });

  test("own copies still paste as before", () => {
    const { editor } = make({ content: "<ul><li><p>a</p></li></ul>" });
    paste(editor, `<ul data-pm-slice="3 3 []"><li><p>b</p></li></ul>`);
    expect(tags(editor.getHTML())).toEqual(["ul", "li", "p"]);
  });
});

test.each([
  ["heading", { level: "x" }],
  ["heading", { level: 9 }],
  ["paragraph", { align: "left; color: red" }],
  ["paragraph", { lineHeight: "9" }],
  ["paragraph", { indent: 99 }],
  ["paragraph", { dir: "auto" }],
  ["image", { src: "javascript:alert(1)" }],
  ["image", { src: "/a.png", width: "1; position: fixed" }],
  ["image", { src: "/a.png", align: "center; x: y" }],
  ["video", { src: "https://evil.example/embed" }],
  ["table_cell", { background: "red; position: fixed" }],
  ["table_cell", { rowspan: 999999 }],
  ["table_cell", { colspan: 0 }],
  ["table_cell", { colspan: 1.5 }],
  ["table_header", { colwidth: [99999999] }],
  ["mention", { id: 1, label: "a" }],
])("%s refuses unsafe attributes %j", (type, attrs) => {
  const { editor } = make();
  expect(() => editor.schema.nodes[type].create(attrs)).toThrow();
});

test("links refuse unsafe addresses", () => {
  const { editor } = make();
  expect(() => editor.schema.marks.link.create({ href: "javascript:alert(1)" })).toThrow();
});

test.each([
  `<span data-pm-slice='0 0 ["heading",{"level":2}]'>x</span>`,
  `<span data-pm-slice="0 0 [&quot;heading&quot;,{&quot;level&quot;:2}]">x</span>`,
])("a valid context of a copy from this editor is kept: %s", (html) => {
  const { editor } = make();
  paste(editor, html);
  expect(editor.getHTML()).toBe("<h2>x</h2>");
});

test("an invalid context is ignored, and the text is kept", () => {
  const { editor } = make();
  paste(editor, `<span data-pm-slice='0 0 ["heading",{"level":"9"}]'>x</span>`);
  expect(editor.getHTML()).toBe("<p>x</p>");
});

test.each([
  `<table><tr><td bgcolor="rgb(${"1".repeat(40000)}!">a</td></tr></table>`,
  `<table><colgroup><col width="${"1".repeat(40000)}x"></colgroup><tr><td>a</td></tr></table>`,
  `<table><tr><td width="${"1".repeat(40000)}x">a</td></tr></table>`,
])("long attribute values load quickly", (html) => {
  const start = performance.now();
  make({ content: html.repeat(5) });
  expect(performance.now() - start).toBeLessThan(1000);
});

test("a very long Word list marker is read quickly", async () => {
  const { readMarker } = await import("../../src/paste/list-marker");
  const start = performance.now();
  expect(readMarker("a" + ".".repeat(40000) + "!")).toEqual({ kind: "text" });
  expect(performance.now() - start).toBeLessThan(100);
});

describe("values that hide text or break the layout are dropped", () => {
  test.each(["#0000", "#00000000", "rgba(0,0,0,.0)", "rgba(0,0,0,-1)", "hsla(0,0%,0%,00)", "rgb(0 0 0 / .0)", "rgba(0,0,0,0.001)", "rgb(0 0 0 / 5%)"])(
    "nearly invisible colour %s",
    async (color) => {
      const { safeColor } = await import("../../src/core/safe");
      expect(safeColor(color)).toBeNull();
    },
  );
  test.each(["#000", "#0008", "rgba(0,0,0,0.5)", "rgb(0 0 0 / 50%)", "red", "rgb(1, 2, 3)"])("visible colour %s", async (color) => {
    const { safeColor } = await import("../../src/core/safe");
    expect(safeColor(color)).toBe(color);
  });
  test.each(["0px", "2px", "90000px", "0.1em", "50em", "1%", "9999%", "1pt", "500pt"])("font size %s", async (size) => {
    const { safeFontSize } = await import("../../src/core/safe");
    expect(safeFontSize(size)).toBeNull();
  });
  test.each(["6px", "12px", "200px", "1.5em", "1rem", "120%", "11pt"])("usable font size %s", async (size) => {
    const { safeFontSize } = await import("../../src/core/safe");
    expect(safeFontSize(size)).toBe(size);
  });
  test("image widths over the page", async () => {
    const { safeImageWidth } = await import("../../src/core/safe");
    expect([safeImageWidth("99999%"), safeImageWidth("99999"), safeImageWidth("100%"), safeImageWidth("1200")]).toEqual([
      null, null, "100%", "1200"]);
  });
  test("huge column widths", () => {
    const { editor } = make({ content: '<table><tbody><tr><td data-colwidth="999999999999"><p>a</p></td></tr></tbody></table>' });
    expect(editor.getHTML()).not.toContain("999999999999");
  });
});
