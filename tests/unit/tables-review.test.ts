import { CellSelection } from "prosemirror-tables";
import { adaptContentColors } from "../../src/core/adapt-content";
import { ctrlA, make, select, type } from "./helpers";

type E = ReturnType<typeof make>["editor"];
const row = (...cells: string[]) => `<tr>${cells.map((c) => `<td><p>${c}</p></td>`).join("")}</tr>`;
const table = (...rows: string[]) => `<table><tbody>${rows.join("")}</tbody></table>`;
const ab = table(row("a", "b"), row("c", "d"));
const load = (content: string) => make({ content }).editor.getHTML();
const paste = (editor: E, html: string) => editor.view.pasteHTML(html, new Event("paste") as ClipboardEvent);
const image = '<figure><img src="/a.png" alt=""></figure>';

test.each([
  ["<p>z</p>", ""], ["<hr>", ""], [image, ""], [ab, ""], ["<hr>", "<hr>"], ["", "<hr>"], [image, image], ["<p>z</p>", "<p>y</p>"],
])("deleting a table between %j and %j leaves everything else and a place to type", (before, after) => {
  for (const command of ["deleteTable", "deleteRow"]) {
    const { editor } = make({ content: before + table(row("x")) + after });
    select(editor, "x");
    expect(editor.run(command)).toBe(true);
    editor.view.state.doc.check();
    type(editor, "T");
    const html = editor.getHTML();
    expect(html).toContain("T");
    expect(html.replace("<p>T</p>", "").replace("T", "")).toBe(before + after);
  }
});

describe("loading uneven and hostile tables", () => {
  test.each([40, 150, 1000])("%i overlapping spans load quickly and keep their text", (n) => {
    const start = performance.now();
    const { editor } = make({ content: `<table>${"<tr><td rowspan=1000 colspan=100>a</td></tr>".repeat(n)}</table>` });
    expect(performance.now() - start).toBeLessThan(20_000); // without a limit on spans, this takes minutes
    expect(editor.getText().replace(/\s/g, "")).toBe("a".repeat(n));
    expect(load(editor.getHTML())).toBe(editor.getHTML());
  });
  test("a very uneven table keeps its text too", () => {
    const { editor } = make({ content: `<table><tr>${"<td>a".repeat(300)}</tr>${"<tr><td>b".repeat(300)}</table>` });
    expect(editor.getText().replace(/\s/g, "")).toBe("a".repeat(300) + "b".repeat(300));
  });
  test("missing cells are added at the end of a row", () => {
    expect(load("<table><thead><tr><th>N</th><th>A</th></tr></thead><tr><td>1</td><td>2</td><td>3</td></tr></table>")).toBe(
      "<table><tbody><tr><th><p>N</p></th><th><p>A</p></th><th><p></p></th></tr><tr><td><p>1</p></td><td><p>2</p></td><td><p>3</p></td></tr></tbody></table>");
  });
  test("uneven tables with widths stay the same after saving and typing", () => {
    const html = '<table><colgroup><col style="width:100px"><col style="width:200px"></colgroup><tr><td>a</td></tr><tr><td>b</td><td>c</td></tr></table>';
    const { editor } = make({ content: html });
    const saved = editor.getHTML();
    expect(saved).toContain('<col style="width: 100px;"><col style="width: 200px;">');
    select(editor, "a", true);
    type(editor, "!");
    expect(editor.getHTML().replace("!", "")).toBe(saved);
  });
  test("random tables are stable", () => {
    let seed = 7;
    const next = (n: number) => (seed = (seed * 16807) % 2147483647) % n;
    for (let i = 0; i < 80; i++) {
      const rows = Array.from({ length: 1 + next(5) }, () =>
        `<tr>${Array.from({ length: next(5) }, () => `<t${"dh"[next(2)]} colspan=${next(4)} rowspan=${next(4)}${next(3) ? "" : ` width=${40 + next(90)}`}>x</td>`).join("")}</tr>`);
      const html = `<table>${next(3) ? "" : "<col width=50><col width=70>"}${rows.join("")}</table><p>end</p>`;
      const { editor } = make({ content: html });
      editor.view.state.doc.check();
      const saved = editor.getHTML();
      expect(load(saved), html).toBe(saved);
      select(editor, "end", true);
      type(editor, "!");
      expect(editor.getHTML().replace("!", ""), html).toBe(saved);
    }
  });
});

