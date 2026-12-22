import { make, select, selectAll, typeKeys } from "./helpers";

const roundTrip = (content: string) => make({ content }).editor.getHTML();

test("round trip: h1 to h6, blockquote, pre > code, hr", () => {
  const html =
    [1, 2, 3, 4, 5, 6].map((n) => `<h${n}>t</h${n}>`).join("") +
    "<blockquote><p>q</p></blockquote><pre><code>a\n  b</code></pre><hr><p>e</p>";
  expect(roundTrip(html)).toBe(html);
});
test("round trip: align, line height and indent together", () => {
  const html = '<h2 style="text-align: center; line-height: 1.5; margin-left: 48px;">t</h2>';
  expect(roundTrip(html)).toBe(html);
});
test("invalid attribute values are dropped", () =>
  expect(roundTrip('<p style="text-align: foo; line-height: 99; margin-left: -5px">t</p>')).toBe("<p>t</p>"));
test("old align attribute is read", () =>
  expect(roundTrip('<p align="right">t</p>')).toBe('<p style="text-align: right;">t</p>'));
test("dir='rtl' survives a round trip, other values do not", () => {
  expect(roundTrip('<p dir="rtl">t</p>')).toBe('<p dir="rtl">t</p>');
  expect(roundTrip('<p dir="x">t</p>')).toBe("<p>t</p>");
});
test("indent stops at 8, outdent at 0", () => {
  const { editor } = make({ content: "<p>t</p>" });
  expect(editor.run("outdent")).toBe(false);
  for (let i = 0; i < 8; i++) expect(editor.run("indent")).toBe(true);
  expect(editor.run("indent")).toBe(false);
  expect(editor.getHTML()).toBe('<p style="margin-left: 192px;">t</p>');
  editor.run("outdent");
  expect(editor.getHTML()).toBe('<p style="margin-left: 168px;">t</p>');
});
test("align and line height: set, report, remove, reject", () => {
  const { editor } = make({ content: "<p>a</p><p>b</p>" });
  selectAll(editor);
  expect(editor.run("setAlign", "center")).toBe(true);
  expect(editor.run("setLineHeight", "1.5")).toBe(true);
  expect(editor.getHTML()).toBe(
    '<p style="text-align: center; line-height: 1.5;">a</p><p style="text-align: center; line-height: 1.5;">b</p>');
  expect(editor.blockValue("align")).toBe("center");
  expect(editor.run("setAlign", "foo")).toBe(false);
  editor.run("setAlign", null);
  editor.run("setLineHeight", null);
  expect(editor.getHTML()).toBe("<p>a</p><p>b</p>");
});
test("setHeading and setParagraph keep alignment", () => {
  const { editor } = make({ content: '<p style="text-align: center">t</p>' });
  expect(editor.run("setHeading", 2)).toBe(true);
  expect(editor.getHTML()).toBe('<h2 style="text-align: center;">t</h2>');
  expect(editor.blockType()).toBe("heading2");
  expect(editor.run("setHeading", 7)).toBe(false);
  editor.run("setParagraph");
  expect(editor.getHTML()).toBe('<p style="text-align: center;">t</p>');
  expect(editor.blockType()).toBe("paragraph");
});
test("blockquote toggles", () => {
  const { editor } = make({ content: "<p>a</p><p>b</p>" });
  selectAll(editor);
  editor.run("toggleBlockquote");
  expect(editor.getHTML()).toBe("<blockquote><p>a</p><p>b</p></blockquote>");
  expect(editor.isInside("blockquote")).toBe(true);
  editor.run("toggleBlockquote");
  expect(editor.getHTML()).toBe("<p>a</p><p>b</p>");
});
test("code block toggles and holds no marks", () => {
  const { editor } = make({ content: "<p><strong>a</strong></p>" });
  editor.run("toggleCodeBlock");
  expect(editor.getHTML()).toBe("<pre><code>a</code></pre>");
  expect(editor.can("toggleBold")).toBe(false);
  editor.run("toggleCodeBlock");
  expect(editor.getHTML()).toBe("<p>a</p>");
});
test("horizontal rule leaves a place to type", () => {
  const { editor } = make({ content: "<p>a</p>" });
  select(editor, "a", true);
  editor.run("insertHorizontalRule");
  typeKeys(editor, "b");
  expect(editor.getHTML()).toBe("<p>a</p><hr><p>b</p>");
});
test.each([
  ["## ", "<h2></h2>"],
  ["###### ", "<h6></h6>"],
  ["> ", "<blockquote><p></p></blockquote>"],
  ["```", "<pre><code></code></pre>"],
  ["---", "<hr><p></p>"],
])("typing %j", (text, html) => {
  const { editor } = make();
  typeKeys(editor, text);
  expect(editor.getHTML()).toBe(html);
});
test("undo brings back a typing shortcut", () => {
  const { editor } = make();
  typeKeys(editor, "## ");
  editor.run("undo");
  expect(editor.getHTML()).toBe("<p>##&nbsp;</p>");
});
test("Enter keeps the paragraph settings, and leaves a heading", () => {
  const press = (content: string) => {
    const { editor } = make({ content });
    select(editor, "a", true);
    const event = new KeyboardEvent("keydown", { key: "Enter" });
    editor.view.someProp("handleKeyDown", (f) => f(editor.view, event));
    return editor.getHTML();
  };
  expect(press('<p style="text-align: center">a</p>')).toBe(
    '<p style="text-align: center;">a</p><p style="text-align: center;"></p>');
  expect(press("<h1>a</h1>")).toBe("<h1>a</h1><p></p>");
});

test("setDirection makes blocks right to left, and null removes it", () => {
  const { editor } = make({ content: "<p>a</p><h2>b</h2>" });
  selectAll(editor);
  expect(editor.run("setDirection", "rtl")).toBe(true);
  expect(editor.getHTML()).toBe('<p dir="rtl">a</p><h2 dir="rtl">b</h2>');
  expect(editor.run("setDirection", "up")).toBe(false);
  editor.run("setDirection", null);
  expect(editor.getHTML()).toBe("<p>a</p><h2>b</h2>");
});
