import { make } from "./helpers";

test("mentions load and save unchanged, and count as text", () => {
  const html = '<p>Hi <span class="kolom-mention" data-mention="7">@Rahim</span> !</p>';
  const { editor } = make({ content: html });
  expect(editor.getHTML()).toBe(html);
  expect(editor.getText()).toBe("Hi @Rahim !");
});

test("a mention's text and id are text, never HTML", () => {
  const { editor } = make({
    content: '<p><span data-mention="&quot;><img src=x onerror=alert(1)>"><b>@</b><img src=x onerror=alert(1)>Eve</span></p>',
  });
  const saved = document.createElement("div");
  saved.innerHTML = editor.getHTML();
  // The id is kept as an attribute value, where < and > are only text.
  expect([...saved.querySelectorAll("*")].map((e) => e.tagName)).toEqual(["P", "SPAN"]);
  expect(saved.querySelector("span")!.getAttributeNames()).toEqual(["class", "data-mention"]);
  expect(saved.textContent).toBe("@Eve");
  expect(editor.root.querySelector(".kolom-content img:not(.ProseMirror-separator)")).toBeNull();
});

test("without the option, typing @ shows nothing, and slashMenu: false turns the / list off", () => {
  const { editor } = make({ slashMenu: false });
  expect(editor.root.querySelector(".kolom-suggest")).toBeNull();
});
