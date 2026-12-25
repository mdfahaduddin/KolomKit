import { expect, test, type Page } from "@playwright/test";
import type { Editor } from "../../src";
import { payloads, start, strange, type Attack } from "./payloads";

type Tools = Attack & { make(html: string, options?: object, isTracking?: boolean): Editor; settleChanges(html: string, how: "accept" | "reject"): string };

/** Repeatable pseudo-random numbers, so a failure can be run again. */
function random(seed: number) {
  return (max: number) => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return Math.floor((seed / 2147483648) * max);
  };
}

const begin = `<h2>Title</h2><p>One <strong>two</strong> three</p><ul><li><p>a</p></li><li><p>b</p></li></ul><table><tbody><tr><td><p>c</p></td><td><p>d</p></td></tr></tbody></table><details><summary>q</summary><p>r</p></details><pre><code>x = 1</code></pre><p>আমার বই</p>`;

const open = (page: Page, isTracking: boolean) =>
  page.evaluate(([html, isTracking]) => {
    const tools = (window as unknown as { attack: Tools }).attack;
    (window as unknown as { editor: Editor }).editor = tools.make(html, {}, isTracking);
  }, [begin, isTracking] as const);

const check = (page: Page) =>
  page.evaluate(() => {
    const { attack, editor } = window as unknown as { attack: Tools; editor: Editor };
    editor.view.state.doc.check();
    const saved = editor.getHTML();
    return { saved, again: attack.through("load", saved) };
  });

const pasted = ["<b>bold</b> text", "<p>one</p><p>two</p>", "<ul><li>x<ul><li>y</li></ul></li></ul>", "<table><tr><td>1</td><td>2</td></tr></table>", "<h1>big</h1>", "<img src='/a.png'>", "<pre>code</pre>"];

async function act(page: Page, next: (max: number) => number, log: string[]) {
  const did = (what: string) => void log.push(what);
  const key = async (name: string, times = 1) => {
    did(`${name} x${times}`);
    // Outside of text, WebKit takes Backspace for "previous page".
    const isWriting = await page.evaluate(() => !!document.activeElement?.matches("[contenteditable=true], input, textarea"));
    if (name === "Backspace" && !isWriting) return;
    for (let i = 0; i < times; i++) await page.keyboard.press(name);
  };
  const kind = next(10);
  if (kind < 2) {
    const text = ["hello ", "কলম ", "**b** ", "- ", "1. ", "# ", "/", "@", "$x$ ", "😀", "``` "][next(11)];
    did(`type ${text}`);
    await page.keyboard.type(text);
  } else if (kind < 5) {
    const keys = ["Enter", "Backspace", "Delete", "Tab", "Shift+Tab", "ArrowUp", "ArrowDown", "ArrowLeft", "Shift+ArrowRight", "Shift+ArrowDown", "Shift+ArrowUp", "Home", "End", "Escape", "Shift+Enter", "ControlOrMeta+a", "ControlOrMeta+z", "ControlOrMeta+y", "ControlOrMeta+b", "ControlOrMeta+k"];
    await key(keys[next(keys.length)], 1 + next(4));
  } else if (kind === 5) {
    const html = next(3) ? pasted[next(pasted.length)] : payloads[next(payloads.length)];
    did(`paste ${html}`);
    await page.evaluate((html) => (window as unknown as { editor: Editor }).editor.view.pasteHTML(html, new Event("paste") as ClipboardEvent), html);
  } else if (kind === 6) {
    const at = next(1000);
    did(`click text ${at}`);
    await page.evaluate((at) => {
      const { editor } = window as unknown as { editor: Editor };
      const blocks = editor.view.dom.querySelectorAll("p, h1, h2, td, li, summary, pre");
      blocks[at % Math.max(1, blocks.length)]?.scrollIntoView({ block: "center" });
    }, at);
    const blocks = page.locator("#host .kolom-content").locator("p, h1, h2, summary, pre");
    const count = await blocks.count();
    if (count) await blocks.nth(at % count).click({ timeout: 700, clickCount: 1 + next(3) }).catch(() => did("(covered)"));
  } else {
    const buttons = page.locator('#host [role=toolbar] button:not([aria-disabled=true]):not([disabled]):visible');
    const count = await buttons.count();
    if (!count) return;
    const button = buttons.nth(next(count));
    const name = await button.getAttribute("aria-label", { timeout: 700 }).catch(() => null);
    if (!name || /^(Print|Save as)/.test(name)) return;
    did(`button ${name}`);
    await button.click({ timeout: 700 }).catch(() => did("(covered)"));
    const choices = page.locator(".kolom-popup button:visible, .kolom-popup [role=menuitem]:visible, .kolom-popup [role=option]:visible");
    const some = await choices.count();
    if (some && next(4)) {
      const choice = next(some);
      const field = page.locator(".kolom-popup input:visible").first();
      if ((await field.count()) && next(2)) await field.fill(["/x.png", "https://example.com", "javascript:hit()", "abc"][next(4)], { timeout: 700 }).catch(() => {});
      did(`choice ${choice}`);
      await choices.nth(choice).click({ timeout: 700 }).catch(() => did("(covered)"));
    } else if (some) await key("Escape");
  }
  // The file chooser and dialogs of the browser are not part of this.
  if (!next(3)) await page.locator("#host .kolom-content").focus({ timeout: 700 }).catch(() => {});
}

