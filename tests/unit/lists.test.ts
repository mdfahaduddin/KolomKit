import { make, select, selectAll, type, typeKeys } from "./helpers";

const roundTrip = (content: string) => make({ content }).editor.getHTML();
const press = (editor: ReturnType<typeof make>["editor"], key: string, init: KeyboardEventInit = {}) =>
  editor.view.someProp("handleKeyDown", (f) => f(editor.view, new KeyboardEvent("keydown", { key, ...init }))) ?? false;

test.each([
  "<ul><li><p>a</p><ol><li><p>b</p></li></ol></li><li><p>c</p></li></ul>",
  '<ol start="3"><li><p>a</p></li></ol>',
  '<ul class="kolom-checklist"><li data-checked="true"><p>a</p></li><li data-checked="false"><p>b</p></li></ul>',
])("round trip %s", (html) => expect(roundTrip(html)).toBe(html));
test("<li>plain</li> is read as a paragraph in an item", () =>
  expect(roundTrip("<ul><li>a</li></ul>")).toBe("<ul><li><p>a</p></li></ul>"));

test("toggling on, then the same type removes the list", () => {
  const { editor } = make({ content: "<p>a</p><p>b</p>" });
  selectAll(editor);
  editor.run("toggleBulletList");
  expect(editor.getHTML()).toBe("<ul><li><p>a</p></li><li><p>b</p></li></ul>");
  editor.run("toggleBulletList");
  expect(editor.getHTML()).toBe("<p>a</p><p>b</p>");
});
test("a heading can become a list item", () => {
  const { editor } = make({ content: "<h2>a</h2>" });
  expect(editor.run("toggleBulletList")).toBe(true);
  expect(editor.getHTML()).toBe("<ul><li><h2>a</h2></li></ul>");
});
test("bullet to ordered converts in place and keeps nesting and cursor", () => {
  const { editor } = make({ content: "<ul><li><p>a</p><ul><li><p>b</p></li></ul></li><li><p>c</p></li></ul>" });
  select(editor, "c", true);
  editor.run("toggleOrderedList");
  type(editor, "!");
  expect(editor.getHTML()).toBe("<ol><li><p>a</p><ul><li><p>b</p></li></ul></li><li><p>c!</p></li></ol>");
});
test("bullet to checklist and back keeps the text", () => {
  const { editor } = make({ content: "<ul><li><p>a</p></li></ul>" });
  editor.run("toggleChecklist");
  expect(editor.getHTML()).toBe('<ul class="kolom-checklist"><li data-checked="false"><p>a</p></li></ul>');
  editor.run("toggleBulletList");
  expect(editor.getHTML()).toBe("<ul><li><p>a</p></li></ul>");
});
test("indent and outdent nest and lift in a list, without a margin", () => {
  const { editor } = make({ content: "<ul><li><p>a</p></li><li><p>b</p></li></ul>" });
  expect(editor.run("indent")).toBe(false);
  select(editor, "b", true);
  expect(editor.run("indent")).toBe(true);
  expect(editor.getHTML()).toBe("<ul><li><p>a</p><ul><li><p>b</p></li></ul></li></ul>");
  editor.run("outdent");
  expect(editor.getHTML()).toBe("<ul><li><p>a</p></li><li><p>b</p></li></ul>");
});
test("Enter splits; on an empty item it leaves the list", () => {
  const { editor } = make({ content: "<ul><li><p>a</p></li></ul>" });
  select(editor, "a", true);
  press(editor, "Enter");
  expect(editor.getHTML()).toBe("<ul><li><p>a</p></li><li><p></p></li></ul>");
  press(editor, "Enter");
  expect(editor.getHTML()).toBe("<ul><li><p>a</p></li></ul><p></p>");
});
test("a new checklist item starts unchecked", () => {
  const { editor } = make({ content: '<ul class="kolom-checklist"><li data-checked="true"><p>a</p></li></ul>' });
  select(editor, "a", true);
  press(editor, "Enter");
  expect(editor.getHTML()).toContain('<li data-checked="false"><p></p></li>');
});
test.each([
  ["- ", "<ul><li><p></p></li></ul>"],
  ["* ", "<ul><li><p></p></li></ul>"],
  ["1. ", "<ol><li><p></p></li></ol>"],
  ["3. ", '<ol start="3"><li><p></p></li></ol>'],
  ["[] ", '<ul class="kolom-checklist"><li data-checked="false"><p></p></li></ul>'],
  ["[x] ", '<ul class="kolom-checklist"><li data-checked="true"><p></p></li></ul>'],
])("typing %j", (text, html) => {
  const { editor } = make();
  typeKeys(editor, text);
  expect(editor.getHTML()).toBe(html);
});
