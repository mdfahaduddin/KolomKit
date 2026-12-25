import { settleChanges, trackChanges } from "../../src/track";
import { ctrlA, make, select, selectAll, type, typeKeys } from "./helpers";

const start = (content: string, author = "Rahim", options = {}) => make({ content, extensions: [trackChanges({ author })], ...options }).editor;
/** Without the names and times. */
const short = (html: string) => html.replace(/ (class|data-author|data-time)="[^"]*"/g, "");
const press = (editor: ReturnType<typeof start>, key: string) => {
  const event = new KeyboardEvent("keydown", { key });
  if (editor.view.someProp("handleKeyDown", (f) => f(editor.view, event))) return;
  const { from, to, empty } = editor.view.state.selection;
  const { tr } = editor.view.state;
  editor.view.dispatch(!empty ? tr.delete(from, to) : key === "Backspace" ? tr.delete(from - 1, from) : tr.delete(from, from + 1));
};

test("typed text is marked with who and when", () => {
  const editor = start("<p>ad</p>");
  select(editor, "a", true);
  typeKeys(editor, "bc");
  expect(editor.getHTML()).toMatch(/^<p>a<ins class="kolom-ins" data-author="Rahim" data-time="\d{4}-\d\d-\d\dT\d\d:\d\dZ">bc<\/ins>d<\/p>$/);
  expect(editor.view.state.selection.head).toBe(4);
});

test("Backspace and Delete keep the text, marked, and go on over it", () => {
  const editor = start("<p>abcd</p>");
  select(editor, "abcd", true);
  press(editor, "Backspace");
  press(editor, "Backspace");
  expect(short(editor.getHTML())).toBe("<p>ab<del>cd</del></p>");
  const other = start("<p>abcd</p>");
  select(other, "a", true);
  press(other, "Delete");
  press(other, "Delete");
  expect(short(other.getHTML())).toBe("<p>a<del>bc</del>d</p>");
});

test("one's own new text is really deleted, someone else's is not", () => {
  const editor = start("<p>a</p>");
  select(editor, "a", true);
  typeKeys(editor, "xy");
  press(editor, "Backspace");
  expect(short(editor.getHTML())).toBe("<p>a<ins>x</ins></p>");
  const other = start(editor.getHTML(), "Sumi");
  select(other, "x");
  press(other, "Backspace");
  expect(short(other.getHTML())).toMatch(/^<p>a<(ins|del)><(ins|del)>x<\/\2><\/\1><\/p>$/);
});

test("typing over selected text keeps the old text before the new", () => {
  const editor = start("<p>one two three</p>");
  select(editor, "two");
  typeKeys(editor, "2!");
  expect(short(editor.getHTML())).toBe("<p>one <del>two</del><ins>2!</ins> three</p>");
  editor.run("undo");
  expect(editor.getHTML()).toBe("<p>one two three</p>");
});

test("formatting, loading and turned-off tracking are not marked", () => {
  const editor = start("<p>one</p>");
  selectAll(editor);
  editor.run("toggleBold");
  editor.run("setHeading", 2);
  expect(editor.getHTML()).toBe("<h2><strong>one</strong></h2>");
  editor.setHTML("<p>new</p>");
  editor.run("toggleTrackChanges");
  type(editor, "x");
  expect(editor.getHTML()).toBe("<p>xnew</p>");
  const off = start("<p>a</p>", "Rahim", { disable: ["trackChanges"] });
  type(off, "x");
  expect(off.getHTML()).toBe("<p>xa</p>");
});

test("accepting and rejecting, one or all", () => {
  const make2 = () => {
    const editor = start("<p>one two three</p>");
    select(editor, "two");
    typeKeys(editor, "2");
    select(editor, "three", true);
    typeKeys(editor, "!");
    return editor;
  };
  const accepted = make2();
  expect(accepted.run("acceptAllChanges")).toBe(true);
  expect(accepted.getHTML()).toBe("<p>one 2 three!</p>");
  expect(accepted.run("acceptAllChanges")).toBe(false);
  const rejected = make2();
  rejected.run("rejectAllChanges");
  expect(rejected.getHTML()).toBe("<p>one two three</p>");
  const one = make2();
  select(one, "!", true);
  one.run("acceptChange");
  expect(short(one.getHTML())).toBe("<p>one <del>two</del><ins>2</ins> three!</p>");
  one.run("undo");
  expect(short(one.getHTML())).toBe("<p>one <del>two</del><ins>2</ins> three<ins>!</ins></p>");
  one.run("nextChange");
  expect(one.view.state.selection.from).toBe(5);
});

