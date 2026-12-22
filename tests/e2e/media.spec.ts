import { expect, test, type Page } from "@playwright/test";
import { button, content, expectHTML, html, open } from "./helpers";

const figure = (rest = "", style = "") => `<figure${style}><img src="/picture.svg" alt=""${rest}></figure>`;
const image = (page: Page) => content(page).locator("figure img");
/** Waits until the picture is really there, so sizes mean something. */
const loaded = (page: Page) =>
  expect.poll(() => image(page).evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(400);
const file = (name: string, mimeType = "image/png") => ({ name, mimeType, buffer: Buffer.from("x") });

test.beforeEach(({ page }) => page.route(/youtube|vimeo/, (route) => route.fulfill({ contentType: "text/html", body: "video" })));

async function drag(page: Page, side: "left" | "right", by: number) {
  const box = (await content(page).locator(`.kolom-resize[data-side=${side}]`).boundingBox())!;
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + by / 2, y, { steps: 3 });
  await page.mouse.move(x + by, y, { steps: 3 });
  await page.mouse.up();
}
/** Drops or pastes a file the way a browser reports it. Returns whether the browser's own action was stopped. */
const send = (page: Page, type: "drop" | "paste" | "dragover", mime = "image/png", markup = "", target = content(page)) =>
  target.evaluate((element, [type, mime, markup]) => {
    const data = new DataTransfer();
    data.items.add(new File(["x"], "new.png", { type: mime }));
    if (markup) data.setData("text/html", markup);
    const { left, top } = element.getBoundingClientRect();
    const event = type !== "paste"
      ? new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: data, clientX: left + 20, clientY: top + 20 })
      : new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: data });
    // Firefox leaves the data out of events made by a script.
    if (type === "paste") Object.defineProperty(event, "clipboardData", { value: data });
    return !element.dispatchEvent(event);
  }, [type, mime, markup]);

test("an image is added by URL, then edited from a double-click", async ({ page }) => {
  await open(page, "media");
  await content(page).click();
  await button(page, "Image").click();
  await expect(page.getByRole("button", { name: "Upload from device" })).toHaveCount(0);
  await page.getByLabel("Image URL").fill("javascript:alert(1)");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alert")).toHaveText(/valid web address/);
  await page.getByLabel("Image URL").fill("/picture.svg");
  await page.keyboard.press("Enter");
  await expectHTML(page, `${figure()}<p></p>`);
  await page.keyboard.type("after");
  await expectHTML(page, `${figure()}<p>after</p>`);

  await image(page).dblclick();
  await page.getByLabel("Description for screen readers").fill("Blue");
  await page.getByLabel("Caption").fill("A caption");
  await page.getByLabel(/^Width/).fill("wide");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alert")).toHaveText(/width/);
  await page.getByLabel(/^Width/).fill("50%");
  await page.keyboard.press("Enter");
  await expectHTML(page,
    '<figure><img src="/picture.svg" alt="Blue" width="50%"><figcaption>A caption</figcaption></figure><p>after</p>');
});

test("dragging a handle resizes, and one undo brings the size back", async ({ page }) => {
  const start = `<p>a</p>${figure(' width="200"')}`;
  await open(page, "media", start);
  await loaded(page);
  await image(page).click();
  await drag(page, "right", 60);
  await expectHTML(page, `<p>a</p>${figure(' width="260"')}`);
  await drag(page, "left", 40);
  await expectHTML(page, `<p>a</p>${figure(' width="220"')}`);
  await drag(page, "right", 5000);
  const widest = Number(/width="(\d+)"/.exec((await html(page).textContent())!)![1]);
  expect(widest).toBeLessThan((await content(page).boundingBox())!.width);
  await page.keyboard.press("ControlOrMeta+z");
  await expect(html(page)).not.toContainText(`width="${widest}"`);
});

test("the align button moves an image, also with a CSS reset", async ({ page }) => {
  await open(page, "media", figure(' width="200"'), "&reset=1");
  await loaded(page);
  await image(page).click();
  await button(page, "Align").click();
  await page.getByRole("option", { name: "Center" }).click();
  await expectHTML(page, figure(' width="200"', ' style="text-align: center;"'));
  const [inner, outer] = [(await image(page).boundingBox())!, (await content(page).boundingBox())!];
  expect(Math.abs(inner.x + inner.width / 2 - outer.x - outer.width / 2)).toBeLessThan(3);
  await drag(page, "right", 30);
  await expectHTML(page, figure(' width="260"', ' style="text-align: center;"'));
});

test("uploading from the dialog shows a placeholder and keeps typed text", async ({ page }) => {
  await open(page, "media", "", "&upload=ok&slow=1");
  await content(page).click();
  await button(page, "Image").click();
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Upload from device" }).click();
  await (await chooser).setFiles([file("one"), file("two")]);
  await expect(page.locator(".kolom-uploading")).toHaveCount(2);
  await page.keyboard.type("hello", { delay: 20 });
  await expect(page.locator(".kolom-uploading")).toHaveCount(0);
  await page.keyboard.type(" world", { delay: 20 });
  await expect(html(page)).toContainText("hello world");
  await expect(html(page)).toHaveText(/\?one".*\?two"/);
});

