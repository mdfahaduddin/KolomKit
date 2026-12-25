import { expect, test, type Page } from "@playwright/test";

// Well-known ways to run script through HTML. Each would call hit().
const js = "hit()";
const b64 = "data:text/html;base64,PHNjcmlwdD5wYXJlbnQuaGl0KCk8L3NjcmlwdD4=";
const payloads = [
  `<script>${js}</script>`, `<ScRiPt src="data:text/javascript,${js}"></sCrIpT>`, `<scr<script>ipt>${js}</scr</script>ipt>`,
  `<img src=x onerror=${js}>`, `<img src="x" onerror="${js}" alt='"><img src=x onerror=${js}>'>`, `<img/src=x/onerror=${js}>`, `<img src=x:x onerror\n=${js}>`,
  `<image src=x onerror=${js}>`, `<img srcset="x" onerror=${js}>`, `<img src="javascript:${js}">`, `<picture><source srcset=x><img onerror=${js} src=x></picture>`,
  `<svg onload=${js}>`, `<svg><script>${js}</script></svg>`, `<svg><animate onbegin=${js} attributeName=x dur=1s>`, `<svg><a xlink:href="javascript:${js}"><text>x</text></a></svg>`,
  `<svg><foreignObject><img src=x onerror=${js}></foreignObject></svg>`, `<svg><set onbegin=${js} attributename=x></svg>`, `<svg><use href="data:image/svg+xml,<svg id='x' onload='${js}'/>#x"/></svg>`,
  `<math><mtext><table><mglyph><style><!--</style><img title="--&gt;&lt;img src=1 onerror=${js}&gt;">`,
  `<form><math><mtext></form><form><mglyph><style></math><img src onerror=${js}>`,
  `<math><annotation-xml encoding="text/html"><img src=x onerror=${js}></annotation-xml></math>`,
  `<svg></p><style><a id="</style><img src=1 onerror=${js}>">`, `<svg><style><img src=x onerror=${js}></style></svg>`,
  `<noscript><p title="</noscript><img src=x onerror=${js}>">`, `<template><img src=x onerror=${js}></template>`, `<template><s><template><s><img src=x onerror=${js}>x</s></template></s></template>`,
  `<style>@import "data:text/css,x"; *{background:url("javascript:${js}")}</style><p>x</p>`, `<p style="background:url(javascript:${js});width:expression(${js})">x</p>`,
  `<title><p id="</title><img src=x onerror=${js}>">`, `<textarea><p id="</textarea><img src=x onerror=${js}>">`, `<xmp><p id="</xmp><img src=x onerror=${js}>">`, `<plaintext><img src=x onerror=${js}>`,
  `<!--><img src=x onerror=${js}>-->`, `<!-- --!><img src=x onerror=${js}> -->`, `<![CDATA[<img src=x onerror=${js}>]]>`, `<?xml <img src=x onerror=${js}>?>`,
  `<a href="javascript:${js}">x</a>`, `<a href="jAvAsCrIpT&colon;${js}">x</a>`, `<a href="java\tscript:${js}">x</a>`, `<a href="&#1;javascript:${js}">x</a>`, `<a href="java&NewLine;script&colon;${js}">x</a>`,
  `<a href="data:text/html,<script>${js}</script>">x</a>`, `<a href="vbscript:${js}">x</a>`, `<a href="\u200bjavascript:${js}">x</a>`, `<a href="blob:x">x</a>`, `<a href="view-source:javascript:${js}">x</a>`,
  `<iframe src="javascript:parent.${js}"></iframe>`, `<iframe srcdoc="<script>parent.${js}</script>"></iframe>`, `<iframe src="${b64}"></iframe>`, `<iframe onload=${js}></iframe>`,
  `<iframe src="https://codepen.io@evil.example/"></iframe>`, `<iframe src="https://www.youtube-nocookie.com.evil.example/embed/dQw4w9WgXcQ"></iframe>`, `<iframe src="//codepen.io" onload="${js}" srcdoc="<script>parent.${js}</script>"></iframe>`,
  `<object data="javascript:${js}"></object>`, `<object data="${b64}"></object>`, `<embed src="javascript:${js}">`, `<applet code=x></applet>`, `<base href="javascript:${js}//"><a href="x">x</a>`, `<base href="https://evil.example/"><img src="x">`,
  `<meta http-equiv="refresh" content="0;url=javascript:${js}">`, `<link rel=stylesheet href="data:text/css,x" onload=${js}>`,
  `<body onload=${js}><p>x</p>`, `<p onclick=${js} onmouseover=${js} onfocus=${js} tabindex=1 autofocus>x</p>`, `<input autofocus onfocus=${js}>`, `<select autofocus onfocus=${js}></select>`, `<button autofocus onfocus=${js}>x</button>`,
  `<details open ontoggle=${js}><summary onclick=${js}>x</summary><p>y</p></details>`, `<video onloadstart=${js} src=x></video>`, `<video><source onerror=${js}></video>`, `<audio src=x onerror=${js}></audio>`, `<marquee onstart=${js}>x</marquee>`,
  `<form action="javascript:${js}"><button>x</button></form>`, `<button formaction="javascript:${js}">x</button>`, `<isindex action="javascript:${js}">`,
  `<p style="animation-name:x" onanimationstart=${js}>x</p>`, `<p popover id=x onbeforetoggle=${js}>x</p><button popovertarget=x>y</button>`,
  `<div style="position:fixed;inset:0;z-index:9999"><a href="https://evil.example">cover</a></div>`,
  // The editor's own markup, with something added
  `<pre><code class="language-js&quot; onclick=&quot;${js}">x</code></pre>`, `<pre><code class="language-html">&lt;img src=x onerror=${js}&gt;</code></pre>`,
  `<span class="kolom-math">&lt;img src=x onerror=${js}&gt;</span>`, `<p class="kolom-math">\\href{javascript:${js}}{x}</p>`, `<p class="kolom-math">\\class{x" onclick="${js}}{y} \\style{background:url(javascript:${js})}{z}</p>`,
  `<p class="kolom-math">\\includegraphics{javascript:${js}} \\url{javascript:${js}} \\htmlData{onclick=${js}}{x}</p>`,
  `<span class="kolom-mention" data-mention='"><img src=x onerror=${js}>'>@<img src=x onerror=${js}></span>`,
  `<span class="kolom-comment" data-comment='"><img src=x onerror=${js}>' onclick=${js}>x</span>`,
  `<ins class="kolom-ins" data-author='"><img src=x onerror=${js}>' data-time='"><img src=x onerror=${js}>' onclick=${js}>x</ins>`, `<del class="kolom-del" cite="javascript:${js}">x</del>`,
  `<aside class="kolom-note" data-note='info" onclick="${js}'><p>x</p></aside>`, `<figure class="kolom-embed"><iframe src="javascript:${js}" sandbox="allow-top-navigation allow-scripts"></iframe></figure>`,
  `<p class="kolom-file"><a href="javascript:${js}" download='"><img src=x onerror=${js}>'>&lt;img src=x onerror=${js}&gt;</a></p>`, `<nav class="kolom-toc"><ul><li><a href="javascript:${js}">x</a></li></ul></nav><h2 id='"><img src=x onerror=${js}>'>&lt;img src=x onerror=${js}&gt;</h2>`,
  `<table><tr><td background="javascript:${js}" style="background-color:red;position:fixed">x<img src=x onerror=${js}></td></tr></table>`, `<ul style="list-style:url(javascript:${js})"><li>x</li></ul>`,
  // Names that hide what the browser offers
  `<form id="body"><input name="childNodes"><input name="attributes"><img name="createElement" src=x onerror=${js}></form><p>x</p>`, `<a id="kolomkit"></a><a id="kolomkit" name="x" href="javascript:${js}">x</a>`,
];

