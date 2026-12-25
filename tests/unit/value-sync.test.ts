import { ValueSync } from "../../src/core/value-sync";

test("late echo of an older value is ignored", () => {
  const s = new ValueSync();
  s.sent("a");
  s.sent("ab");
  s.sent("abc");
  expect(s.shouldReplace("a")).toBe(false);
  expect(s.shouldReplace("abc")).toBe(false);
});
test("going back to an old value after the latest echo is a real change", () => {
  const s = new ValueSync();
  s.sent("a");
  s.sent("ab");
  s.shouldReplace("ab");
  expect(s.shouldReplace("a")).toBe(true);
});
test("unknown value replaces", () => expect(new ValueSync().shouldReplace("x")).toBe(true));
test("late echoes are ignored when a value repeats, as after Backspace", () => {
  const s = new ValueSync();
  for (const html of ["a", "ab", "a", "ac"]) s.sent(html);
  expect(["a", "ab", "a", "ac"].map((html) => s.shouldReplace(html))).toEqual([false, false, false, false]);
});
test("an app that never echoes does not use more and more memory", () => {
  const s = new ValueSync();
  for (let i = 0; i < 5000; i++) s.sent(`value ${i}`);
  expect((s as unknown as { pending: string[] }).pending.length).toBeLessThanOrEqual(100);
});
