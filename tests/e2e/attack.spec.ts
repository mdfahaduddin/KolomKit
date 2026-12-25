import { expect, test } from "@playwright/test";
import { payloads, start, strange, type Attack } from "./payloads";

for (const way of ["load", "set", "paste", "own copy", "plain text", "typed", "source", "draft", "tracked"])
  test(`no known attack works: ${way}`, async ({ page }) => {
    test.setTimeout(90_000);
    const hits = await start(page);
    for (const payload of payloads) {
      const { saved, again } = await page.evaluate(([way, payload]) => {
        const { attack } = window as unknown as { attack: Attack };
        const saved = attack.through(way, payload);
        return { saved, again: attack.through("load", saved) };
      }, [way, payload]);
      expect(await strange(page, saved), payload).toEqual([]);
      expect(again, `changes when loaded again: ${payload}`).toBe(saved.replaceAll("\t", " "));
      await page.evaluate((html) => (window as unknown as { attack: Attack }).attack.show(html), saved);
      expect(hits, payload).toEqual([]);
    }
    await page.waitForTimeout(300);
    expect(hits).toEqual([]);
  });

test("these attacks do work without the editor", async ({ page }) => {
  const hits = await start(page);
  await page.evaluate((payloads) => {
    for (const payload of payloads) document.querySelector("#shown")!.append(Object.assign(document.createElement("div"), { innerHTML: payload }));
  }, payloads.filter((payload) => !payload.includes('name="createElement"'))); // that one breaks this test itself
  await expect.poll(() => hits.length).toBeGreaterThan(15);
  expect(await strange(page, payloads.join(""))).not.toEqual([]);
});

test("hostile comments, mentions, uploads and labels are only text", async ({ page }) => {
  const hits = await start(page);
  await page.addScriptTag({ type: "module", content: `
    import { Editor } from "/@fs/${process.cwd().replaceAll("\\", "/")}/src/index.ts";
    import { comments } from "/@fs/${process.cwd().replaceAll("\\", "/")}/src/comments/index.ts";
    const bad = '"><img src=x onerror=hit()>';
    const message = { id: bad, author: { id: bad, name: bad }, text: bad, time: bad };
    window.uploaded = [];
    window.editor = new Editor({
      element: document.querySelector("#host"), content: '<p><span class="kolom-comment" data-comment="a">text</span></p>',
      labels: { bold: bad, commentReply: bad },
      mentions: () => [{ id: bad, label: bad }],
      onImageUpload: async () => ({ url: "javascript:hit()", alt: bad }), onFileUpload: async () => ({ url: "data:text/html,<script>hit()</script>", name: bad }),
      onError: (e) => window.uploaded.push(e.message),
      extensions: [comments({ user: { id: "1", name: bad }, threads: [{ id: "a", isResolved: false, messages: [message, { ...message, text: { a: 1 } }] }, { id: "b", isResolved: false, messages: [message] }] })],
    });` });
  await page.locator(".kolom-comment-open").click();
  await expect(page.locator(".kolom-comment-list")).toContainText("<img src=x onerror=hit()>");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Comment", exact: true }).click();
  await expect(page.locator(".kolom-comment-item")).toHaveCount(2);
  await page.keyboard.press("Escape");
  await page.locator("#host .kolom-content").click();
  await page.keyboard.press("End");
  await page.keyboard.type(" @a");
  await page.locator(".kolom-popup, .kolom-suggest, [role=listbox]").getByText("onerror").first().click();
  await page.evaluate(() => {
    const { editor } = window as unknown as { editor: { uploadFiles(files: File[]): boolean } };
    editor.uploadFiles([new File(["x"], '"><img src=x onerror=hit()>.png', { type: "image/png" }), new File(["x"], '"><img src=x onerror=hit()>.pdf', { type: "application/pdf" })]);
  });
  await page.waitForTimeout(500);
  const saved = await page.evaluate(() => (window as unknown as { editor: { getHTML(): string } }).editor.getHTML());
  expect(await strange(page, saved)).toEqual([]);
  expect(saved).not.toMatch(/(src|href)="(javascript|data):/);
  await expect(page.locator("#host img")).toHaveCount(0);
  expect(hits).toEqual([]);
});

test("printing hostile content runs nothing", async ({ page }) => {
  const hits = await start(page);
  await page.evaluate((payloads) => {
    window.print = () => {};
    const { attack } = window as unknown as { attack: { make(html: string): { print(): void } } };
    document.title = '</title><script>hit()</script>';
    attack.make(payloads.join("<p>-</p>")).print();
  }, payloads.slice(0, 40));
  await page.waitForTimeout(800);
  expect(hits).toEqual([]);
});

test("large and awkward input stays quick", async ({ page }) => {
  test.setTimeout(90_000);
  await start(page);
  const slow = await page.evaluate(() => {
    const { attack } = window as unknown as { attack: Attack };
    const n = 20_000;
    const inputs: Record<string, string> = {
      dollars: "<p>" + "$".repeat(n) + "a</p>", stars: "<p>" + "*".repeat(n) + "</p>", spaces: "<p>" + " &nbsp;".repeat(n) + "</p>", deep: "<div>".repeat(5000) + "x", deepLists: "<ul><li>".repeat(3000) + "x",
      marks: "<b><i>".repeat(3000) + "x", style: `<p style="${"color:red;".repeat(n)}">x</p>`, color: `<span style="color:rgb(${"1 ".repeat(n)})">x</span>`, link: `<a href="${"java".repeat(n)}:x">x</a>`,
      font: `<span style="font-family:${"a,".repeat(n)}">x</span>`, comments: "<!--".repeat(n) + "x", formula: `<p class="kolom-math">${"{".repeat(4000)}</p>`, code: `<pre><code class="language-js">${"/*'\"`".repeat(n)}</code></pre>`,
      nested: Array.from({ length: 300 }, (_, i) => `<span class="kolom-comment" data-comment="a${i}">`).join("") + "x", changes: '<ins class="kolom-ins">a</ins>b'.repeat(3000), headings: '<nav class="kolom-toc"></nav>' + "<h2>x</h2>".repeat(2000),
    };
    const found: string[] = [];
    for (const [name, html] of Object.entries(inputs))
      for (const way of ["load", "paste"]) {
        const begin = performance.now();
        attack.through(way, html);
        const took = performance.now() - begin;
        if (took > 3000) found.push(`${way} ${name}: ${Math.round(took)} ms`);
      }
    return found;
  });
  expect(slow).toEqual([]);
});
