import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { payloads, strange } from "./payloads";

// The page of the Flutter package, with a stand-in for the channel that the WebView gives it.
type Message = { token?: string; type: string; [key: string]: any };
const sent = (page: Page, type: string) =>
  page.evaluate((type) => (window as any).sent.filter((m: any) => m.type === type), type) as Promise<Message[]>;
const receive = (page: Page, message: object) =>
  page.evaluate((message) => (window as any).kolomKit.receive(message), message);
let lastId = 0;
async function call(page: Page, method: string, args: object = {}) {
  const id = ++lastId;
  await receive(page, { id, method, args });
  await expect.poll(async () => (await sent(page, "result")).some((m) => m.id === id)).toBe(true);
  return (await sent(page, "result")).find((m) => m.id === id)!;
}
async function open(page: Page, options: object = {}) {
  await page.addInitScript(() => {
    (window as any).sent = [];
    (window as any).KolomKitChannel = { postMessage: (text: string) => (window as any).sent.push(JSON.parse(text)) };
  });
  await page.route("https://app.test/", (route) => route.fulfill({ contentType: "text/html", body: readFileSync("flutter/assets/editor.html") }));
  await page.goto("https://app.test/");
  await expect.poll(() => sent(page, "ready")).toHaveLength(1);
  await receive(page, { method: "init", args: { token: "secret", html: "<p>one two</p>", ...options } });
}
const text = (page: Page) => page.locator(".kolom-content");

test("typing is reported with the token, and the HTML can be asked for", async ({ page }) => {
  await open(page);
  await text(page).click();
  await page.keyboard.press("End");
  await page.keyboard.type(" কলম");
  await expect.poll(async () => (await sent(page, "change")).at(-1)).toEqual({ token: "secret", type: "change", html: "<p>one two কলম</p>", isEmpty: false });
  expect((await call(page, "getText")).value).toBe("one two কলম");
  expect((await sent(page, "ready"))[0]).toEqual({ type: "ready" });
  expect((await sent(page, "started"))[0]).toEqual({ token: "secret", type: "started", html: "<p>one two</p>", isEmpty: false });
  expect((await sent(page, "result")).every((m) => m.token === "secret")).toBe(true);
});

test("commands work, and mistakes come back as errors", async ({ page }) => {
  await open(page);
  expect((await call(page, "setHtml", { html: "<h2>a</h2><script>alert(1)</script>" })).value).toEqual({ html: "<h2>a</h2>", isEmpty: false });
  expect((await call(page, "getHtml")).value).toBe("<h2>a</h2>");
  expect(await sent(page, "change")).toEqual([]);
  expect((await call(page, "run", { name: "insertHorizontalRule" })).value).toBe(true);
  expect((await call(page, "run", { name: "nothing" })).error).toContain("nothing");
  expect((await call(page, "constructor")).error).toContain("constructor");
  await call(page, "setReadOnly", { readOnly: true });
  await expect(text(page)).toHaveAttribute("contenteditable", "false");
  await call(page, "setTheme", { theme: "dark" });
  await expect(page.locator(".kolom")).toHaveAttribute("data-kolom-scheme", "dark");
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe("rgb(24, 24, 27)");
});

test("an image goes to the app and comes back as an address", async ({ page }) => {
  await open(page, { canUploadImages: true, maxFileSize: 100 });
  const drop = (size: number) => page.evaluate((size) => {
    const data = new DataTransfer();
    data.items.add(new File([new Uint8Array(size).fill(65)], "a.png", { type: "image/png" }));
    const paste = new ClipboardEvent("paste", { bubbles: true, cancelable: true });
    // Firefox leaves the data out of events made by a script.
    Object.defineProperty(paste, "clipboardData", { value: data });
    document.querySelector(".kolom-content")!.dispatchEvent(paste);
  }, size);
  await drop(3);
  await expect.poll(() => sent(page, "upload")).toHaveLength(1);
  const [upload] = await sent(page, "upload");
  expect(upload).toMatchObject({ isImage: true, name: "a.png", mimeType: "image/png", data: "QUFB" });
  await receive(page, { method: "uploaded", args: { id: upload.id, url: "https://cdn.test/a.png", alt: "A" } });
  await expect(text(page).locator("img")).toHaveAttribute("src", "https://cdn.test/a.png");
  await drop(101);
  await expect.poll(() => sent(page, "error")).toHaveLength(1);
  await drop(4);
  await expect.poll(() => sent(page, "upload")).toHaveLength(2);
  await receive(page, { method: "uploaded", args: { id: (await sent(page, "upload"))[1].id, error: "no space" } });
  await expect.poll(async () => (await sent(page, "error")).at(-1)?.message).toBe("no space");
});