test("copied cells keep their colour as cells", () => {
  const { editor } = make({ content: `${table(`<tr><td style="background-color: pink;"><p>a</p></td><td><p>b</p></td></tr>`)}<p>x</p>` });
  const { state } = editor.view;
  const cells = state.doc.child(0);
  const slice = state.doc.slice(2, 2 + cells.child(0).child(0).nodeSize);
  const { dom } = editor.view.serializeForClipboard(slice);
  select(editor, "b");
  paste(editor, dom.innerHTML);
  expect(editor.getHTML()).not.toContain("<mark");
  expect(editor.getHTML().match(/<td style="background-color: pink;">/g)).toHaveLength(2);
});

test.each([
  ["<table><tr><td>1</td><td rowspan=2>M</td></tr><tr><td>2</td></tr></table>", '<td rowspan="2"><p>M</p></td>'],
  ["<table><tr><td rowspan=2 colspan=2>M</td></tr><tr></tr></table>", '<td colspan="2" rowspan="2"><p>M</p></td>'],
])("a pasted table that ends with a merged cell goes into the cells: %s", (html, merged) => {
  const { editor } = make({ content: ab });
  select(editor, "a");
  paste(editor, html);
  editor.view.state.doc.check();
  expect(editor.getHTML()).toContain(merged);
  editor.run("undo");
  expect(editor.getHTML()).toBe(ab);
});

describe("after Ctrl+A", () => {
  test("table commands work on the whole table when it is all there is", () => {
    const { editor } = make({ content: ab });
    ctrlA(editor);
    editor.run("setCellColor", "pink");
    expect(editor.getHTML().match(/pink/g)).toHaveLength(4);
    ctrlA(editor);
    editor.run("deleteRow");
    expect(editor.getHTML()).toBe("");
  });
  test("with other text around it they are off and never throw", () => {
    const { editor } = make({ content: `${table('<tr><td colspan="2"><p>a</p></td></tr>')}<p>z</p>` });
    ctrlA(editor);
    for (const name of ["splitCell", "mergeCells", "deleteRow", "addRowAfter"]) {
      expect(editor.can(name)).toBe(false);
      expect(editor.run(name)).toBe(false);
    }
  });
});

test("links on coloured cells are readable", () => {
  const html = '<table><tbody><tr><td style="background-color: rgb(59, 130, 246);"><p><a href="/x">link</a></p></td></tr></tbody></table><p><a href="/y">plain</a></p>';
  const { editor } = make({ content: html, theme: "light" });
  expect([...editor.view.dom.querySelectorAll<HTMLElement>("a span")].filter((s) => s.style.color).map((s) => s.textContent)).toEqual(["link"]);
  const element = document.createElement("div");
  element.innerHTML = html.replace("rgb(59, 130, 246)", "rgb(34, 34, 34)");
  for (const a of element.querySelectorAll("a")) a.setAttribute("class", "l");
  document.body.append(element, Object.assign(document.createElement("style"), { textContent: ".l { color: rgb(0, 0, 238) }" }));
  const before = element.innerHTML;
  const stop = adaptContentColors(element);
  expect(element.querySelector("a")!.style.color).not.toBe("");
  expect(element.querySelectorAll("a")[1].style.color).toBe("");
  stop();
  expect(element.innerHTML).toBe(before);
});

test("a horizontal line or line break does not delete several selected cells", () => {
  const { editor } = make({ content: ab });
  const { state } = editor.view;
  editor.view.dispatch(state.tr.setSelection(CellSelection.create(state.doc, 2, 7)));
  const before = editor.getHTML();
  expect(editor.can("insertHorizontalRule")).toBe(false);
  editor.view.someProp("handleKeyDown", (f) => f(editor.view, new KeyboardEvent("keydown", { key: "Enter", shiftKey: true })));
  expect(editor.getHTML()).toBe(before);
});

test("settings of cells from other editors", () => {
  expect(load('<table><caption> </caption><tr><td bgcolor="ff0000" dir="rtl">a</td><td align="right"><div>b</div></td></tr></table>')).toBe(
    '<table><tbody><tr><td style="background-color: rgb(255, 0, 0);"><p dir="rtl">a</p></td><td><p style="text-align: right;">b</p></td></tr></tbody></table>');
  expect(load('<table><tr><td colspan="2">t</td></tr><tr><td width="100">a</td><td width="50">b</td></tr></table>')).toContain(
    '<colgroup><col style="width: 100px;"><col style="width: 50px;"></colgroup>');
  expect(load("<table><tfoot><tr><td>foot</td></tr></tfoot><tbody><tr><td>body</td></tr></tbody></table>")).toBe(table(row("body"), row("foot")));
});
