import { make, type } from "./helpers";

type E = ReturnType<typeof make>["editor"];
const key = "kolomkit:draft:post";
const bar = (editor: E) => editor.root.querySelector<HTMLElement>(".kolom-draft");
const click = (editor: E, name: string) =>
  [...bar(editor)!.querySelectorAll("button")].find((b) => b.textContent === name)!.click();
const stored = () => JSON.parse(localStorage.getItem(key) ?? "null")?.html ?? null;
const store = (html: string, time = Date.now()) => localStorage.setItem(key, JSON.stringify({ html, time }));

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
});
afterEach(() => vi.useRealTimers());

test("typed text is saved after a moment, and offered the next time", () => {
  const { editor } = make({ autosave: "post" });
  type(editor, "hello");
  expect(stored()).toBe(null);
  vi.advanceTimersByTime(1500);
  expect(stored()).toBe("<p>hello</p>");
  const { editor: next, calls } = make({ autosave: "post" });
  expect(next.getHTML()).toBe("");
  expect(bar(next)!.textContent).toContain("Unsaved text");
  click(next, "Restore");
  expect(next.getHTML()).toBe("<p>hello</p>");
  expect(calls).toEqual(["<p>hello</p>"]);
  expect(bar(next)).toBe(null);
  next.run("undo");
  expect(next.getHTML()).toBe("");
});

test("nothing is stored without the option", () => {
  const { editor } = make();
  type(editor, "hello");
  vi.advanceTimersByTime(5000);
  editor.destroy();
  expect(localStorage.length).toBe(0);
});

test("closing the page or the editor saves at once", () => {
  const { editor } = make({ autosave: "post" });
  type(editor, "a");
  window.dispatchEvent(new Event("pagehide"));
  expect(stored()).toBe("<p>a</p>");
  type(editor, "b");
  editor.destroy();
  expect(stored()).toBe("<p>ab</p>");
});

test("discarding removes it", () => {
  store("<p>old</p>");
  const { editor } = make({ autosave: "post" });
  click(editor, "Discard");
  expect([bar(editor), stored(), editor.getHTML()]).toEqual([null, null, ""]);
});

test("a draft equal to the content is not offered, also when the content arrives later", () => {
  store("<p>same</p>");
  expect(bar(make({ autosave: "post", content: "<p>same</p>" }).editor)).toBe(null);
  expect(stored()).toBe(null);
  store("<p>same</p>");
  const { editor } = make({ autosave: "post" });
  expect(bar(editor)).not.toBe(null);
  editor.setHTML("<p>same</p>");
  expect([bar(editor), stored()]).toEqual([null, null]);
});

test("clearDraft forgets it, also what is still waiting to be saved", () => {
  const { editor } = make({ autosave: "post" });
  type(editor, "sent");
  editor.clearDraft();
  vi.advanceTimersByTime(5000);
  editor.destroy();
  expect(stored()).toBe(null);
});

test("content put in by the app is not saved, and going back to the start removes the draft", () => {
  const { editor } = make({ autosave: "post", content: "<p>a</p>" });
  editor.setHTML("<p>from the app</p>");
  vi.advanceTimersByTime(5000);
  expect(stored()).toBe(null);
  const second = make({ autosave: "post", content: "<p>a</p>" }).editor;
  type(second, "x");
  vi.advanceTimersByTime(5000);
  expect(stored()).toBe("<p>xa</p>");
  second.run("undo");
  vi.advanceTimersByTime(5000);
  expect(stored()).toBe(null);
});

test("a stored draft is cleaned like any other HTML, and broken or old ones are ignored", () => {
  store('<p onclick="x()">a<script>alert(1)</script><a href="javascript:alert(1)">b</a></p>');
  const { editor } = make({ autosave: "post" });
  click(editor, "Restore");
  expect(editor.getHTML()).toBe("<p>ab</p>");
  for (const bad of ["{", "null", '{"html":1,"time":1}', JSON.stringify({ html: "<p>x</p>", time: Date.now() - 40 * 864e5 })]) {
    localStorage.setItem(key, bad);
    expect(bar(make({ autosave: "post" }).editor), bad).toBe(null);
  }
});

test("a full or blocked storage is reported once and stops nothing", () => {
  const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error("full");
  });
  const errors: string[] = [];
  const { editor } = make({ autosave: "post", onError: (e) => errors.push(e.message) });
  type(editor, "a");
  vi.advanceTimersByTime(5000);
  type(editor, "b");
  vi.advanceTimersByTime(5000);
  expect(editor.getHTML()).toBe("<p>ab</p>");
  expect(errors).toEqual(["full"]);
  spy.mockRestore();
});

test("a read-only editor offers nothing until it can be edited", () => {
  store("<p>old</p>");
  const { editor } = make({ autosave: "post", readOnly: true });
  expect(bar(editor)!.hidden).toBe(true);
  editor.setReadOnly(false);
  expect(bar(editor)!.hidden).toBe(false);
});
