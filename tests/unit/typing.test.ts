import { make, typeKeys } from "./helpers";

const typed = (text: string, content = "<p></p>") => {
  const { editor } = make({ content });
  typeKeys(editor, text);
  // A space at the end of a paragraph is saved as &nbsp;, so that it stays.
  return editor.getHTML().replaceAll("&nbsp;", " ");
};

test.each([
  ["**bold** ", "<p><strong>bold</strong> </p>"],
  ["__bold__ ", "<p><strong>bold</strong> </p>"],
  ["a *italic* ", "<p>a <em>italic</em> </p>"],
  ["a _italic_ ", "<p>a <em>italic</em> </p>"],
  ["`x + y` ", "<p><code>x + y</code> </p>"],
  ["~~gone~~ ", "<p><s>gone</s> </p>"],
])("Markdown marks: %j", (text, html) => expect(typed(text)).toBe(html));

test.each([
  ["wait...", "<p>wait…</p>"],
  ["a -- b", "<p>a — b</p>"],
  ["(c) 2026 (r) (tm)", "<p>© 2026 ® ™</p>"],
  ["a -> b <- c", "<p>a → b ← c</p>"],
])("typographic replacements: %j", (text, html) => expect(typed(text)).toBe(html));

test("not inside code, and not for 2*3*4 or snake_case_names", () => {
  expect(typed("a...", "<pre><code></code></pre>")).toBe("<pre><code>a...</code></pre>");
  expect(typed("2*3*4 snake_case_name ")).toBe("<p>2*3*4 snake_case_name </p>");
});

test("a typed web address becomes a link after a space", () => {
  expect(typed("see https://example.com/a?b=1. ")).toBe(
    '<p>see <a href="https://example.com/a?b=1">https://example.com/a?b=1</a>. </p>');
  expect(typed("www.example.com ")).toBe('<p><a href="https://www.example.com">www.example.com</a> </p>');
  expect(typed("javascript:alert(1) ")).toBe("<p>javascript:alert(1) </p>");
});

test("Backspace right after a replacement undoes it", () => {
  const { editor } = make({ content: "<p></p>" });
  typeKeys(editor, "(c)");
  editor.view.someProp("handleKeyDown", (f) => f(editor.view, new KeyboardEvent("keydown", { key: "Backspace" })));
  expect(editor.getHTML()).toBe("<p>(c)</p>");
});

test("autoFormat: false leaves typed text as it is", () => {
  const { editor } = make({ content: "<p></p>", autoFormat: false });
  typeKeys(editor, "**a** (c)...");
  expect(editor.getHTML()).toBe("<p>**a** (c)...</p>");
});
