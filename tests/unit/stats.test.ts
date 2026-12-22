import { make, select, type } from "./helpers";

test("counts words and characters, also in Bangla and with emoji", () => {
  const { editor } = make({ content: "<p>Hello, world!</p><p>আমি বাংলায় লিখি 👍🏽</p>" });
  expect(editor.getStats()).toEqual({ words: 5, characters: 13 + 11 });
});

test("an empty editor has no words", () => {
  expect(make().editor.getStats()).toEqual({ words: 0, characters: 0 });
});

test("wordCount shows the count below the text, and it follows typing", () => {
  const { editor } = make({ content: "<p>one two</p>", wordCount: true });
  const bar = () => editor.root.querySelector(".kolom-status")?.textContent;
  expect(bar()).toBe("2 words, 7 characters");
  select(editor, "two", true);
  type(editor, " three");
  expect(bar()).toBe("3 words, 13 characters");
  expect(make({ content: "<p>a</p>" }).editor.root.querySelector(".kolom-status")).toBeNull();
});

test("maxLength stops text past the limit, but allows deleting", () => {
  const { editor } = make({ content: "<p>abc</p>", maxLength: 5, wordCount: true });
  expect(editor.root.querySelector(".kolom-status")?.textContent).toBe("1 word, 3 / 5 characters");
  type(editor, "de");
  type(editor, "f");
  expect(editor.getHTML()).toBe("<p>deabc</p>");
  editor.view.dispatch(editor.view.state.tr.delete(1, 3));
  expect(editor.getHTML()).toBe("<p>abc</p>");
});

test("maxLength still loads longer content, and allows shortening it", () => {
  const { editor } = make({ content: "<p>abcdefgh</p>", maxLength: 5 });
  expect(editor.getHTML()).toBe("<p>abcdefgh</p>");
  type(editor, "x");
  expect(editor.getHTML()).toBe("<p>abcdefgh</p>");
  editor.view.dispatch(editor.view.state.tr.delete(1, 2));
  expect(editor.getHTML()).toBe("<p>bcdefgh</p>");
});
