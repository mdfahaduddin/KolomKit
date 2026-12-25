import { make, select, typeKeys } from "./helpers";

const event = () => new Event("paste") as ClipboardEvent;
const names = (editor: ReturnType<typeof make>["editor"]) =>
  [...editor.root.querySelectorAll(".kolom-toolbar button")].map((b) => b.getAttribute("aria-label")!.split(":")[0]);
const press = (editor: ReturnType<typeof make>["editor"], key: string, init: KeyboardEventInit = {}) => {
  const event = new KeyboardEvent("keydown", { key, ctrlKey: true, bubbles: true, cancelable: true, ...init });
  editor.view.dom.dispatchEvent(event);
  return event.defaultPrevented;
};

test("a disabled feature has no button and no command", () => {
  const { editor } = make({ content: "<p>one</p>", disable: ["table", "bold", "video"] });
  for (const name of ["Table", "Bold", "Video"]) expect(names(editor)).not.toContain(name);
  expect(names(editor)).toContain("Italic");
  select(editor, "one");
  expect(editor.can("toggleBold")).toBe(false);
  expect(editor.run("toggleBold")).toBe(false);
  expect(editor.run("insertTable", { rows: 1, cols: 1 })).toBe(false);
  expect(editor.run("toggleItalic")).toBe(true);
  expect(editor.getHTML()).toBe("<p><em>one</em></p>");
});

test("its shortcut does nothing, and does not reach the browser, which would format the text itself", () => {
  const { editor } = make({ content: "<p>one</p>", disable: ["bold", "blockType", "bulletList"] });
  select(editor, "one");
  expect(press(editor, "b")).toBe(true);
  expect(press(editor, "1", { altKey: true })).toBe(true);
  expect(press(editor, "8", { shiftKey: true })).toBe(true);
  expect(editor.getHTML()).toBe("<p>one</p>");
  press(editor, "i");
  expect(editor.getHTML()).toBe("<p><em>one</em></p>");
});

test("typing its signs leaves plain text, and other signs still work", () => {
  const { editor } = make({ disable: ["bold", "blockType", "link", "bulletList"] });
  typeKeys(editor, "# **a** *b* www.x.com ");
  expect(editor.getHTML()).toBe("<p># **a** <em>b</em> www.x.com&nbsp;</p>");
});

test("pasted content keeps its text but not the disabled features", () => {
  const { editor } = make({
    disable: ["table", "image", "blockType", "bulletList", "orderedList", "checklist", "link", "bold", "align", "textColor"],
  });
  editor.view.pasteHTML(
    '<h2>Title</h2><table><tr><td>a</td><td>b</td></tr></table><ul><li>one</li><li>two</li></ul><img src="/x.png">' +
    '<p style="text-align: center"><b>c</b> <a href="https://x.com">d</a> <span style="color: red">e</span> <i>f</i></p>', event());
  expect(editor.getHTML()).toBe("<p>Title</p><p>a</p><p>b</p><p>one</p><p>two</p><p>c d e <em>f</em></p>");
});

test("with one kind of list off, the other still pastes", () => {
  const { editor } = make({ disable: ["bulletList"] });
  editor.view.pasteHTML("<ul><li>a</li></ul><ol><li>b</li></ol>", event());
  expect(editor.getHTML()).toBe("<p>a</p><ol><li><p>b</p></li></ol>");
});

test("a pasted web address stays text when links are off", () => {
  const { editor } = make({ content: "<p>one</p>", disable: ["link"] });
  select(editor, "one");
  editor.view.pasteText("https://x.com", event());
  expect(editor.getHTML()).toBe("<p>https://x.com</p>");
});

test("saved content with a disabled feature is kept, and can still be edited", () => {
  const html = "<h2>T</h2><table><tbody><tr><td><p><strong>a</strong></p></td></tr></tbody></table>";
  const { editor } = make({ content: html, disable: ["table", "bold", "blockType"] });
  expect(editor.getHTML()).toBe(html);
  select(editor, "a", true);
  expect(editor.run("addRowAfter")).toBe(true);
  expect(editor.run("undo")).toBe(true);
  expect(editor.getHTML()).toBe(html);
});

test("names in `toolbar` that are disabled are skipped, and unknown names are reported", () => {
  expect(names(make({ toolbar: ["bold", "italic"], disable: ["bold"] }).editor)).toEqual(["Italic"]);
  expect(() => make({ disable: ["tabel"] })).toThrow('Unknown feature "tabel" in `disable`');
  const custom = make({ extensions: [{ name: "x", toolbar: [{ name: "stamp" }] }], disable: ["stamp"] });
  expect(custom.editor.getHTML()).toBe("");
});

test("without images, files are not uploaded", () => {
  const { editor } = make({ disable: ["image"], onImageUpload: async () => ({ url: "/a.png" }) });
  expect(editor.canUpload).toBe(false);
});

test("a copy from another editor cannot bring a disabled list back through its surrounding nodes", () => {
  const { editor } = make({ disable: ["bulletList"] });
  editor.view.pasteHTML('<p data-pm-slice="1 1 [&quot;bullet_list&quot;,null,&quot;list_item&quot;,null]">a</p><p>b</p>', event());
  editor.view.state.doc.check();
  expect(editor.getHTML()).toBe("<p>a</p><p>b</p>");
});

test("the list of shortcuts leaves out what is switched off", () => {
  const list = (options: object) => {
    const { editor } = make(options);
    editor.openToolbarItem("shortcuts");
    const text = [...editor.root.querySelectorAll(".kolom-shortcuts dd")].map((e) => e.textContent);
    editor.openToolbarItem("shortcuts");
    return text;
  };
  const all = list({});
  const some = list({ disable: ["blockType", "undo", "checklist", "bold"], slashMenu: false });
  expect(all.filter((label) => !some.includes(label)).sort()).toEqual(
    ["Bold", "Tick a checklist item", "Checklist", "Heading", "Insert", "Undo"].sort());
});
