import { TextSelection } from "prosemirror-state";
import { make } from "./helpers";

// jsdom has no layout, and going back to the text scrolls to the cursor.
beforeAll(() => Object.assign(Range.prototype, { getClientRects: () => [], getBoundingClientRect: () => new DOMRect() }));

const toggle = (editor: ReturnType<typeof make>["editor"]) =>
  editor.root.querySelector<HTMLButtonElement>('button[aria-label="HTML source"]')!.click();
const area = (editor: ReturnType<typeof make>["editor"]) => editor.root.querySelector<HTMLTextAreaElement>("textarea.kolom-source");

test("shows the HTML, one block per line, in place of the text", () => {
  const { editor } = make({ content: "<h2>Title</h2><p>a <strong>b</strong></p>" });
  toggle(editor);
  expect(area(editor)!.value).toBe("<h2>Title</h2>\n<p>a <strong>b</strong></p>");
  expect(editor.view.dom.hidden).toBe(true);
  const bold = editor.root.querySelector<HTMLButtonElement>('button[aria-label="Bold"]')!;
  expect(bold.disabled).toBe(true);
  toggle(editor);
  expect(area(editor)).toBeNull();
  expect(editor.view.dom.hidden).toBe(false);
  expect(bold.disabled).toBe(false);
});

test("edited HTML goes back to the text as one undo step", () => {
  const { editor, calls } = make({ content: "<p>a</p>" });
  toggle(editor);
  area(editor)!.value = "<p>a</p>\n<ul><li><p>new</p></li></ul>";
  toggle(editor);
  expect(editor.getHTML()).toBe("<p>a</p><ul><li><p>new</p></li></ul>");
  expect(calls).toHaveLength(1);
  editor.run("undo");
  expect(editor.getHTML()).toBe("<p>a</p>");
});

test("HTML typed in the source view is cleaned like any other HTML", () => {
  const { editor } = make({ content: "<p>a</p>" });
  toggle(editor);
  area(editor)!.value =
    '<p onclick="alert(1)">x<script>alert(1)</script></p><img src="x" onerror="alert(1)"><a href="javascript:alert(1)">y</a><iframe src="https://evil.example"></iframe>';
  toggle(editor);
  const html = editor.getHTML();
  expect(html).not.toMatch(/script|onclick|onerror|javascript:|iframe/i);
});

test("getHTML gives the HTML being edited, and unchanged HTML adds no undo step", () => {
  const { editor, calls } = make({ content: "<p>a</p>" });
  toggle(editor);
  toggle(editor);
  expect(calls).toHaveLength(0);
  toggle(editor);
  area(editor)!.value = "<p>b</p>";
  area(editor)!.dispatchEvent(new Event("input"));
  expect(editor.getHTML()).toBe("<p>b</p>");
});

test("read-only shows the source without changing it", () => {
  const { editor } = make({ content: "<p>a</p>", readOnly: true });
  toggle(editor);
  expect(area(editor)!.readOnly).toBe(true);
});

test("insertText puts text at the cursor, with the formatting there", () => {
  const { editor } = make({ content: "<p><strong>ab</strong></p>" });
  editor.view.dispatch(editor.view.state.tr.setSelection(TextSelection.create(editor.view.state.doc, 2)));
  expect(editor.run("insertText", { text: "৳" })).toBe(true);
  expect(editor.getHTML()).toBe("<p><strong>a৳b</strong></p>");
  expect(editor.can("insertText", { text: 1 })).toBe(false);
});
