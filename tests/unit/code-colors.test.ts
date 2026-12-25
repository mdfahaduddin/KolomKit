import { codeColors, colorSavedCode, tokenize } from "../../src/highlight";
import { make, select } from "./helpers";

const parts = (code: string, language: string) =>
  tokenize(code, language).map(({ from, to, type }) => `${type}:${code.slice(from, to)}`);

test("the language of a code block is kept, with or without colours", () => {
  const html = '<pre><code class="language-csharp">var a = 1;</code></pre>';
  for (const extensions of [[], [codeColors()]]) expect(make({ content: html, extensions }).editor.getHTML()).toBe(html);
  const load = (content: string) => make({ content }).editor.getHTML();
  expect(load('<pre class="lang-js x"><code>a</code></pre>')).toBe('<pre><code class="language-js">a</code></pre>');
  expect(load('<pre><code class="hljs evil">a</code></pre>')).toBe("<pre><code>a</code></pre>");
});

test("setCodeLanguage changes the block around the cursor and refuses odd names", () => {
  const { editor } = make({ content: "<pre><code>a</code></pre><p>b</p>" });
  select(editor, "a", true);
  expect(editor.run("setCodeLanguage", "sql")).toBe(true);
  expect(editor.getHTML()).toBe('<pre><code class="language-sql">a</code></pre><p>b</p>');
  for (const bad of ['x" onclick="y', "a b", "", 1, undefined, "x".repeat(40)]) expect(editor.run("setCodeLanguage", bad)).toBe(false);
  expect(editor.run("setCodeLanguage", null)).toBe(true);
  expect(editor.getHTML()).toBe("<pre><code>a</code></pre><p>b</p>");
  select(editor, "b", true);
  expect(editor.can("setCodeLanguage", "sql")).toBe(false);
});

test("tokens of common languages", () => {
  expect(parts('const a = "x\\"y"; // no\nfoo(12.5)', "javascript")).toEqual(
    ["keyword:const", 'string:"x\\"y"', "comment:// no", "name:foo", "number:12.5"]);
  expect(parts("SELECT name FROM Users -- all\nWHERE id = N'x'", "sql")).toEqual(
    ["keyword:SELECT", "keyword:FROM", "comment:-- all", "keyword:WHERE", "string:'x'"]);
  expect(parts('<a href="x" b>t</a><!-- c -->', "html")).toEqual(
    ["name:<a", "keyword:href", 'string:"x"', "keyword:b", "name:>", "name:</a", "name:>", "comment:<!-- c -->"]);
  expect(parts("a { color: #fff; } /* x */", "css")).toEqual(["keyword:color", "number:#fff", "comment:/* x */"]);
  expect(parts('{"a": true, "b": -1}', "json")).toEqual(['name:"a"', "keyword:true", 'name:"b"', "number:1"]);
  expect(parts('def f(x): # c\n  """doc\n"""', "python")).toEqual(["keyword:def", "name:f", "comment:# c", 'string:"""doc\n"""']);
  expect(parts("var x = @\"a\\\"; string", "csharp")).toEqual(["keyword:var", 'string:@"a\\"', "keyword:string"]);
  expect(parts("anything", "cobol")).toEqual([]);
  expect(parts("x", "constructor")).toEqual([]);
});

test("short names mean the same language, and unfinished text is no problem", () => {
  expect(parts("let", "js")).toEqual(parts("let", "javascript"));
  expect(parts("let", "TS")).toEqual(["keyword:let"]);
  expect(parts("/* open", "js")).toEqual(["comment:/* open"]);
  expect(parts('"open\nlet', "js")).toEqual(['string:"open', "keyword:let"]);
});

test("huge and hostile code stays quick", () => {
  const start = performance.now();
  for (const language of ["js", "html", "css", "sql", "python", "json", "csharp"])
    for (const piece of ["a", '"', "<", "/*", "\\", "<a ", "'''", "1.", "-", "`"]) tokenize(piece.repeat(40000), language);
  expect(performance.now() - start).toBeLessThan(6000);
});

test("colours show in the editor but not in the saved HTML, and follow typing", () => {
  const html = '<pre><code class="language-js">let a</code></pre>';
  const { editor } = make({ content: html, extensions: [codeColors()] });
  const words = () => [...editor.root.querySelectorAll(".kolom-code-keyword")].map((e) => e.textContent);
  expect(words()).toEqual(["let"]);
  select(editor, "a", true);
  editor.run("insertText", { text: " new" });
  expect(words()).toEqual(["let", "new"]);
  expect(editor.getHTML()).toBe('<pre><code class="language-js">let a new</code></pre>');
  editor.run("setCodeLanguage", null);
  expect(words()).toEqual([]);
});

test("the language button shows the current language", () => {
  const { editor } = make({ content: '<pre><code class="language-js">a</code></pre>', extensions: [codeColors()], labels: { plainText: "Plain" } });
  const button = () => editor.root.querySelector<HTMLButtonElement>(".kolom-code-language")!;
  expect(button().textContent).toBe("JavaScript");
  select(editor, "a", true);
  editor.run("setCodeLanguage", null);
  expect(button().textContent).toBe("Plain");
  editor.setReadOnly(true);
  expect(button().disabled).toBe(true);
});

test("saved code is coloured on any page, once, without reading it as HTML", () => {
  const box = document.createElement("div");
  box.innerHTML = '<pre><code class="language-js">let a = "&lt;img src=x onerror=alert(1)&gt;"</code></pre><pre><code>let</code></pre>';
  const text = box.textContent;
  colorSavedCode(box);
  colorSavedCode(box);
  expect(box.querySelectorAll(".kolom-code-keyword").length).toBe(1);
  expect(box.querySelector("img")).toBe(null);
  expect(box.textContent).toBe(text);
});