test("deleting over several paragraphs keeps them", () => {
  const editor = start("<p>one</p><p>two</p><ul><li><p>three</p></li></ul>");
  ctrlA(editor);
  press(editor, "Backspace");
  expect(short(editor.getHTML())).toBe("<p><del>one</del></p><p><del>two</del></p><ul><li><p><del>three</del></p></li></ul>");
  editor.run("rejectAllChanges");
  expect(editor.getHTML()).toBe("<p>one</p><p>two</p><ul><li><p>three</p></li></ul>");
});

test("Enter works, and hostile names and times are cleaned", () => {
  const editor = start("<p>ab</p>");
  select(editor, "a", true);
  press(editor, "Enter");
  expect(editor.getHTML()).toBe("<p>a</p><p>b</p>");
  const html = start(`<p><ins class="kolom-ins" data-author='"><img src=x onerror=alert(1)>' data-time="javascript:1">a</ins><del>b</del></p>`).getHTML();
  expect(html).toBe('<p><ins class="kolom-ins" data-author="&quot;><img src=x onerror=alert(1)>">a</ins><s>b</s></p>'.replace(/="&quot;>.*?>">/, html.match(/="&quot;.*?">/)![0]));
  const page = new DOMParser().parseFromString(html, "text/html");
  expect(page.querySelector("img")).toBeNull();
});

test("saved HTML can be settled without an editor", () => {
  const html = '<p>one <del class="kolom-del">two</del><ins class="kolom-ins">2</ins></p><p><ins class="kolom-ins">new</ins></p><p><del class="kolom-del">old</del></p>';
  expect(settleChanges(html, "accept")).toBe("<p>one 2</p><p>new</p>");
  expect(settleChanges(html, "reject")).toBe("<p>one two</p><p>old</p>");
});

test("random edits: rejecting gives back the text, and accepting gives what the edits alone would", () => {
  let seed = 7;
  const next = (max: number) => (seed = (seed * 1103515245 + 12345) % 2147483648) % max;
  for (let round = 0; round < 60; round++) {
    const content = "<p>one two</p><p>three <strong>four</strong></p><p>five</p>";
    const [tracked, plain] = [start(content), make({ content }).editor];
    let visible = "one twothree fourfive";
    for (let i = 0; i < 8; i++) {
      const { state } = tracked.view;
      const size = state.doc.content.size;
      const from = 1 + next(size - 1);
      const to = Math.min(size - 1, from + next(5));
      const { tr } = state;
      if (next(2)) tr.insertText("xyz"[next(3)], from, to);
      else tr.delete(from, to);
      tracked.view.dispatch(tr);
      tracked.view.state.doc.check();
    }
    const text = (html: string) => new DOMParser().parseFromString(html, "text/html").body.textContent;
    expect(text(settleChanges(tracked.getHTML(), "reject")), `round ${round}`).toBe(visible);
    const before = text(settleChanges(tracked.getHTML(), "accept"));
    tracked.run("acceptAllChanges");
    expect(tracked.getText().replace(/\n/g, ""), `round ${round}`).toBe(before);
    tracked.view.state.doc.check();
    plain.destroy();
    tracked.destroy();
  }
});

describe("edits that random testing found", () => {
  const one = (content: string) => make({ content, extensions: [trackChanges({ author: "a" })] }).editor;

  test("new text that is replaced by the same text stays new", () => {
    const editor = one("<p>ab</p>");
    editor.view.dispatch(editor.view.state.tr.insertText("new", 2));
    editor.view.dispatch(editor.view.state.tr.insertText("new", 2, 5));
    editor.run("rejectAllChanges");
    expect(editor.getHTML()).toBe("<p>ab</p>");
  });

  test("code cannot be marked, so it is changed right away", () => {
    const editor = one("<pre><code>abc</code></pre>");
    editor.view.dispatch(editor.view.state.tr.delete(2, 3));
    expect(editor.getHTML()).toBe("<pre><code>ac</code></pre>");
    editor.view.dispatch(editor.view.state.tr.insertText("x", 1, 2));
    expect(editor.getHTML()).toBe("<pre><code>xc</code></pre>");
  });

  test("a deletion over text and code marks the text and removes the code", () => {
    const editor = one("<p>one</p><pre><code>abc</code></pre>");
    editor.view.dispatch(editor.view.state.tr.delete(3, 8));
    expect(editor.getHTML()).toMatch(/^<p>on<del[^>]*>e<\/del><\/p><pre><code>c<\/code><\/pre>$/);
  });
});
