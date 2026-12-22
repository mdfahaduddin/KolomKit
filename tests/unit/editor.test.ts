import { make, type } from "./helpers";

test("mounting does not call onChange", () => expect(make({ content: "<p>a</p>" }).calls).toEqual([]));
test("typing calls onChange with HTML", () => {
  const { editor, calls } = make();
  type(editor, "hi");
  expect(calls).toEqual(["<p>hi</p>"]);
});
test("setHTML replaces content, no onChange, clears undo", () => {
  const { editor, calls } = make();
  type(editor, "old");
  calls.length = 0;
  editor.setHTML("<p>new</p>");
  expect(editor.getHTML()).toBe("<p>new</p>");
  expect(calls).toEqual([]);
  expect(editor.can("undo")).toBe(false);
});
test("undo and redo", () => {
  const { editor } = make();
  type(editor, "hi");
  expect(editor.run("undo")).toBe(true);
  expect(editor.getHTML()).toBe("");
  editor.run("redo");
  expect(editor.getHTML()).toBe("<p>hi</p>");
});
test("can() changes nothing", () => {
  const { editor } = make();
  type(editor, "hi");
  expect(editor.can("undo")).toBe(true);
  expect(editor.getHTML()).toBe("<p>hi</p>");
});
test("isEmpty is true only for an empty document", () => {
  expect(make().editor.isEmpty()).toBe(true);
  expect(make({ content: "<p>a</p>" }).editor.isEmpty()).toBe(false);
});
test("getText joins blocks", () => expect(make({ content: "<p>a</p><p>b</p>" }).editor.getText()).toBe("a\nb"));
test("read only: run returns false and content is unchanged", () => {
  const { editor } = make();
  type(editor, "hi");
  editor.setReadOnly(true);
  expect(editor.can("undo")).toBe(false);
  expect(editor.run("undo")).toBe(false);
  expect(editor.getHTML()).toBe("<p>hi</p>");
  expect(editor.view.dom.getAttribute("contenteditable")).toBe("false");
  editor.setReadOnly(false);
  expect(editor.run("undo")).toBe(true);
});
test("unknown command throws", () => expect(() => make().editor.run("nope")).toThrow('Unknown command "nope"'));
test("destroy twice is safe and removes div.kolom", () => {
  const { editor, element } = make();
  expect(element.querySelector(".kolom .kolom-content")).not.toBeNull();
  editor.destroy();
  editor.destroy();
  expect(element.innerHTML).toBe("");
});
test("placeholder shows only when empty", () => {
  const { editor } = make({ placeholder: "Write" });
  const find = () => editor.root.querySelector(".kolom-placeholder")?.getAttribute("data-placeholder");
  expect(find()).toBe("Write");
  editor.setPlaceholder("Other");
  expect(find()).toBe("Other");
  type(editor, "a");
  expect(find()).toBeUndefined();
});
test("onTransaction reports changes until unsubscribed", () => {
  const { editor } = make();
  let count = 0;
  const off = editor.onTransaction(() => count++);
  type(editor, "a");
  editor.setHTML("<p>b</p>");
  expect(count).toBe(2);
  off();
  type(editor, "c");
  expect(count).toBe(2);
});
test("sizes: a number means px", () => {
  const { editor } = make({ minHeight: 200, maxHeight: "50vh" });
  expect(editor.view.dom.style.minHeight).toBe("200px");
  expect(editor.view.dom.style.maxHeight).toBe("50vh");
});
