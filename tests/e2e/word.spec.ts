import { expect, test } from "@playwright/test";
import { readFileSync, writeFileSync } from "node:fs";
import { button, open } from "./helpers";

const everything = `<nav class="kolom-toc"></nav><h1>শিরোনাম one</h1><h2>Two</h2><p style="text-align: center; line-height: 1.5; margin-left: 48px">a <strong>b</strong> <em>i</em> <u>u</u> <s>s</s> <sub>x</sub><sup>y</sup> <code>c &lt; d</code>
<span style="color: rgb(255, 0, 0)">red</span> <mark style="background-color: yellow">hi</mark> <span style="font-family: Georgia; font-size: 24px">big</span> <a href="https://example.com/?a=1&amp;b=2">link</a><br>next</p>
<p dir="rtl" style="text-align: left">שלום</p><ul><li><p>one</p><ul><li><p>deep</p><ol style="list-style-type: lower-roman" start="3"><li><p>iii</p><p>more</p></li></ol></li></ul></li><li><p>two</p></li></ul>
<ol style="list-style-type: kolom-bangla"><li><p>ক</p></li><li><p>খ</p></li></ol><ul class="kolom-checklist"><li data-checked="true"><p>done</p></li><li data-checked="false"><p>open</p></li></ul>
<blockquote><p>quote</p><ul><li><p>in quote</p></li></ul></blockquote><pre><code>let a = 1;
	b &amp;&amp; c</code></pre><hr><details><summary>Q</summary><p>Answer</p></details><aside class="kolom-note" data-note="warning"><p>Care</p></aside>
<table><tbody><tr><th colspan="2"><p>H</p></th><th><p>K</p></th></tr><tr><td rowspan="2" style="background-color: rgb(200, 255, 200)"><p>tall</p></td><td><p>b</p><ul><li><p>l</p></li></ul></td><td><table><tbody><tr><td><p>in</p></td></tr></tbody></table></td></tr><tr><td><p>c</p></td><td><p>d</p></td></tr></tbody></table>
<table><tbody><tr><td><p>next table</p></td></tr></tbody></table><figure style="text-align: right"><img src="/picture.svg?red" alt="A &quot;pic&quot;" width="50%"><figcaption>Caption</figcaption></figure><figure><img src="https://no.example/x.png" alt="far"></figure>
<figure><iframe src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"></iframe></figure><p class="kolom-file" data-size="5"><a href="/files/a.pdf">a.pdf</a></p><p><span class="kolom-math">x^2</span></p>`;

test("the text is saved as a Word document", async ({ page }) => {
  await page.route("https://no.example/**", (route) => route.abort());
  await open(page, "toolbar", everything, "&word&math");
  const download = page.waitForEvent("download");
  await button(page, "Save as a Word document").click();
  const file = await download;
  // WebKit on Linux writes "_" for the space.
  expect(file.suggestedFilename()).toMatch(/^My[ _]text\.docx$/);
  const bytes = readFileSync((await file.path())!);
  writeFileSync(`test-results/everything-${test.info().project.name}.docx`, bytes);

  // The parts are not compressed, so they can be read as they are.
  const text = bytes.toString("utf8");
  const xml = text.slice(text.indexOf("<w:document"), text.indexOf("</w:document>") + 13);
  const found = await page.evaluate((source) => {
    const doc = new DOMParser().parseFromString(source, "application/xml");
    const all = (name: string) => [...doc.getElementsByTagName(name)];
    return {
      error: all("parsererror").length, tables: all("w:tbl").length, pictures: all("w:drawing").length, links: all("w:hyperlink").length,
      text: all("w:t").map((t) => t.textContent).join("|"), headings: all("w:pStyle").map((s) => s.getAttribute("w:val")), merged: all("w:vMerge").length,
      ends: all("w:tc").every((cell) => cell.lastElementChild!.tagName === "w:p"),
    };
  }, xml);
  expect(found).toMatchObject({ error: 0, tables: 3, pictures: 1, links: 6, headings: ["Heading1", "Heading2"], merged: 2, ends: true });
  for (const part of ["শিরোনাম one", "ক.", "☑", "☐", "Answer", "c < d", "x^2", "https://www.youtube.com/watch?v=dQw4w9WgXcQ"]) expect(found.text).toContain(part);
  expect(text).toContain("https://example.com/?a=1&#38;b=2");
});
