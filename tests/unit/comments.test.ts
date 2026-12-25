import { comments, type CommentChange, type CommentThread } from "../../src/comments";
import { ctrlA, make, select, type } from "./helpers";

const user = { id: "1", name: "Rahim" };
const thread = (id: string, author = user): CommentThread => ({ id, isResolved: false, messages: [{ id: "m", author, text: "Why?", time: "2026-12-25T10:00:00.000Z" }] });
const commented = '<p>one <span class="kolom-comment" data-comment="a">two</span> three</p>';

test("adding a comment marks the text and tells the app", () => {
  const changes: CommentChange[] = [];
  const extension = comments({ user, onChange: (_threads, change) => changes.push(change) });
  const { editor, calls } = make({ content: "<p>one two three</p>", extensions: [extension] });
  expect(editor.run("addComment", { text: "x" })).toBe(false); // nothing selected
  select(editor, "two");
  expect(editor.run("addComment", { text: "  " })).toBe(false);
  expect(editor.run("addComment")).toBe(false);
  expect(editor.run("addComment", { text: " <b>Why?</b> " })).toBe(true);
  const [{ id, messages, isResolved }] = extension.threads;
  expect(editor.getHTML()).toBe(`<p>one <span class="kolom-comment" data-comment="${id}">two</span> three</p>`);
  expect(calls).toHaveLength(1);
  expect({ isResolved, text: messages[0].text, author: messages[0].author }).toEqual({ isResolved: false, text: "<b>Why?</b>", author: user });
  expect(changes.map((c) => c.type)).toEqual(["add"]);
});

test("comments can overlap, survive formatting being cleared, and do not grow when typing after them", () => {
  const extension = comments({ user });
  const { editor } = make({ content: "<p>one two three</p>", extensions: [extension] });
  select(editor, "one two three");
  editor.run("addComment", { text: "a" });
  select(editor, "two");
  editor.run("addComment", { text: "b" });
  const saved = editor.getHTML();
  expect(saved.match(/data-comment/g)!.length).toBe(2);
  ctrlA(editor);
  editor.run("clearFormatting");
  expect(editor.getHTML()).toBe(saved);
  expect(make({ content: saved, extensions: [comments({ user })] }).editor.getHTML()).toBe(saved);
  select(editor, "three", true);
  type(editor, "!");
  expect(editor.getHTML()).toMatch(/<\/span>!<\/p>$/);
});

test("only an allowed person deletes a comment", () => {
  const other = { id: "2", name: "Sumi" };
  const mine = comments({ user, threads: [thread("a")] });
  const theirs = comments({ user, threads: [thread("a", other)] });
  const a = make({ content: commented, extensions: [mine] }).editor;
  const b = make({ content: commented, extensions: [theirs] }).editor;
  expect(b.run("deleteComment", "a")).toBe(false);
  expect(b.getHTML()).toBe(commented);
  expect(a.run("deleteComment", "a")).toBe(true);
  expect(a.getHTML()).toBe("<p>one two three</p>");
  expect(mine.threads).toEqual([]);
});

test("open comments are shown, resolved and unknown ones are not, and new threads can be set", () => {
  const extension = comments({ user });
  const { editor, element, calls } = make({ content: commented, extensions: [extension] });
  const shown = () => element.querySelectorAll(".kolom-comment-open").length;
  expect(shown()).toBe(0);
  extension.setThreads([thread("a")]);
  expect(shown()).toBe(1);
  extension.setThreads([{ ...thread("a"), isResolved: true }]);
  expect(shown()).toBe(0);
  expect(calls).toEqual([]);
  expect(editor.getHTML()).toBe(commented);
});

test("hostile ids are left out, and disable stops new comments but keeps saved ones", () => {
  const extensions = () => [comments({ user })];
  expect(make({ content: '<p><span class="kolom-comment" data-comment=\'"]x\'>a</span></p>', extensions: extensions() }).editor.getHTML()).toBe("<p>a</p>");
  const { editor } = make({ content: commented, extensions: extensions(), disable: ["comment"] });
  select(editor, "one");
  expect(editor.run("addComment", { text: "x" })).toBe(false);
  expect(editor.getHTML()).toBe(commented);
});
