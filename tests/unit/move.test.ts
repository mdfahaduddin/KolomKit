import { TextSelection } from "prosemirror-state";
import { make, select, selectAll } from "./helpers";
import { showShortcut } from "../../src/ui/toolbar";

const run = (content: string, at: string, ...commands: string[]) => {
  const { editor } = make({ content });
  select(editor, at, true);
  const results = commands.map((name) => editor.run(name));
  editor.view.state.doc.check();
  return { html: editor.getHTML(), results, editor };
};

test("moves a paragraph up and down, and the cursor goes with it", () => {
  const { html, editor } = run("<p>a</p><p>b</p><p>c</p>", "c", "moveBlockUp", "moveBlockUp");
  expect(html).toBe("<p>c</p><p>a</p><p>b</p>");
  expect(editor.view.state.selection.$from.parent.textContent).toBe("c");
  editor.run("moveBlockDown");
  expect(editor.getHTML()).toBe("<p>a</p><p>c</p><p>b</p>");
  editor.run("undo");
  expect(editor.getHTML()).toBe("<p>c</p><p>a</p><p>b</p>");
});

test("does nothing at the edge", () => {
  expect(run("<p>a</p><p>b</p>", "a", "moveBlockUp").results).toEqual([false]);
  expect(run("<p>a</p><p>b</p>", "b", "moveBlockDown").results).toEqual([false]);
});

test("a list item moves in its list, then the list moves", () => {
  const { html } = run("<p>x</p><ul><li>a</li><li>b</li></ul>", "b", "moveBlockUp");
  expect(html).toBe("<p>x</p><ul><li><p>b</p></li><li><p>a</p></li></ul>");
  expect(run("<p>x</p><ul><li>a</li><li>b</li></ul>", "a", "moveBlockUp").html).toBe(
    "<ul><li><p>a</p></li><li><p>b</p></li></ul><p>x</p>");
});

test("in a table cell with one line, the table moves", () => {
  const table = "<table><tbody><tr><td><p>a</p></td><td><p>b</p></td></tr></tbody></table>";
  expect(run(`<p>x</p>${table}`, "b", "moveBlockUp").html).toBe(`${table}<p>x</p>`);
});

test("all selected blocks move together", () => {
  const { editor } = make({ content: "<p>x</p><p>a</p><p>b</p>" });
  const { state } = editor.view;
  select(editor, "a");
  const from = editor.view.state.selection.from;
  select(editor, "b");
  editor.view.dispatch(state.tr.setSelection(TextSelection.create(state.doc, from, editor.view.state.selection.to)));
  editor.run("moveBlockUp");
  expect(editor.getHTML()).toBe("<p>a</p><p>b</p><p>x</p>");
  selectAll(editor);
  expect(editor.can("moveBlockUp")).toBe(false);
});

test("Alt+Shift+Up moves, unless it is switched off", () => {
  const press = (options: object) => {
    const { editor } = make({ content: "<p>a</p><p>b</p>", ...options });
    select(editor, "b", true);
    editor.view.dom.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp", altKey: true, shiftKey: true, bubbles: true, cancelable: true }));
    return editor.getHTML();
  };
  expect(press({})).toBe("<p>b</p><p>a</p>");
  expect(press({ dragBlocks: false })).toBe("<p>a</p><p>b</p>");
});

test("shortcuts read right on a Mac", () => {
  const spy = vi.spyOn(navigator, "platform", "get").mockReturnValue("MacIntel");
  expect(["Mod-B", "Mod-Shift-8", "Alt-F10", "Tab", "Mod-Alt-0", "Alt-Shift-↑ ↓"].map(showShortcut)).toEqual(
    ["⌘B", "⇧⌘8", "⌥F10", "Tab", "⌥⌘0", "⌥⇧↑ ↓"]);
  spy.mockRestore();
});
