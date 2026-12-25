import { codeColors, tokenize } from "../../src/highlight";
import { make, select, selectAll } from "./helpers";

const event = () => new Event("paste") as ClipboardEvent;

test("hostile values for the new attributes never reach the HTML", () => {
  const bad = ['x" onclick="alert(1)', "red;position:fixed", "url(javascript:alert(1))", "../x", "<script>"];
  for (const value of bad) {
    const attrs = JSON.stringify({ language: value, marker: value }).replaceAll("&", "&amp;").replaceAll('"', "&quot;");
    for (const type of ["code_block", "ordered_list", "bullet_list"]) {
      const { editor } = make({ extensions: [codeColors()] });
      editor.view.pasteHTML(`<p data-pm-slice="1 1 [&quot;${type}&quot;,${attrs}]">a</p>`, event());
      const box = document.createElement("div");
      box.innerHTML = editor.getHTML();
      for (const element of box.querySelectorAll("*")) expect(element.getAttributeNames(), value).toEqual([]);
    }
    const escaped = value.replaceAll('"', "&quot;").replaceAll("<", "&lt;");
    const loaded = make({ content: `<ol type="${escaped}" style="list-style-type:${escaped}"><li>a</li></ol><pre><code class="language-${escaped}">b</code></pre>` });
    expect(loaded.editor.getHTML(), value).not.toMatch(/onclick|position|url\(|javascript|<script/);
  }
});

test("pasting never brings in what is switched off", () => {
  const all = ["bold", "italic", "underline", "strike", "code", "subscript", "superscript", "textColor", "highlight", "fontFamily", "fontSize",
    "link", "blockType", "align", "lineHeight", "direction", "indent", "bulletList", "orderedList", "listStyle", "checklist", "blockquote",
    "codeBlock", "horizontalRule", "image", "video", "table"];
  const html = `<h1 style="text-align:center;line-height:2;margin-left:40px" dir="rtl">t</h1><b>b</b><i>i</i><u>u</u><s>s</s><code>c</code><sub>x</sub><sup>y</sup>
    <span style="color:red;background-color:blue;font-family:Arial;font-size:30px">z</span><a href="/l">l</a><ul><li>a<ol type="a"><li>b</li></ol></li></ul>
    <ul class="kolom-checklist"><li data-checked="true">k</li></ul><blockquote>q</blockquote><pre>p</pre><hr><img src="/a.png">
    <iframe src="https://www.youtube.com/embed/dQw4w9WgXcQ"></iframe><table><tr><td>1<table><tr><td>2</td></tr></table></td></tr></table>`;
  const { editor } = make({ disable: all });
  editor.view.pasteHTML(html, event());
  editor.view.state.doc.check();
  expect(editor.getHTML()).toMatch(/^(<p>[^<]*<\/p>)+$/);
  expect(editor.getText().replace(/\s/g, "")).toBe("tbiuscxyzlabkqp12");
});

test("an app can put its own key in place of a switched-off feature", () => {
  let pressed = 0;
  const own = { name: "own", keys: () => ({ "Mod-b": () => !!++pressed }) };
  const { editor } = make({ content: "<p>a</p>", disable: ["bold"], extensions: [own] });
  select(editor, "a");
  editor.view.dom.dispatchEvent(new KeyboardEvent("keydown", { key: "b", ctrlKey: true, bubbles: true, cancelable: true }));
  expect(pressed).toBe(1);
  expect(editor.getHTML()).toBe("<p>a</p>");
});

test("random moves and list styles keep all text and save the same again", () => {
  const content = "<p>a</p><ul><li>b<ul><li>c</li><li>d</li></ul></li><li>e</li></ul><blockquote><p>f</p><p>g</p></blockquote>" +
    '<table><tr><td>h<p>i</p></td><td>j</td></tr></table><pre>k</pre><ul class="kolom-checklist"><li>l</li><li>m</li></ul>';
  const { editor } = make({ content });
  const letters = (text: string) => [...text.replace(/\s/g, "")].sort().join("");
  const styles = ["decimal", "bengali", "kolom-bangla", "upper-roman", "circle", null];
  let seed = 7;
  const next = (max: number) => (seed = (seed * 1103515245 + 12345) % 2147483648) % max;
  for (let i = 0; i < 400; i++) {
    if (next(12) === 0) selectAll(editor);
    else select(editor, "abcdefghijklm"[next(13)], next(2) === 0);
    const [name, args] = [["moveBlockUp"], ["moveBlockDown"], ["setListStyle", styles[next(6)]]][next(3)] as [string, unknown];
    const can = editor.can(name, args);
    expect(editor.run(name, args), `${i} ${name}`).toBe(can);
    editor.view.state.doc.check();
    expect(letters(editor.getText())).toBe("abcdefghijklm");
    if (i % 20 === 0) expect(make({ content: editor.getHTML() }).editor.getHTML()).toBe(editor.getHTML());
  }
});

test("tokens are in order, inside the code, and never overlap", () => {
  const pieces = ['"', "'", "`", "\\", "/*", "*/", "//", "#", "<!--", "-->", "<a", ">", "{", "}", ":", "@", "$", "let", "কলম", "😀", "1.5", "\n", " ", "--"];
  let seed = 3;
  const next = (max: number) => (seed = (seed * 1103515245 + 12345) % 2147483648) % max;
  for (let i = 0; i < 1500; i++) {
    const code = Array.from({ length: next(25) }, () => pieces[next(pieces.length)]).join("");
    for (const language of ["js", "html", "css", "csharp", "python", "sql"]) {
      let at = 0;
      for (const { from, to } of tokenize(code, language)) {
        expect(from >= at && to > from && to <= code.length, JSON.stringify([language, code])).toBe(true);
        at = to;
      }
    }
  }
});
