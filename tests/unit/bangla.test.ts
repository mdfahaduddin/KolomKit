import { defaultLabels } from "../../src";
import { banglaLabels } from "../../src/bn";
import { make } from "./helpers";

const holes = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();

test("every text has a Bangla version with the same places for numbers", () => {
  expect(Object.keys(banglaLabels)).toEqual(Object.keys(defaultLabels));
  for (const [key, text] of Object.entries(banglaLabels)) {
    expect(text, key).toMatch(/[ঀ-৿]/);
    expect(holes(text), key).toEqual(holes(defaultLabels[key]));
  }
});

test("buttons with the same Bangla text would be hard to tell apart", () => {
  const { editor } = make({ labels: banglaLabels });
  const names = [...editor.root.querySelectorAll(".kolom-toolbar button")].map((b) => b.getAttribute("aria-label"));
  expect(new Set(names).size).toBe(names.length);
  expect(names[2]).toMatch(/[ঀ-৿]/);
});
