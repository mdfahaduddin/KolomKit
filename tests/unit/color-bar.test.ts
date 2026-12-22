import { make, select } from "./helpers";

const bar = (element: HTMLElement, label: string) =>
  element.querySelector<HTMLElement>(`button[aria-label="${label}"] .kolom-color`)!;

test.each([
  ["Text color", "setTextColor"],
  ["Highlight", "setHighlight"],
])("%s shows the colour at the cursor", (label, command) => {
  const { editor, element } = make({ content: "<p>one two</p>" });
  expect(bar(element, label).hidden).toBe(true);
  select(editor, "two");
  editor.run(command, "#ffffff");
  expect(bar(element, label).hidden).toBe(false);
  expect(bar(element, label).style.backgroundColor).toBe("rgb(255, 255, 255)");
  select(editor, "one");
  expect(bar(element, label).hidden).toBe(true);
  select(editor, "two");
  editor.run(command, null);
  expect(bar(element, label).hidden).toBe(true);
});

test("a colour picked before typing shows at once", () => {
  const { editor, element } = make({ content: "<p>one</p>" });
  select(editor, "one", true);
  editor.run("setTextColor", "#ff0000");
  expect(bar(element, "Text color").style.backgroundColor).toBe("rgb(255, 0, 0)");
});
