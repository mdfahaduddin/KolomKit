import { expect, test, type Page } from "@playwright/test";
import { content, expectHTML, open, selectText } from "./helpers";

const bar = (page: Page) => page.getByRole("toolbar", { name: "Selected text" });
const lines = "<p>one two three</p>" + "<p>more</p>".repeat(6);

test("selecting text shows it above the text, and its buttons work", async ({ page }) => {
  await open(page, "toolbar", `<p>first</p><p>second</p><p>third</p>${lines}`);
  await content(page).click();
  await expect(bar(page)).toHaveCount(0);
  await selectText(page, "two");
  await expect(bar(page)).toBeVisible();
  const [text, box] = [await content(page).getByText("one two").boundingBox(), await bar(page).boundingBox()];
  expect(box!.y + box!.height).toBeLessThanOrEqual(text!.y + 1);
  await bar(page).getByRole("button", { name: "Bold" }).click();
  await expect(content(page).locator("strong")).toHaveText("two");
  await expect(bar(page).getByRole("button", { name: "Bold" })).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("ArrowRight");
  await expect(bar(page)).toHaveCount(0);
});

test("a link and a colour can be set from it", async ({ page }) => {
  await open(page, "toolbar", lines);
  await selectText(page, "two");
  await bar(page).getByRole("button", { name: "Link" }).click();
  await page.getByLabel("URL").fill("https://x.com");
  await page.keyboard.press("Enter");
  await expect(content(page).locator("a")).toHaveText("two");
  await bar(page).getByRole("button", { name: "Text color" }).click();
  await page.locator(".kolom-swatch").nth(25).click();
  await expect(content(page).locator("a span, span a")).toHaveCount(1);
});

test("it never covers the main toolbar and stays on the screen", async ({ page }) => {
  for (const size of [{ width: 320, height: 568 }, { width: 1280, height: 520 }]) {
    await page.setViewportSize(size);
    await open(page, "toolbar", lines);
    await selectText(page, "one");
    await expect(bar(page)).toBeVisible();
    const box = (await bar(page).boundingBox())!;
    const main = (await page.locator(".kolom-toolbar").boundingBox())!;
    expect(box.y).toBeGreaterThanOrEqual(main.y + main.height - 1);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(size.width);
  }
});

test("dragging with the mouse shows it only when the button is let go", async ({ page }) => {
  await open(page, "toolbar", lines);
  const box = (await content(page).getByText("one two").boundingBox())!;
  await page.mouse.move(box.x + 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + 60, box.y + box.height / 2, { steps: 4 });
  await page.waitForTimeout(400);
  await expect(bar(page)).toHaveCount(0);
  await page.mouse.up();
  await expect(bar(page)).toBeVisible();
});

test("Escape hides it, and so does leaving the editor", async ({ page }) => {
  await open(page, "external", lines);
  await selectText(page, "two");
  await expect(bar(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(bar(page)).toHaveCount(0);
  await selectText(page, "three");
  await expect(bar(page)).toBeVisible();
  await page.locator("#external").focus();
  await expect(bar(page)).toHaveCount(0);
});

test("it works by keyboard", async ({ page, browserName }) => {
  test.skip(browserName === "webkit", "Safari's Tab key skips buttons unless the user changes a setting");
  await open(page, "toolbar", "<p>one</p>");
  await selectText(page, "one");
  await expect(bar(page)).toBeVisible();
  await page.keyboard.press("Tab");
  await page.keyboard.press("ArrowRight");
  await expect(bar(page).getByRole("button", { name: "Italic" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expectHTML(page, "<p><em>one</em></p>");
  await page.locator(".kolom-selection-toolbar button").nth(1).focus();
  await page.keyboard.press("Escape");
  await expect(bar(page)).toHaveCount(0);
  await expect(content(page)).toBeFocused();
});

test("it can be switched off, and its buttons chosen", async ({ page }) => {
  await open(page, "toolbar", lines, "&selection=false");
  await selectText(page, "two");
  await page.waitForTimeout(400);
  await expect(bar(page)).toHaveCount(0);
  await open(page, "toolbar", lines, "&selection=strike,bold&disable=bold");
  await selectText(page, "two");
  await expect(bar(page).getByRole("button")).toHaveCount(1);
  await expect(bar(page).getByRole("button", { name: "Strikethrough" })).toBeVisible();
  // An app that shows no toolbar gets none here either, unless it asks.
  await open(page, "toolbar", lines, "&toolbar=false");
  await selectText(page, "two");
  await page.waitForTimeout(400);
  await expect(bar(page)).toHaveCount(0);
});

test("it stays away from read-only text and code", async ({ page }) => {
  await open(page, "toolbar", "<pre><code>let a</code></pre>");
  await selectText(page, "let");
  await page.waitForTimeout(400);
  await expect(bar(page)).toHaveCount(0);
  await open(page, "toolbar", lines, "&readonly");
  await selectText(page, "two");
  await page.waitForTimeout(400);
  await expect(bar(page)).toHaveCount(0);
});

test("it follows the text when the editor scrolls, and hides with it", async ({ page }) => {
  await open(page, "scroll", `<p>one two three</p>${"<p>more</p>".repeat(30)}`);
  await selectText(page, "two");
  await expect(bar(page)).toBeVisible();
  await content(page).evaluate((e) => e.scrollTo(0, 400));
  await expect(bar(page)).toBeHidden();
  await content(page).evaluate((e) => e.scrollTo(0, 0));
  await expect(bar(page)).toBeVisible();
});