const allowed: Record<string, RegExp> = Object.fromEntries(Object.entries({
  p: "class|data-size", span: "class|data-mention|data-comment", a: "href|target|rel|download", img: "src|alt|width", iframe: "src|width|height|title|loading|allow|allowfullscreen|referrerpolicy|sandbox",
  h1: "id", h2: "id", h3: "id", h4: "id", h5: "id", h6: "id", ol: "start", ul: "class", li: "data-checked|data-level", td: "colspan|rowspan", th: "colspan|rowspan", code: "class", details: "", summary: "", aside: "class|data-note", nav: "class",
  figure: "class", figcaption: "", ins: "class|data-author|data-time", del: "class|data-author|data-time", mark: "", strong: "", em: "", u: "", s: "", sub: "", sup: "", br: "", hr: "", pre: "", blockquote: "", table: "", tbody: "", tr: "", colgroup: "", col: "",
}).map(([tag, names]) => [tag, new RegExp(`^(${names}|style|dir)$`)]));

/** Everything in saved HTML that the editor has no business writing. */
const strange = (page: Page, html: string) =>
  page.evaluate(([html, rules]) => {
    const found: string[] = [];
    const { body } = new DOMParser().parseFromString(html as string, "text/html");
    for (const element of body.querySelectorAll("*")) {
      const rule = (rules as Record<string, string>)[element.localName];
      if (rule === undefined) found.push(`<${element.localName}>`);
      else for (const { name, value } of element.attributes) {
        if (!new RegExp(rule).test(name)) found.push(`${element.localName}[${name}]`);
        if (name === "style" && /url|expression|position|inset|z-index|@|\\/i.test(value)) found.push(`style ${value}`);
        if ((name === "href" || name === "src") && !/^(https?:|mailto:|tel:|[^:]*$|[^:]*[/?#])/i.test(value)) found.push(`${name} ${value}`);
        if (name === "src" && element.localName === "iframe" && !/^https:\/\/(codepen\.io|www\.youtube-nocookie\.com|player\.vimeo\.com)\//.test(value)) found.push(`frame ${value}`);
      }
    }
    return found;
  }, [html, Object.fromEntries(Object.entries(allowed).map(([tag, rule]) => [tag, rule.source]))] as const);

type Attack = { through(way: string, html: string): string; show(html: string): Promise<void> };
const start = async (page: Page) => {
  const hits: string[] = [];
  await page.exposeFunction("report", (what: string) => void hits.push(what));
  await page.addInitScript(() => {
    (window as unknown as { hit(): void }).hit = () => (window as unknown as { report(x: string): void }).report("script ran");
  });
  page.on("dialog", (dialog) => {
    hits.push("dialog");
    void dialog.dismiss();
  });
  page.on("request", (request) => /evil\.example/.test(request.url()) && hits.push(request.url()));
  await page.route(/codepen\.io|youtube|vimeo/, (route) => route.fulfill({ body: "" }));
  await page.goto("/attack.html");
  await page.waitForFunction("window.attack");
  return hits;
};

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
