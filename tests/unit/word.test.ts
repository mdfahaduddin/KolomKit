import { toWord } from "../../src/word";

const parts = async (html: string) => {
  const text = await new Promise<string>((done, fail) => {
    const reader = new FileReader();
    reader.onload = () => done(reader.result as string);
    reader.onerror = fail;
    void toWord(html).then((blob) => reader.readAsText(blob));
  });
  return { text, document: text.slice(text.indexOf("<w:document"), text.indexOf("</w:document>") + 13) };
};
const check = (xml: string) => {
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  expect(doc.querySelector("parsererror")).toBeNull();
  return doc;
};

test("hostile text and addresses stay harmless", async () => {
  const { text, document } = await parts('<p>a\u0001\ud800b</p><p>]]&gt;&lt;w:p&gt;</p><p><a href="javascript:alert(1)">x</a><a href="file:///c:/x">y</a></p><script>bad()</script><img src="javascript:x" alt="z">');
  const doc = check(document);
  expect(doc.documentElement.textContent).toBe("ab]]><w:p>xy");
  expect(text).not.toMatch(/javascript|file:|bad\(/);
});

test("empty and odd HTML still makes a document", async () => {
  for (const html of ["", "<table></table>", "<table><tr></tr></table>", "<ul></ul>", "<ul><li></li></ul>", "text", "<ul><li><table><tr><td>a</td></tr></table></li></ul>",
    "<table><tr><td rowspan=9>a</td></tr><tr><td colspan=5>b</td></tr><tr></tr></table>", `<table><tr>${"<td>x</td>".repeat(70)}</tr></table>`, "<ol start=-4><li>a</li></ol>"])
    check((await parts(html)).document);
});