test("typing goes on after an upload replaces the empty line the cursor was on", async ({ page }) => {
  await open(page, "media", "", "&upload=ok");
  await content(page).click();
  await page.waitForTimeout(300);
  expect(await send(page, "paste")).toBe(true);
  await expect(image(page)).toHaveCount(1);
  await page.keyboard.type("next");
  await expectHTML(page, '<figure><img src="/picture.svg?new.png" alt=""></figure><p>next</p>');
});

test("a refused upload is removed and reported", async ({ page }) => {
  await open(page, "media", "<p>a</p>", "&upload=fail");
  expect(await send(page, "drop")).toBe(true);
  await expect(page.locator(".kolom-uploading")).toHaveCount(1);
  await expect(page.getByTestId("error")).toHaveText("refused");
  await expect(page.locator(".kolom-uploading")).toHaveCount(0);
  await expectHTML(page, "<p>a</p>");
});

test("dropping a file never makes the browser open it", async ({ page }) => {
  await open(page, "media", "<p>a</p>");
  expect(await send(page, "drop")).toBe(true);
  expect(await send(page, "drop", "application/pdf")).toBe(true);
  expect(await send(page, "drop", "image/png", "", page.locator(".kolom-toolbar"))).toBe(true);
  expect(await send(page, "dragover", "image/png", "", page.locator(".kolom-toolbar"))).toBe(true);
  await expectHTML(page, "<p>a</p>");
  await open(page, "media", "<p>a</p>", "&readonly=1&upload=ok");
  expect(await send(page, "dragover")).toBe(true);
  expect(await send(page, "drop")).toBe(true);
  await page.waitForTimeout(600);
  await expectHTML(page, "<p>a</p>");
});

test("text copied from Word wins over the picture that comes with it", async ({ page }) => {
  await open(page, "media", "", "&upload=ok");
  await content(page).click();
  await send(page, "paste", "image/png", "<p>From Word</p>");
  await page.waitForTimeout(600);
  await expectHTML(page, "<p>From Word</p>");
});

test("an image can be dragged to another place", async ({ page, browserName }) => {
  test.skip(browserName === "webkit", "Playwright does not simulate this drag in WebKit on Windows");
  await open(page, "media", `${figure(' width="100"')}<p>one</p><p>two</p>`);
  await image(page).dragTo(content(page).getByText("two"), { targetPosition: { x: 2, y: 22 } });
  await expect(html(page)).toHaveText(`<p>one</p>${figure(' width="100"')}<p>two</p>`);
});

test("a video is added, selected by a click, and playable when read-only", async ({ page }) => {
  await open(page, "media");
  await content(page).click();
  await button(page, "Video").click();
  await page.getByLabel("YouTube or Vimeo link").fill("https://example.com/v");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alert")).toHaveText(/YouTube or Vimeo/);
  await page.getByLabel("YouTube or Vimeo link").fill("https://youtu.be/dQw4w9WgXcQ");
  await page.keyboard.press("Enter");
  await expect(html(page)).toContainText('src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"');
  const frame = content(page).locator("iframe");
  const box = (await frame.boundingBox())!;
  expect(box.width / box.height).toBeCloseTo(16 / 9, 1);
  await page.mouse.click(box.x + 100, box.y + 100);
  await expect(button(page, "Video")).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Delete");
  await expect(frame).toHaveCount(0);

  await open(page, "media", '<iframe src="https://youtu.be/dQw4w9WgXcQ"></iframe>', "&readonly=1");
  await expect(frame).toHaveCSS("pointer-events", "auto");
});

test("a read-only image has no handles", async ({ page }) => {
  await open(page, "media", figure(), "&readonly=1");
  await image(page).click();
  await expect(content(page).locator(".kolom-resize").first()).toBeHidden();
});

test("an image dropped on the toolbar by mistake is still added", async ({ page }) => {
  await open(page, "media", "<p>a</p>", "&upload=ok");
  await send(page, "drop", "image/png", "", page.locator(".kolom-toolbar"));
  await expect(image(page)).toHaveCount(1);
});

test("the first click selects an image at the top of a document", async ({ page }) => {
  await open(page, "media", `${figure(' width="200"')}<p>text</p>`);
  await loaded(page);
  await image(page).click();
  await expect(content(page).locator(".kolom-resize").first()).toBeVisible();
});

test("a percentage means the same size while editing as on the page", async ({ page }) => {
  await open(page, "media", figure(' width="50%"'));
  await loaded(page);
  const line = await content(page).locator("figure").evaluate((e) => e.clientWidth);
  const size = async () => (await image(page).boundingBox())!;
  expect((await size()).width).toBeCloseTo(line / 2, 0);
  await image(page).click();
  const [handle, box] = [(await content(page).locator(".kolom-resize[data-side=right]").boundingBox())!, await size()];
  expect(Math.abs(handle.x + handle.width / 2 - box.x - box.width)).toBeLessThan(3);
  await drag(page, "right", -50);
  expect((await size()).width).toBeCloseTo(line / 2 - 50, -1);
  await expect(html(page)).toHaveText(/width="\d+"/);
});