for (let seed = 1; seed <= Number(process.env.SEEDS ?? 4); seed++)
  test(`random clicking, typing and pasting breaks nothing (${seed})`, async ({ page }) => {
    test.setTimeout(150_000);
    if (seed % 2 === 0) await page.setViewportSize({ width: 375, height: 700 });
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.stack ?? error.message));
    page.on("filechooser", () => {});
    const hits = await start(page);
    await open(page, false);
    await page.locator("#host .kolom-content").click();
    const next = random(seed * 7919);
    const log: string[] = [];
    for (let i = 0; i < 90; i++) {
      await act(page, next, log);
      const { saved, again } = await check(page).catch((error) => {
        throw new Error(`${error}\n${log.slice(-12).join("\n")}`);
      });
      const recent = log.slice(-12).join("\n");
      expect(errors, recent).toEqual([]);
      expect(await strange(page, saved), recent).toEqual([]);
      expect(again, `changes when loaded again, after:\n${recent}`).toBe(saved);
      expect(hits, recent).toEqual([]);
    }
  });

test("undoing everything gives the first text back, and redoing the last", async ({ page }) => {
  await start(page);
  const wrong = await page.evaluate(([begin, pasted]) => {
    const { attack } = window as unknown as { attack: Tools };
    const wrong: string[] = [];
    const commands: [string, unknown?][] = [["toggleBold"], ["toggleBulletList"], ["toggleOrderedList"], ["toggleBlockquote"], ["toggleCodeBlock"], ["insertHorizontalRule"], ["toggleDetails"], ["setNote", "info"], ["indent"], ["insertTable", { rows: 2, columns: 2 }], ["addRowAfter"], ["deleteColumn"], ["deleteTable"], ["clearFormatting"], ["insertText", { text: "new" }], ["insertTableOfContents"], ["setAlign", "center"]];
    for (let seed = 1; seed <= 60; seed++) {
      let state = seed * 104729;
      const next = (max: number) => Math.floor(((state = (state * 1103515245 + 12345) % 2147483648) / 2147483648) * max);
      const editor = attack.make(begin);
      const first = editor.getHTML();
      const done: string[] = [];
      for (let i = 0; i < 12; i++) {
        const { state } = editor.view;
        const Selection = state.selection.constructor as unknown as { between?: (a: unknown, b: unknown) => typeof state.selection };
        const at = () => state.doc.resolve(next(state.doc.content.size + 1));
        if (Selection.between) editor.view.dispatch(state.tr.setSelection(Selection.between(at(), at())));
        if (next(3) === 0) {
          const html = pasted[next(pasted.length)];
          editor.view.pasteHTML(html, new Event("paste") as ClipboardEvent);
          done.push(`paste ${html}`);
        } else {
          const [name, value] = commands[next(commands.length)];
          if (editor.run(name, value)) done.push(name);
        }
      }
      const last = editor.getHTML();
      while (editor.run("undo"));
      if (editor.getHTML() !== first) wrong.push(`undo, seed ${seed}: ${done.join(", ")}\n${editor.getHTML()}`);
      while (editor.run("redo"));
      if (editor.getHTML() !== last) wrong.push(`redo, seed ${seed}: ${done.join(", ")}`);
      editor.destroy();
    }
    return wrong;
  }, [begin, pasted] as const);
  expect(wrong).toEqual([]);
});

