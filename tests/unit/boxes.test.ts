import { TextSelection } from "prosemirror-state";
import { mathFormulas } from "../../src/math";
import { make, select, selectAll, typeKeys } from "./helpers";

const event = () => new Event("paste") as ClipboardEvent;
/** What the view does when someone types over a selection of more than one block. */
const typeOver = (editor: ReturnType<typeof make>["editor"], text: string) => {
  const { view } = editor;
  const { from, to } = view.state.selection;
  const usual = () => view.state.tr.insertText(text);
  if (!view.someProp("handleTextInput", (handle) => handle(view, from, to, text, usual))) view.dispatch(usual());
};
const load = (content: string) => make({ content }).editor.getHTML();
const press = (editor: ReturnType<typeof make>["editor"], key: string) =>
  editor.view.dom.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));

const faq = "<details><summary>Q</summary><p>A</p></details>";
const note = '<aside class="kolom-note" data-note="warning"><p>Care</p></aside>';

test("sections and notes load and save", () => {
  for (const html of [faq, note, `<ul><li><p>a</p>${faq}</li></ul>`, `<details><summary>Q</summary>${note}<ul><li><p>x</p></li></ul></details>`])
    expect(load(html)).toBe(html);
});

test("other ways to write them are read", () => {
  expect(load("<details open><summary><h3>Q <b>x</b></h3></summary>A</details>")).toBe("<details><summary>Q <strong>x</strong></summary><p>A</p></details>");
  expect(load("<details><p>A</p><summary>Q</summary></details>")).toBe(faq);
  expect(load("<details>A</details>")).toBe("<details><summary></summary><p>A</p></details>");
  expect(load("<details><summary>Q</summary></details>")).toBe("<details><summary>Q</summary><p></p></details>");
  expect(load("<summary>lonely</summary>")).toBe("<p>lonely</p>");
  expect(load("<aside><p>plain</p></aside>")).toBe("<p>plain</p>");
  expect(load('<aside class="kolom-note" data-note="evil"><p>x</p></aside>')).toBe('<aside class="kolom-note" data-note="info"><p>x</p></aside>');
});

test("toggleDetails puts the selected blocks in a section and takes them out again", () => {
  const { editor } = make({ content: "<p>a</p><p>b</p>" });
  selectAll(editor);
  expect(editor.run("toggleDetails")).toBe(true);
  typeKeys(editor, "Title"); // the cursor is in the title
  expect(editor.getHTML()).toBe("<details><summary>Title</summary><p>a</p><p>b</p></details>");
  select(editor, "b", true);
  expect(editor.run("toggleDetails")).toBe(true);
  expect(editor.getHTML()).toBe("<p>Title</p><p>a</p><p>b</p>");
  const empty = make({ content: "<p>a</p>" }).editor;
  empty.run("toggleDetails");
  empty.run("toggleDetails");
  expect(empty.getHTML()).toBe("<p>a</p>");
});

test("setNote makes, changes and removes a note", () => {
  const { editor } = make({ content: "<p>Care</p>" });
  select(editor, "Care", true);
  expect(editor.run("setNote", "warning")).toBe(true);
  expect(editor.getHTML()).toBe(note);
  editor.run("setNote", "danger");
  expect(editor.getHTML()).toBe(note.replace("warning", "danger"));
  editor.run("setNote", null);
  expect(editor.getHTML()).toBe("<p>Care</p>");
  for (const bad of ["evil", 1, undefined]) expect(editor.run("setNote", bad)).toBe(false);
  expect(editor.can("setNote", null)).toBe(false);
});

test("Enter in the title goes to the text, and Backspace at its start takes the section away", () => {
  const { editor } = make({ content: "<details><summary>Q</summary><p></p></details>" });
  select(editor, "Q", true);
  press(editor, "Enter");
  typeKeys(editor, "A");
  expect(editor.getHTML()).toBe(faq);
  select(editor, "Q", true);
  press(editor, "Enter");
  typeKeys(editor, "B");
  expect(editor.getHTML()).toBe("<details><summary>Q</summary><p>B</p><p>A</p></details>");
  const { state } = editor.view;
  editor.view.dispatch(state.tr.setSelection((state.selection.constructor as any).create(state.doc, 2)));
  press(editor, "Backspace");
  expect(editor.getHTML()).toBe("<p>Q</p><p>B</p><p>A</p>");
});

test("Enter twice at the end leaves a note and a section", () => {
  for (const [html, at] of [[faq, "A"], [note, "Care"]]) {
    const { editor } = make({ content: html });
    select(editor, at, true);
    press(editor, "Enter");
    press(editor, "Enter");
    typeKeys(editor, "after");
    expect(editor.getHTML()).toBe(`${html}<p>after</p>`);
  }
});

test("blocks move inside a section, but not above its title", () => {
  const { editor } = make({ content: "<p>x</p><details><summary>Q</summary><p>a</p><p>b</p></details>" });
  select(editor, "b", true);
  editor.run("moveBlockUp");
  expect(editor.getHTML()).toBe("<p>x</p><details><summary>Q</summary><p>b</p><p>a</p></details>");
  editor.run("moveBlockUp");
  editor.view.state.doc.check();
  expect(editor.getHTML()).toBe("<details><summary>Q</summary><p>b</p><p>a</p></details><p>x</p>");
});

test("switched off, only their text is pasted", () => {
  const { editor } = make({ disable: ["details", "note"] });
  editor.view.pasteHTML(faq + note, event());
  expect(editor.getHTML()).toBe("<p>Q</p><p>A</p><p>Care</p>");
  expect(editor.run("toggleDetails")).toBe(false);
  expect(editor.run("setNote", "info")).toBe(false);
});

test.each(["insertHorizontalRule", "Shift-Enter", "type", "delete", "Enter", "paste text", "paste list", "setMath", "insertTable", "insertTableOfContents"])("%s works on a selection from a note into a section, and back", (command) => {
  const note = '<aside class="kolom-note" data-note="info"><p>one</p></aside>';
  const section = "<details><summary>two</summary><p>three</p></details>";
  for (const content of [note + section, section + note, `<ul><li><p>x</p></li></ul>${section}`]) {
    const { editor } = make({ content, extensions: [mathFormulas(() => {})] });
    const size = editor.view.state.doc.content.size;
    for (let from = 1; from < size; from++)
      for (let to = from; to < size; to++) {
        editor.setHTML(content);
        const { doc, tr } = editor.view.state;
        editor.view.dispatch(tr.setSelection(TextSelection.between(doc.resolve(from), doc.resolve(to))));
        const args = { insertTable: { rows: 1, columns: 1 }, setMath: { latex: "x", block: false } }[command];
        const act = () => {
          if (command === "type") return typeOver(editor, "x");
          if (command === "delete") return editor.view.dispatch(editor.view.state.tr.deleteSelection());
          if (command === "paste text") return editor.view.pasteText("x", event());
          if (command === "paste list") return editor.view.pasteHTML("<ul><li>y</li></ul>", event());
          if (!command.endsWith("Enter")) return editor.run(command, args);
          const key = new KeyboardEvent("keydown", { key: "Enter", shiftKey: command !== "Enter" });
          return editor.view.someProp("handleKeyDown", (handle) => handle(editor.view, key));
        };
        expect(act, `${from}-${to} in ${content}`).not.toThrow();
        editor.view.state.doc.check();
      }
    editor.destroy();
  }
});
