import { searchState } from "../../src/extensions/search";
import { make, select } from "./helpers";

const found = (editor: ReturnType<typeof make>["editor"]) => {
  const { matches, current } = searchState(editor.view.state);
  const { doc } = editor.view.state;
  return { texts: matches.map((m) => doc.textBetween(m.from, m.to)), current, count: matches.length };
};
const marked = (editor: ReturnType<typeof make>["editor"]) =>
  [...editor.view.dom.querySelectorAll(".kolom-match")].map((e) => e.textContent);

test("finds every match, ignoring case, and marks them without changing the HTML", () => {
  const html = "<p>Cat cat CAT</p><p>concat</p>";
  const { editor, calls } = make({ content: html });
  expect(editor.run("find", { query: "cat" })).toBe(true);
  expect(found(editor)).toEqual({ texts: ["Cat", "cat", "CAT", "cat"], current: 0, count: 4 });
  expect(marked(editor)).toEqual(["Cat", "cat", "CAT", "cat"]);
  expect(editor.view.dom.querySelectorAll(".kolom-match-current")).toHaveLength(1);
  expect(editor.getHTML()).toBe(html);
  expect(calls).toEqual([]);
});

test("match case and whole word, also in Bangla", () => {
  const { editor } = make({ content: "<p>Cat cat concat</p><p>কর করে কর।</p>" });
  editor.run("find", { query: "cat", matchCase: true });
  expect(found(editor).texts).toEqual(["cat", "cat"]);
  editor.run("find", { query: "cat", wholeWord: true });
  expect(found(editor).texts).toEqual(["Cat", "cat"]);
  editor.run("find", { query: "কর", wholeWord: true });
  expect(found(editor).count).toBe(2);
});

test("finds text across formatting, but not across paragraphs, and reads symbols literally", () => {
  const { editor } = make({ content: "<p>he<strong>llo</strong> (a+b)*</p><p>he</p><p>llo</p>" });
  editor.run("find", { query: "hello" });
  expect(found(editor).texts).toEqual(["hello"]);
  editor.run("find", { query: "(a+b)*" });
  expect(found(editor).texts).toEqual(["(a+b)*"]);
  editor.run("find", { query: "" });
  expect(found(editor).count).toBe(0);
});

test("next and previous select the match and wrap around", () => {
  const { editor } = make({ content: "<p>a1 a2 a3</p>" });
  editor.run("find", { query: "a" });
  const selected = () => { const { from, to } = editor.view.state.selection; return editor.view.state.doc.textBetween(from, to + 1); };
  editor.run("findNext");
  expect([found(editor).current, selected()]).toEqual([1, "a2"]);
  editor.run("findNext");
  editor.run("findNext");
  expect([found(editor).current, selected()]).toEqual([0, "a1"]);
  editor.run("findPrevious");
  expect([found(editor).current, selected()]).toEqual([2, "a3"]);
});

test("the search starts at the match after the cursor", () => {
  const { editor } = make({ content: "<p>a1 a2 a3</p>" });
  select(editor, "2", true);
  editor.run("find", { query: "a" });
  expect(found(editor).current).toBe(2);
});

test("replace changes the current match, keeps its formatting, and moves on", () => {
  const { editor } = make({ content: "<p><strong>cat</strong> and cat</p>" });
  editor.run("find", { query: "cat" });
  expect(editor.run("replace", { text: "dog" })).toBe(true);
  expect(editor.getHTML()).toBe("<p><strong>dog</strong> and cat</p>");
  expect(found(editor)).toEqual({ texts: ["cat"], current: 0, count: 1 });
});

test("replace all is one undo step", () => {
  const { editor, calls } = make({ content: "<p>cat cat</p><p>Cat</p>" });
  editor.run("find", { query: "cat" });
  expect(editor.run("replaceAll", { text: "a cat" })).toBe(true);
  expect(editor.getHTML()).toBe("<p>a cat a cat</p><p>a cat</p>");
  expect(calls).toHaveLength(1);
  editor.run("undo");
  expect(editor.getHTML()).toBe("<p>cat cat</p><p>Cat</p>");
});

test("replacing needs a match, text, and an editable editor", () => {
  const { editor } = make({ content: "<p>cat</p>" });
  expect(editor.can("replace", { text: "x" })).toBe(false);
  editor.run("find", { query: "cat" });
  expect(editor.can("replace", { text: 5 })).toBe(false);
  expect(editor.can("replaceAll", { text: "" })).toBe(true);
  editor.setReadOnly(true);
  expect(editor.can("replace", { text: "x" })).toBe(false);
});

test("matches follow edits, and clearSearch removes them", () => {
  const { editor } = make({ content: "<p>cat</p>" });
  editor.run("find", { query: "cat" });
  editor.setHTML("<p>cat cat</p>");
  expect(found(editor).count).toBe(2);
  editor.run("clearSearch");
  expect(found(editor).count).toBe(0);
  expect(marked(editor)).toEqual([]);
});

test("a huge number of matches stops at a limit", () => {
  const { editor } = make({ content: `<p>${"a".repeat(30000)}</p>` });
  editor.run("find", { query: "a" });
  expect(found(editor).count).toBe(10000);
});