test("rejecting tracked changes gives the first text back, and no accepted change is lost", async ({ page }) => {
  await start(page);
  const wrong = await page.evaluate((begin) => {
    const { attack } = window as unknown as { attack: Tools };
    const text = (html: string) => {
      const { body } = new DOMParser().parseFromString(html, "text/html");
      return body.textContent!.replace(/\s/g, "");
    };
    const wrong: string[] = [];
    for (let seed = 1; seed <= 80; seed++) {
      let state = seed * 15485863;
      const next = (max: number) => Math.floor(((state = (state * 1103515245 + 12345) % 2147483648) / 2147483648) * max);
      const tracked = attack.make(begin, {}, true);
      const done: string[] = [];
      for (let i = 0; i < 10; i++) {
        // An edit inside one line. Code cannot be marked, so it changes right away.
        const { state } = tracked.view;
        const places: number[] = [];
        state.doc.descendants((node, pos, parent) => void (node.isText && parent!.type.name !== "code_block" && places.push(pos, pos + node.nodeSize)));
        const from = places[next(places.length)];
        const $from = state.doc.resolve(from);
        const to = Math.min($from.end(), from + next(5));
        const isDeleting = next(2) === 0;
        const tr = isDeleting ? state.tr.delete(from, to) : state.tr.insertText(["new", "ক", " "][next(3)], from, to);
        tracked.view.dispatch(tr);
        done.push(`${isDeleting ? "delete" : "insert"} ${from}-${to}`);
      }
      const saved = tracked.getHTML();
      const accepted = attack.settleChanges(saved, "accept");
      const rejected = attack.settleChanges(saved, "reject");
      if (text(rejected) !== text(begin)) wrong.push(`reject, seed ${seed}: ${done.join(", ")}\n${saved}\n${rejected}`);
      if (/kolom-(ins|del)/.test(accepted + rejected)) wrong.push(`marks left, seed ${seed}`);
      if (/<(ins|del)/.test(accepted)) wrong.push(`elements left, seed ${seed}`);
      tracked.destroy();
    }
    return wrong.slice(0, 5);
  }, begin);
  expect(wrong).toEqual([]);
});

test("attacks cut up and mixed together do not work either", async ({ page }) => {
  test.setTimeout(120_000);
  const hits = await start(page);
  const next = random(20261225);
  const glue = ["", ">", '"', "'", "<", "</p>", "<p>", "<table><tr><td>", "<svg>", "<math>", "<!--", "-->", "<style>", "</style>", "<select>", "\0", "&#0;", "/", "<template>", '<div data-pm-slice="0 0 []">', "<pre>", "<li>"];
  const mixed = Array.from({ length: 1200 }, () => {
    const piece = () => {
      const whole = payloads[next(payloads.length)];
      const at = next(whole.length);
      return next(3) ? whole.slice(0, at) + glue[next(glue.length)] + whole.slice(at + next(3)) : whole;
    };
    return piece() + glue[next(glue.length)] + piece();
  });
  for (let i = 0; i < mixed.length; i += 100) {
    const results = await page.evaluate((batch) => {
      const { attack } = window as unknown as { attack: Tools };
      return batch.map((html, i) => {
        const saved = attack.through(["load", "paste", "own copy"][i % 3], html);
        return { html, saved, again: attack.through("load", saved) };
      });
    }, mixed.slice(i, i + 100));
    expect(await strange(page, results.map(({ saved }) => saved).join(""))).toEqual([]);
    for (const { html, saved, again } of results) expect(again.replaceAll("\t", " "), html).toBe(saved.replaceAll("\t", " "));
    await page.evaluate(async (all) => {
      for (const html of all) await (window as unknown as { attack: Tools }).attack.show(html);
    }, results.map(({ saved }) => saved));
    expect(hits).toEqual([]);
  }
});

test("closed editors leave nothing behind", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "only Chromium can count what is in memory");
  await start(page);
  const session = await page.context().newCDPSession(page);
  await session.send("Performance.enable");
  const count = async () => {
    await session.send("HeapProfiler.collectGarbage");
    const { metrics } = await session.send("Performance.getMetrics");
    const value = (name: string) => metrics.find((metric) => metric.name === name)!.value;
    return { nodes: value("Nodes"), listeners: value("JSEventListeners"), heap: value("JSHeapUsedSize") };
  };
  const use = () =>
    page.evaluate((begin) => {
      const { attack } = window as unknown as { attack: Tools };
      for (let i = 0; i < 40; i++) {
        const editor = attack.make(begin, { autosave: "leak" });
        editor.run("toggleBold");
        editor.openToolbarItem("table");
        editor.openLinkDialog();
        editor.destroy();
      }
      localStorage.clear();
    }, begin);
  await use();
  const before = await count();
  await use();
  await use();
  const after = await count();
  expect(await page.locator(".kolom-popup, .kolom-print-frame, #host > *").count()).toBe(0);
  expect(after.listeners - before.listeners).toBeLessThan(40);
  expect(after.nodes - before.nodes).toBeLessThan(400);
  expect(after.heap - before.heap).toBeLessThan(3_000_000);
});
