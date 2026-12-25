import { expect, test } from "@playwright/test";
import { button, content, expectHTML, open, selectText } from "./helpers";

for (const [name, option, html, shown] of [
  ["Block type", "Heading 2", "<h2>one two</h2>", "Heading 2"],
  ["Font", "Georgia", '<p>one <span style="font-family: Georgia;">two</span></p>', "Georgia"],
  ["Font size", "24", '<p>one <span style="font-size: 24px;">two</span></p>', "24"],
])
  test(`${name} applies and shows the current value`, async ({ page }) => {
    await open(page, "toolbar", "<p>one two</p>");
    await selectText(page, "two");
    await button(page, name).click();
    await page.getByRole("option", { name: option, exact: true }).click();
    await expectHTML(page, html);
    await expect(button(page, name)).toHaveText(shown);
    await button(page, name).click();
    await expect(page.getByRole("option", { name: option, exact: true })).toHaveAttribute("aria-selected", "true");
  });

for (const [name, option, style] of [["Align", "Center", "text-align: center;"], ["Line height", "1.5", "line-height: 1.5;"]])
  test(`${name} applies; Default removes`, async ({ page }) => {
    await open(page, "toolbar", "<p>a</p>");
    await content(page).click();
    await button(page, name).click();
    await page.getByRole("option", { name: option, exact: true }).click();
    await expectHTML(page, `<p style="${style}">a</p>`);
    await button(page, name).click();
    await page.getByRole("option", { name: "Default" }).click();
    await expectHTML(page, "<p>a</p>");
  });

test("colour swatch and custom colour apply; Default removes", async ({ page }) => {
  await open(page, "toolbar", "<p>one two</p>");
  await selectText(page, "two");
  await button(page, "Text color").click();
  await expect(page.locator(".kolom-popup .kolom-swatch")).toHaveCount(40);
  await page.locator(".kolom-swatch").first().click();
  await expectHTML(page, '<p>one <span style="color: rgb(0, 0, 0);">two</span></p>');
  await button(page, "Text color").click();
  await expect(page.locator(".kolom-swatch").first()).toHaveAttribute("aria-pressed", "true");
  await page.getByLabel("Custom color").evaluate((input: HTMLInputElement) => {
    input.value = "#123456";
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await expectHTML(page, '<p>one <span style="color: rgb(18, 52, 86);">two</span></p>');
  await button(page, "Text color").click();
  await page.locator(".kolom-popup").getByRole("button", { name: "Default" }).click();
  await expectHTML(page, "<p>one two</p>");
});

test("pickers work by keyboard only", async ({ page }) => {
  await open(page, "toolbar", "<p>one two</p>");
  await selectText(page, "two");
  await page.keyboard.press("Alt+F10");
  await page.locator('.kolom-toolbar button[tabindex="0"]').press("Home");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("option", { name: "Paragraph" })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expectHTML(page, "<h2>one two</h2>");
  await expect(content(page)).toBeFocused();
  await button(page, "Font").focus();
  await page.keyboard.press("Enter");
  await page.keyboard.type("ver");
  await expect(page.getByRole("option", { name: "Verdana" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expectHTML(page, '<h2>one <span style="font-family: Verdana;">two</span></h2>');
  await button(page, "Highlight").focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("html")).toContainText("<mark");
});

test("link dialog adds, edits and removes; focus returns to the text", async ({ page }) => {
  await open(page, "toolbar", "<p>one two</p>");
  await selectText(page, "two");
  await page.keyboard.press("ControlOrMeta+k");
  await expect(page.getByLabel("URL")).toBeFocused();
  await expect(page.getByLabel("Text", { exact: true })).toHaveValue("two");
  await page.keyboard.type("example.com");
  await page.getByLabel("Open in new tab").check();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expectHTML(page, '<p>one <a href="https://example.com" target="_blank" rel="noopener noreferrer">two</a></p>');
  await expect(content(page)).toBeFocused();

  await button(page, "Link").click();
  await expect(page.getByLabel("URL")).toHaveValue("https://example.com");
  await expect(page.getByLabel("Open in new tab")).toBeChecked();
  await page.getByLabel("Text", { exact: true }).fill("2");
  await page.keyboard.press("Enter");
  await expectHTML(page, '<p>one <a href="https://example.com" target="_blank" rel="noopener noreferrer">2</a></p>');

  await selectText(page, "2");
  await button(page, "Link").click();
  await page.getByRole("button", { name: "Remove" }).click();
  await expectHTML(page, "<p>one 2</p>");
});

test("an unsafe URL shows an error and keeps the dialog open", async ({ page }) => {
  await open(page, "toolbar", "<p>one two</p>");
  await selectText(page, "two");
  await button(page, "Link").click();
  await page.getByLabel("URL").fill("javascript:alert(1)");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alert")).toHaveText("Enter a valid web address, email or phone link.");
  await expect(page.getByLabel("URL")).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByLabel("URL")).toBeFocused();
  await expectHTML(page, "<p>one two</p>");
});

test("linking text with a line break keeps the break and formatting", async ({ page }) => {
  await open(page, "toolbar", "<p>one<br><strong>two</strong></p>");
  await content(page).click();
  await page.waitForTimeout(300);
  await page.keyboard.press("ControlOrMeta+a");
  await button(page, "Link").click();
  await page.getByLabel("URL").fill("https://a.b");
  await page.keyboard.press("Enter");
  await expectHTML(page, '<p><a href="https://a.b">one<br><strong>two</strong></a></p>');
});

test("Escape that cancels an input method keeps the link dialog open", async ({ page }) => {
  await open(page, "toolbar", "<p>a</p>");
  await button(page, "Link").click();
  await page.getByLabel("URL").evaluate((e) =>
    e.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true, isComposing: true })));
  await expect(page.locator(".kolom-popup")).toBeVisible();
});

test("a click on an empty part of a popup keeps it open and keeps the selected text", async ({ page }) => {
  await open(page, "toolbar", "<p>one two</p>");
  await selectText(page, "two");
  for (const name of ["Highlight", "Text color", "Font", "Table", "Link"]) {
    await button(page, name).click();
    const popup = page.locator(".kolom-popup");
    await expect(popup).toBeVisible();
    // The gap between the first two items, or the padding at the popup's edge.
    const first = (await popup.locator("button, input").first().boundingBox())!;
    await page.mouse.click(first.x + first.width + 1, first.y + first.height / 2);
    const box = (await popup.boundingBox())!;
    await page.mouse.click(box.x + 3, box.y + box.height / 2);
    await expect(popup, name).toBeVisible();
    // The focus stays in the popup, so its keys still work.
    expect(await popup.evaluate((element) => element.contains(document.activeElement)), name).toBe(true);
    await page.keyboard.press("Escape");
    await expect(popup).toHaveCount(0);
    // The editor puts the selection back when the focus returns, which can take a moment on a busy computer.
    await expect.poll(() => page.evaluate(() => getSelection()!.toString()), { message: name }).toBe("two");
  }
  await button(page, "Highlight").click();
  await page.locator(".kolom-popup .kolom-swatch").nth(22).click();
  await expectHTML(page, '<p>one <mark style="background-color: rgb(236, 200, 19);">two</mark></p>');
});
