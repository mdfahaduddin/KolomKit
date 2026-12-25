import { expect, test, type Page } from "@playwright/test";
import { content, expectHTML, open } from "./helpers";

const handle = (page: Page) => page.locator(".kolom-drag");
async function drag(page: Page, from: string, to: string, half: "top" | "bottom") {
  const box = (await content(page).getByText(from, { exact: true }).boundingBox())!;
  await page.mouse.move(box.x + 5, box.y + box.height / 2);
  await expect(handle(page)).toBeVisible();
  const grip = (await handle(page).boundingBox())!;
  await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
  await page.mouse.down();
  const target = (await content(page).getByText(to, { exact: true }).boundingBox())!;
  await page.mouse.move(target.x + 20, target.y + (half === "top" ? 2 : target.height - 2), { steps: 5 });
  await expect(page.locator(".kolom-drop-line")).toBeVisible();
}

test("a paragraph is dragged to another place", async ({ page }) => {
  await open(page, "toolbar", "<p>one</p><p>two</p><p>three</p>");
  await drag(page, "three", "one", "top");
  await page.mouse.up();
  await expectHTML(page, "<p>three</p><p>one</p><p>two</p>");
  await expect(page.locator(".kolom-drop-line")).toHaveCount(0);
  await drag(page, "three", "two", "bottom");
  await page.mouse.up();
  await expectHTML(page, "<p>one</p><p>two</p><p>three</p>");
  await page.keyboard.press("ControlOrMeta+z");
  await expectHTML(page, "<p>three</p><p>one</p><p>two</p>");
});

test("tables, lists, lines and images are dragged whole", async ({ page }) => {
  const blocks = ["<table><tbody><tr><td><p>cell</p></td></tr></tbody></table>", "<ul><li><p>item</p></li></ul>", "<hr>",
    '<figure><img src="/picture.svg" alt=""></figure>', "<p>end</p>"];
  await open(page, "toolbar", blocks.join(""));
  await drag(page, "cell", "end", "bottom");
  await page.mouse.up();
  await expect(content(page).locator("> *").last()).toContainText("cell");
  await drag(page, "item", "end", "bottom");
  await page.mouse.up();
  await expect(content(page).locator("> *").nth(3)).toContainText("item");
  for (const tag of ["hr", "img"]) {
    const box = (await content(page).locator(tag).boundingBox())!;
    await page.mouse.move(box.x + 5, box.y + box.height / 2);
    await expect(handle(page)).toBeVisible();
    const grip = (await handle(page).boundingBox())!;
    expect(Math.abs(grip.y - box.y)).toBeLessThan(30);
  }
});

test("Escape cancels, and a click only selects the block", async ({ page }) => {
  const html = "<p>one</p><p>two</p>";
  await open(page, "toolbar", html);
  await drag(page, "two", "one", "top");
  await page.keyboard.press("Escape");
  await expect(page.locator(".kolom-drop-line")).toHaveCount(0);
  await page.mouse.up();
  await expect(content(page)).toHaveText("onetwo");
  const box = (await content(page).getByText("one").boundingBox())!;
  await page.mouse.move(box.x + 5, box.y + 5);
  await handle(page).click();
  await page.keyboard.press("Delete");
  await expectHTML(page, "<p>two</p>");
});

test("dragging to the edge scrolls", async ({ page }) => {
  await open(page, "scroll", `<p>first</p>${"<p>more</p>".repeat(30)}<p>last</p>`);
  const box = (await content(page).getByText("first").boundingBox())!;
  await page.mouse.move(box.x + 5, box.y + 5);
  const grip = (await handle(page).boundingBox())!;
  await page.mouse.move(grip.x + 5, grip.y + 5);
  await page.mouse.down();
  const area = (await content(page).boundingBox())!;
  await page.mouse.move(area.x + 30, area.y + area.height - 4, { steps: 4 });
  await expect(content(page).getByText("last")).toBeInViewport({ timeout: 10000 });
  await page.waitForTimeout(300);
  await page.mouse.up();
  await expect(content(page).locator("> *").last()).toHaveText("first");
});

test("no handle when switched off, read-only, or with one block", async ({ page }) => {
  for (const [html, query] of [["<p>one</p><p>two</p>", "&drag=false"], ["<p>one</p><p>two</p>", "&readonly"], ["<p>one</p>", ""]]) {
    await open(page, "toolbar", html, query);
    await content(page).getByText("one").hover();
    await page.waitForTimeout(100);
    await expect(handle(page)).toBeHidden();
  }
});

test("the handle does not make the page scroll sideways or move the text", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await open(page, "toolbar", "<p>one</p><p>two</p>");
  const before = await content(page).getByText("one").boundingBox();
  await content(page).getByText("one").hover();
  await expect(handle(page)).toBeVisible();
  expect(await content(page).getByText("one").boundingBox()).toEqual(before);
  const [grip, text] = [(await handle(page).boundingBox())!, before!];
  expect(grip.x + grip.width).toBeLessThanOrEqual(text.x + 0.5);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test.describe("on a phone", () => {
  test.use({ hasTouch: true });
  test("a tap on a block shows its handle", async ({ page, browserName }) => {
    test.skip(browserName === "firefox", "no touch here");
    await open(page, "toolbar", "<p>one</p><p>two</p>");
    await content(page).getByText("two").tap();
    await expect(handle(page)).toBeVisible();
    const [grip, text] = [(await handle(page).boundingBox())!, (await content(page).getByText("two").boundingBox())!];
    expect(Math.abs(grip.y - text.y)).toBeLessThan(12);
  });
});
