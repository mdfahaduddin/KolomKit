import { TextSelection } from "prosemirror-state";
import { TableMap } from "prosemirror-tables";
import { make, select } from "./helpers";

type E = ReturnType<typeof make>["editor"];
const load = (content: string) => make({ content }).editor.getHTML();
const paste = (editor: E, html: string) => editor.view.pasteHTML(html, new Event("paste") as ClipboardEvent);
const pasteInto = (content: string, at: string, html: string) => {
  const { editor } = make({ content });
  if (at) select(editor, at);
  paste(editor, html);
  editor.view.state.doc.check();
  return editor;
};

describe("pasting cells into merged cells", () => {
  const pq = "<table><tr><td>P</td><td>Q</td></tr></table>";
  const cells = (html: string) =>
    [...new DOMParser().parseFromString(html, "text/html").querySelectorAll("tr")].map((row) =>
      [...row.children].map((cell) => cell.textContent).join("|"));

  test("fewer rows than the cell spans: the rest of the cell stays, empty", () => {
    const editor = pasteInto("<p>q</p><table><tr><td rowspan=2>M</td><td>b1</td></tr><tr><td>b2</td></tr></table>", "M", pq);
    expect(cells(editor.getHTML())).toEqual(["P|Q", "|b2"]);
    editor.run("undo");
    expect(editor.getHTML()).toContain('rowspan="2"');
  });
  test("with a long text before the table", () => {
    const editor = pasteInto(
      "<h1>Quarterly report</h1><p>Figures for each region are below.</p><table><tr><td>a1</td><td rowspan=2>MM</td></tr><tr><td>a2</td></tr></table>", "MM", pq);
    expect(cells(editor.getHTML())).toEqual(["a1|P|Q", "a2||"]);
  });
  test("next to cells that span rows on both sides of it", () => {
    const editor = pasteInto(
      "<p>say</p><table><tr><td>a</td><td rowspan=3>b</td><td rowspan=3>c</td></tr><tr><td>x</td></tr><tr><td>d</td></tr></table>", "x", "<table><tr><td>1</td><td>2</td><td>3</td></tr></table>");
    expect(cells(editor.getHTML())).toEqual(["a|b|c", "1|2|3", "d||"]);
  });

  test("any cells into any cell: what is pasted is there, the rest stays, and one undo restores it", () => {
    let seed = 11;
    const next = (n: number) => (seed = (seed * 16807) % 2147483647) % n;
    const random = (name: string) => {
      let i = 0;
      return `<table>${Array.from({ length: 1 + next(4) }, () =>
        `<tr>${Array.from({ length: 1 + next(3) }, () => `<td colspan=${1 + next(2)} rowspan=${1 + next(3)}>${name}${i++}.</td>`).join("")}</tr>`).join("")}</table>`;
    };
    for (let i = 0; i < 150; i++) {
      const content = `<p>${"z".repeat(next(30))}</p>${random("t")}<p>end</p>`;
      const pasted = random("n");
      const { editor } = make({ content });
      const before = editor.getHTML();
      const names = before.match(/t\d+\./g)!;
      select(editor, names[next(names.length)]);
      paste(editor, pasted);
      const { doc } = editor.view.state;
      doc.check();
      const info = `${content}\n${pasted}\n${editor.getHTML()}`;
      doc.descendants((node) => {
        if (node.type.name === "table") expect(TableMap.get(node).problems, info).toBeNull();
      });
      for (const name of load(pasted).match(/n\d+\./g)!) expect(editor.getText(), info).toContain(name);
      expect((editor.getHTML().match(/<table/g) ?? []).length, info).toBe(1);
      expect(load(editor.getHTML()), info).toBe(editor.getHTML());
      editor.run("undo");
      expect(editor.getHTML(), info).toBe(before);
    }
  });
});

describe("lines of code that end up in a paragraph", () => {
  const content = "<pre><code>one\ntwo\nthree</code></pre><p>para</p>";
  test("are saved as lines", () => {
    const { editor } = make({ content });
    const { state } = editor.view;
    editor.view.dispatch(state.tr.setSelection(TextSelection.create(state.doc, 1, 8)));
    const code = editor.view.state.selection.content();
    select(editor, "para", true);
    editor.view.dispatch(editor.view.state.tr.replaceSelection(code));
    expect(editor.getHTML()).toContain("<p>paraone<br>two</p>");
    expect(load(editor.getHTML())).toBe(editor.getHTML());
  });
  test("also after deleting from a paragraph into the code", () => {
    const { editor } = make({ content: "<p>hello</p><pre><code>one\n  two\n</code></pre>" });
    const { state } = editor.view;
    editor.view.dispatch(state.tr.delete(4, 10));
    expect(editor.getHTML()).toMatch(/^<p>hel[a-z]*<br>.*two<br><br><\/p>$/);
    expect(load(editor.getHTML())).toBe(editor.getHTML());
  });
  test("code itself keeps its line ends", () => expect(load(content)).toBe(content));
});

describe("blank lines", () => {
  test.each([
    ["<div>a</div><div><br></div><div>b</div>", "<p>a</p><p></p><p>b</p>"],
    ["<div>a<br></div>", "<p>a</p>"],
    ["<div>a<div><br></div><div>b</div></div>", "<p>a</p><p></p><p>b</p>"],
    ["<div><span>a<br></span></div><div><span><br></span></div><div>b</div>", "<p>a</p><p></p><p>b</p>"],
    ["<div>a<br><br></div><div>b</div>", "<p>a<br><br></p><p>b</p>"],
    ["<p>a</p><br><p>b</p>", "<p>a</p><p></p><p>b</p>"],
    ["<blockquote>a<br></blockquote>", "<blockquote><p>a</p></blockquote>"],
    ["<blockquote><br></blockquote>", "<blockquote><p></p></blockquote>"],
    ["<ul><li>a<br><ul><li>b</li></ul></li></ul>", "<ul><li><p>a</p><ul><li><p>b</p></li></ul></li></ul>"],
    ["a<br>b", "<p>a<br>b</p>"],
    ["<br>", ""],
    ["<div><br></div>", ""],
    ["<table><tr><td><div>a</div><div><br></div><div>b</div></td></tr></table>",
      "<table><tbody><tr><td><p>a</p><p></p><p>b</p></td></tr></tbody></table>"],
  ])("%s", (html, expected) => {
    expect(load(html)).toBe(expected);
    // A paste ends where its last text ends, so a break or an empty quote there is not part of it.
    if (expected && !/<br><br>|<p><\/p><\/bl/.test(expected)) expect(pasteInto("", "", html).getHTML()).toBe(expected);
  });
});

test("a colour chosen here is stored the same way as a loaded one", () => {
  const { editor } = make({ content: '<p><span style="color: #000000">a</span>b</p>' });
  select(editor, "b");
  const { state } = editor.view;
  editor.view.dispatch(state.tr.setSelection(TextSelection.create(state.doc, 2, 3)));
  editor.run("setTextColor", "#000000");
  expect(editor.getHTML()).toBe('<p><span style="color: rgb(0, 0, 0);">ab</span></p>');
});

test("captions made of paragraphs", () => {
  expect(load("<table><caption><p>cap</p></caption><tr><td>a</td></tr></table>")).toMatch(/^<p>cap<\/p><table>/);
});

test.each(["<div align=center><p>x</p><div>y</div></div>", "<center>x<p>y</p></center>", "<div style='text-align:center'><h2>x</h2>y</div>"])(
  "alignment of a wrapper reaches the text: %s", (html) => {
    expect(load(html).match(/text-align: center/g)).toHaveLength(2);
  });
