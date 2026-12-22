import { make, select, type } from "./helpers";
import { cleanPastedHTML } from "../../src/paste/clean";

// jsdom has no layout, which scrolling to the cursor asks for.
beforeAll(() => {
  Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
  Range.prototype.getBoundingClientRect = () => new DOMRect();
});

const paste = (editor: ReturnType<typeof make>["editor"], html: string) =>
  editor.view.pasteHTML(html, new Event("paste") as ClipboardEvent);

describe("the source view", () => {
  const typeSource = (element: HTMLElement, html: string) => {
    const area = element.querySelector("textarea")!;
    area.value = html;
    area.dispatchEvent(new Event("input"));
  };
  test("text over maxLength is not lost when going back", () => {
    const { editor, element, calls } = make({ content: "<p>a</p>", maxLength: 3 });
    editor.toggleSource();
    typeSource(element, "<p>abcdef</p>");
    editor.toggleSource();
    expect(editor.getHTML()).toBe("<p>abcdef</p>");
    expect(calls.at(-1)).toBe("<p>abcdef</p>");
    select(editor, "abcdef", true);
    type(editor, "g");
    expect(editor.getHTML()).toBe("<p>abcdef</p>");
  });
  test("text, emptiness and counts follow what is typed there", () => {
    const { editor, element } = make({ wordCount: true });
    editor.toggleSource();
    typeSource(element, "<p>one two</p>");
    expect([editor.getText(), editor.isEmpty(), editor.getStats().words]).toEqual(["one two", false, 2]);
    expect(element.querySelector(".kolom-status")!.textContent).toContain("2 words");
  });
  test("commands do not change the hidden text", () => {
    const { editor } = make({ content: "<p>a</p>" });
    editor.toggleSource();
    expect([editor.can("insertText", { text: "x" }), editor.run("insertText", { text: "x" })]).toEqual([false, false]);
    editor.toggleSource();
    expect(editor.getHTML()).toBe("<p>a</p>");
  });
});

describe("hostile or broken HTML", () => {
  test("cells inside a formula are text, whatever their spans", () => {
    const html = '<math><td rowspan="0" colspan="x">a</td><annotation>\\TeX</annotation></math> b';
    expect(make({ content: html }).editor.getHTML()).toBe("<p>a b</p>");
    const { editor } = make();
    paste(editor, html);
    expect(editor.getHTML()).toBe("<p>a b</p>");
  });
  test("a table without cells is left out", () => {
    const { editor } = make({ content: "<table><tbody><tr><td><p>a</p></td></tr></tbody></table>" });
    select(editor, "a", true);
    expect(() => paste(editor, "<table>\n</table>x")).not.toThrow();
    expect(editor.getHTML()).toContain("ax");
  });
  test("very deep content keeps its text", () => {
    for (const open of ["<blockquote>", "<table><tr><td>"])
      expect(make({ content: open.repeat(200) + "text<script>bad</script>" }).editor.getText().trim()).toBe("text");
  });
  test("names that could hide browser methods are removed, also from own copies", () => {
    for (const copy of ["", ' data-pm-slice="0 0 []"'])
      expect(cleanPastedHTML(`<form name="body" id="x"><input name="nextSibling"></form><p${copy}>a</p>`).html).not.toMatch(/name=|id=/);
  });
  test("a mention's name is one line", () => {
    const { editor } = make({ content: '<p><span data-mention="1">@Abdur<br>\n Rahim</span></p>' });
    expect(editor.getHTML()).toBe('<p><span class="kolom-mention" data-mention="1">@Abdur Rahim</span></p>');
  });
});

describe("mention suggestions that arrive late", () => {
  const answers: ((items: { id: string; label: string }[]) => void)[] = [];
  const setup = () => {
    answers.length = 0;
    const made = make({ content: "<p>x</p>", mentions: () => new Promise((resolve) => answers.push(resolve)) });
    made.editor.view.hasFocus = () => true;
    select(made.editor, "x", true);
    return made;
  };
  const settle = () => new Promise((done) => setTimeout(done));
  const list = (element: HTMLElement) => element.querySelector(".kolom-suggest");

  test("do not open the list after the @ is gone", async () => {
    const { editor, element } = setup();
    type(editor, " @r");
    const { state } = editor.view;
    editor.view.dispatch(state.tr.delete(2, state.selection.from));
    answers[0]([{ id: "1", label: "Rahim" }]);
    await settle();
    expect(list(element)).toBeNull();
  });
  test("a choice replaces everything typed so far", async () => {
    const { editor, element } = setup();
    type(editor, " @r");
    answers[0]([{ id: "1", label: "Rahim" }]);
    await settle();
    type(editor, "a"); // its answer has not come yet
    list(element)!.querySelector<HTMLElement>(".kolom-option")!.click();
    expect(editor.getText()).toBe("x @Rahim ");
  });
});
