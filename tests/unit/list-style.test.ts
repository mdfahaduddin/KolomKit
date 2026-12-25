import { make, select, selectAll, typeKeys } from "./helpers";

const event = () => new Event("paste") as ClipboardEvent;
const load = (content: string) => make({ content }).editor.getHTML();
const ol = (style: string, ...items: string[]) =>
  `<ol style="list-style-type: ${style};">${items.map((i) => `<li><p>${i}</p></li>`).join("")}</ol>`;

test("letters, Roman and Bangla numbers load and save", () => {
  for (const style of ["lower-alpha", "upper-alpha", "lower-roman", "upper-roman", "bengali", "kolom-bangla"])
    expect(load(ol(style, "x"))).toBe(ol(style, "x"));
  const square = '<ul style="list-style-type: square;"><li><p>x</p></li></ul>';
  expect(load(square)).toBe(square);
});

test("other ways to write them are read, and unknown styles are left out", () => {
  expect(load('<ol type="a"><li>x</li></ol>')).toBe(ol("lower-alpha", "x"));
  expect(load('<ol type="I" start="3"><li>x</li></ol>')).toBe('<ol start="3" style="list-style-type: upper-roman;"><li><p>x</p></li></ol>');
  expect(load('<ol style="list-style-type: lower-latin"><li>x</li></ol>')).toBe(ol("lower-alpha", "x"));
  for (const bad of ["decimal", "none", "hebrew", "square", "url(https://x.com/a.png)"])
    expect(load(`<ol style="list-style: ${bad}"><li>x</li></ol>`)).toBe("<ol><li><p>x</p></li></ol>");
});

test("setListStyle changes the list around the cursor", () => {
  const { editor } = make({ content: "<ol><li>one</li><li>two</li></ol>" });
  select(editor, "two", true);
  expect(editor.run("setListStyle", "kolom-bangla")).toBe(true);
  expect(editor.getHTML()).toBe(ol("kolom-bangla", "one", "two"));
  editor.run("setListStyle", "decimal");
  expect(editor.getHTML()).toBe("<ol><li><p>one</p></li><li><p>two</p></li></ol>");
  editor.run("setListStyle", "square");
  expect(editor.getHTML()).toBe('<ul style="list-style-type: square;"><li><p>one</p></li><li><p>two</p></li></ul>');
  editor.run("setListStyle", null);
  expect(editor.getHTML()).toBe("<ul><li><p>one</p></li><li><p>two</p></li></ul>");
});

test("setListStyle makes a list of plain text, in one undo step", () => {
  const { editor } = make({ content: "<p>one</p><p>two</p>" });
  selectAll(editor);
  expect(editor.run("setListStyle", "lower-alpha")).toBe(true);
  expect(editor.getHTML()).toBe(ol("lower-alpha", "one", "two"));
  editor.run("undo");
  expect(editor.getHTML()).toBe("<p>one</p><p>two</p>");
});

test("setListStyle changes every selected list, and never turns one off", () => {
  const { editor } = make({ content: "<ol><li>a</li></ol><p>b</p><ol><li>c</li></ol>" });
  selectAll(editor);
  editor.run("setListStyle", "upper-roman");
  expect(editor.getHTML()).toBe(`${ol("upper-roman", "a")}<p>b</p>${ol("upper-roman", "c")}`);
});

test("setListStyle refuses anything else", () => {
  const { editor } = make({ content: "<ol><li>one</li></ol>" });
  select(editor, "one", true);
  for (const bad of ["hebrew", "x;color:red", 1, undefined, {}]) expect(editor.run("setListStyle", bad)).toBe(false);
  const off = make({ content: "<p>one</p>", disable: ["bulletList"] }).editor;
  expect(off.can("setListStyle", "disc")).toBe(false);
  expect(off.can("setListStyle", "decimal")).toBe(true);
});

test("a list starts by typing a Bangla number", () => {
  const { editor } = make();
  typeKeys(editor, "১. কলম");
  expect(editor.getHTML()).toBe(ol("bengali", "কলম"));
  const plain = make({ disable: ["listStyle"] }).editor;
  typeKeys(plain, "১. কলম");
  expect(plain.getHTML()).toBe("<p>১. কলম</p>");
});

test("lists pasted from Google Docs and Word keep letters and Roman numbers", () => {
  const paste = (html: string) => {
    const { editor } = make();
    editor.view.pasteHTML(html, event());
    return editor.getHTML();
  };
  expect(paste('<ol><li style="list-style-type:lower-roman">x</li><li style="list-style-type:lower-roman">y</li></ol>')).toBe(ol("lower-roman", "x", "y"));
  const word = (...markers: string[]) => markers.map((m) =>
    `<p class=MsoListParagraph style='mso-list:l0 level1 lfo1'><span style='mso-list:Ignore'>${m}<span>&nbsp;&nbsp;</span></span>x</p>`).join("");
  expect(paste(word("a)", "b)"))).toBe(ol("lower-alpha", "x", "x"));
  expect(paste(word("I.", "II."))).toBe(ol("upper-roman", "x", "x"));
  expect(paste(word("১।", "২।"))).toBe(ol("bengali", "x", "x"));
  expect(paste(word("ক)", "খ)"))).toBe(ol("kolom-bangla", "x", "x"));
  expect(paste(word("1.", "2."))).toBe("<ol><li><p>x</p></li><li><p>x</p></li></ol>");
});