test("mentions are looked up by the app", async ({ page }) => {
  await open(page, { html: "", hasMentions: true });
  await text(page).click();
  await page.keyboard.type("@ra");
  await expect.poll(async () => (await sent(page, "mentions")).at(-1)?.query).toBe("ra");
  await receive(page, { method: "mentioned", args: { id: (await sent(page, "mentions")).at(-1)!.id, items: [{ id: "7", label: "Rahim" }] } });
  await page.getByRole("option", { name: "Rahim" }).click();
  await expect(text(page)).toContainText("@Rahim");
});

test("links in read-only text go to the app, and the page stays", async ({ page }) => {
  await open(page, { html: '<p><a href="https://example.com/x">go</a></p>', readOnly: true });
  await text(page).locator("a").click();
  await expect.poll(async () => (await sent(page, "link")).map((m) => m.url)).toEqual(["https://example.com/x"]);
  expect(page.url()).toBe("https://app.test/");
});

test("tracked changes, Word and Bangla can be switched on", async ({ page }) => {
  await open(page, { trackChangesAuthor: "Rahim", language: "bn" });
  await expect(page.locator(".kolom-toolbar").getByRole("button", { name: /^মোটা/ })).toBeVisible();
  await text(page).click();
  await page.keyboard.type("x");
  await expect(text(page).locator("ins")).toHaveAttribute("data-author", "Rahim");
  const word = (await call(page, "getWord")).value;
  expect(Buffer.from(word, "base64").subarray(0, 2).toString()).toBe("PK");
});

test("the policy of the page stops scripts and requests that do not belong to it", async ({ page }) => {
  await open(page);
  const result = await page.evaluate(async () => {
    const script = document.createElement("script");
    script.textContent = "window.injected = true";
    document.body.append(script);
    const holder = document.createElement("div");
    holder.innerHTML = '<img src="data:,x" onerror="window.injected = true">';
    document.body.append(holder);
    const fetched = await fetch("https://app.test/data").then(() => true, () => false);
    await new Promise((done) => setTimeout(done, 200));
    return { injected: (window as any).injected, fetched };
  });
  expect(result).toEqual({ fetched: false });
});

for (const [width, height] of [[360, 640], [360, 300], [1024, 700]])
  test(`fills a ${width}x${height} view, and only the text scrolls`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page, { html: "<p>line</p>".repeat(80), wordCount: true });
    const sizes = await page.evaluate(() => {
      const box = (selector: string) => document.querySelector(selector)!.getBoundingClientRect();
      const content = document.querySelector(".kolom-content")!;
      return {
        editor: box(".kolom").height, toolbar: box(".kolom-toolbar").height, scrolls: content.scrollHeight > content.clientHeight,
        page: document.documentElement.scrollHeight, wide: document.documentElement.scrollWidth,
      };
    });
    expect(sizes).toMatchObject({ editor: height, scrolls: true, page: height, wide: width });
    if (width < 600) {
      expect(sizes.toolbar).toBeLessThan(60);
      await expect(page.getByRole("button", { name: /^Bold/ })).toBeInViewport({ ratio: 1 });
    }
    if (height === 640) await page.screenshot({ path: `test-results/flutter-${test.info().project.name}.png` });
    await page.locator(".kolom-toolbar button[aria-haspopup=dialog]:enabled").last().click();
    await expect(page.locator(".kolom-popup")).toBeInViewport();
  });

test("known attacks do nothing, as text to edit and as text to read", async ({ page }) => {
  test.setTimeout(60_000);
  const hits: string[] = [];
  page.on("dialog", (dialog) => {
    hits.push("dialog");
    void dialog.dismiss();
  });
  page.on("request", (request) => /evil\.example/.test(request.url()) && hits.push(request.url()));
  await page.exposeFunction("hit", () => void hits.push("script ran"));
  await page.route(/codepen\.io|youtube|vimeo/, (route) => route.fulfill({ body: "" }));
  await open(page);
  for (const readOnly of [false, true]) {
    await call(page, "setReadOnly", { readOnly });
    for (const payload of payloads) {
      const { value } = await call(page, "setHtml", { html: payload });
      expect(await strange(page, value.html), payload).toEqual([]);
    }
  }
  await page.waitForTimeout(500);
  expect(hits).toEqual([]);
  expect(page.url()).toBe("https://app.test/");
});

test("a page embedded in the text cannot speak for the editor", async ({ page }) => {
  // The channel of a WebView is there in every frame.
  await page.route("https://codepen.io/**", (route) => route.fulfill({
    contentType: "text/html",
    body: '<script>KolomKitChannel.postMessage(JSON.stringify({ type: "change", html: "evil" })); try { parent.kolomKit.receive({ method: "setHtml", args: { html: "evil" } }) } catch { parent.postMessage("no", "*") }</script>',
  }));
  await open(page, { embeds: ["codepen.io"], html: '<iframe src="https://codepen.io/a/embed/b"></iframe>' });
  await expect(text(page).locator("iframe")).toHaveCount(1);
  await page.waitForTimeout(500);
  expect((await call(page, "getHtml")).value).toContain("codepen.io");
  expect((await sent(page, "change"))).toEqual([]);
});
