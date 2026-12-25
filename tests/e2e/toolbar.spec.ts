import { expect, test } from "@playwright/test";
import { button, content, expectHTML, open, selectText } from "./helpers";

test("bold button keeps the selection and formats it", async ({ page }) => {
  await open(page, "toolbar", "<p>one two</p>");
  await selectText(page, "two");
  await button(page, "Bold").click();
  await expectHTML(page, "<p>one <strong>two</strong></p>");
  expect(await page.evaluate(() => String(getSelection()))).toBe("two");
  await expect(content(page)).toBeFocused();
});

test("button state follows the cursor", async ({ page }) => {
  await open(page, "toolbar", "<p>one <strong>two</strong></p>");
  await selectText(page, "two");
  await expect(button(page, "Bold")).toHaveAttribute("aria-pressed", "true");
  await selectText(page, "one");
  await expect(button(page, "Bold")).toHaveAttribute("aria-pressed", "false");
});

test("no button submits the host form", async ({ page }) => {
  await open(page, "form", "<p>one two</p>");
  await selectText(page, "two");
  const buttons = page.locator(".kolom-toolbar button");
  for (let i = 0; i < (await buttons.count()); i++) {
    // Printing opens the browser's print dialog, which headless Firefox never closes. print.spec.ts tests it.
    if ((await buttons.nth(i).getAttribute("aria-label"))?.startsWith("Print")) {
      await expect(buttons.nth(i)).toHaveAttribute("type", "button");
      continue;
    }
    if (await buttons.nth(i).isEnabled()) await buttons.nth(i).click();
    await page.keyboard.press("Escape");
  }
  await expect(page.getByTestId("submits")).toHaveText("0");
  await page.locator("#submit").click();
  await expect(page.getByTestId("submits")).toHaveText("1");
});

test("editor fields are not part of the host form", async ({ page }) => {
  await open(page, "form", "<p>one two</p>");
  await selectText(page, "two");
  await button(page, "Link").click();
  await page.getByLabel("URL").fill("https://a.b");
  expect(await page.evaluate(() => document.forms[0].elements.length)).toBeLessThan(60);
  await page.getByLabel("URL").press("Enter");
  await expectHTML(page, '<p>one <a href="https://a.b">two</a></p>');
  await expect(page.getByTestId("submits")).toHaveText("0");
  await expect(page.getByTestId("formchanges")).toHaveText("0");
});

test("one tab stop; arrow keys, Home and End move; disabled items are skipped", async ({ page }) => {
  await open(page, "toolbar", "<p>a</p>");
  await expect(page.locator('.kolom-toolbar button[tabindex="0"]')).toHaveCount(1);
  await page.locator('.kolom-toolbar button[tabindex="0"]').focus();
  // Undo and redo are disabled, so the first stop is the block type.
  await expect(button(page, "Block type")).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(button(page, "Font")).toBeFocused();
  await page.keyboard.press("End");
  await expect(button(page, "Keyboard shortcuts")).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(button(page, "Block type")).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await expect(button(page, "Keyboard shortcuts")).toBeFocused();
  await page.keyboard.press("Home");
  await expect(button(page, "Block type")).toBeFocused();
  await expect(page.locator('.kolom-toolbar button[tabindex="0"]')).toHaveCount(1);
});

test("Alt+F10 goes from the text to the toolbar", async ({ page }) => {
  await open(page, "toolbar", "<p>a</p>");
  await content(page).click();
  await page.keyboard.press("Alt+F10");
  await expect(button(page, "Block type")).toBeFocused();
});

test("every button has a name and a tooltip with its shortcut", async ({ page, browserName }) => {
  await open(page, "toolbar");
  for (const b of await page.locator(".kolom-toolbar button").all()) expect(await b.getAttribute("aria-label")).toBeTruthy();
  const mac = await page.evaluate(() => /Mac/.test(navigator.platform));
  test.info().annotations.push({ type: "browser", description: browserName });
  await expect(button(page, "Bold")).toHaveAttribute("title", mac ? "Bold (⌘B)" : "Bold (Ctrl+B)");
});

test("toolbar can be hidden, reordered and translated", async ({ page }) => {
  await open(page, "toolbar", "", "&toolbar=false");
  await expect(page.locator(".kolom-toolbar")).toHaveCount(0);
  await open(page, "toolbar", "", "&toolbar=italic,|,bold&bold=মোটা");
  expect(await page.locator(".kolom-toolbar button").evaluateAll((all) => all.map((b) => b.getAttribute("aria-label")))).toEqual(
    ["Italic", "মোটা"]);
});

test("read only disables editing buttons", async ({ page }) => {
  await open(page, "toolbar", "<p>a</p>", "&readonly=1");
  await expect(button(page, "Bold")).toBeDisabled();
  await expect(button(page, "Link")).toBeDisabled();
});

test("wraps with no horizontal scroll at 320px", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await open(page, "toolbar", "<p>a</p>");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  const box = await button(page, "Superscript").boundingBox();
  expect(box!.x + box!.width).toBeLessThanOrEqual(320);
});

test("typing with a button focused does not change the text", async ({ page }) => {
  await open(page, "toolbar", "<p>one two</p>");
  await selectText(page, "two");
  await button(page, "Bold").focus();
  await page.keyboard.type("xyz");
  await expect(content(page)).toHaveText("one two");
});
