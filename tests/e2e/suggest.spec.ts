import { expect, test } from "@playwright/test";
import { content, html, open } from "./helpers";

test("typing / opens a menu of blocks; typing filters it and Enter picks", async ({ page }) => {
  await open(page, "toolbar", "<p>a</p>");
  await content(page).click();
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await page.keyboard.type("/");
  const menu = page.getByRole("listbox", { name: "Insert" });
  await expect(menu).toBeVisible();
  await expect(menu.getByRole("option").first()).toHaveAttribute("aria-selected", "true");
  await page.keyboard.type("bul");
  await expect(menu.getByRole("option")).toHaveText(["Bullet list"]);
  await page.keyboard.press("Enter");
  await expect(menu).toHaveCount(0);
  await page.keyboard.type("item");
  await expect(html(page)).toHaveText("<p>a</p><ul><li><p>item</p></li></ul>");
});

test("arrow keys move in the menu, a click picks, Escape closes and keeps the text", async ({ page }) => {
  await open(page, "toolbar", "<p></p>");
  await content(page).click();
  await page.keyboard.type("/");
  const menu = page.getByRole("listbox", { name: "Insert" });
  await page.keyboard.press("ArrowDown");
  await expect(menu.getByRole("option").nth(1)).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await page.keyboard.type("x");
  await expect(html(page)).toHaveText("<p>/x</p>");
  await page.keyboard.press("Backspace");
  await page.keyboard.press("Backspace");
  await page.keyboard.type("/head");
  await menu.getByRole("option", { name: "Heading 2" }).click();
  await page.keyboard.type("T");
  await expect(html(page)).toHaveText("<h2>T</h2>");
});

test("a slash inside a word or a web address opens nothing", async ({ page }) => {
  await open(page, "toolbar", "<p></p>");
  await content(page).click();
  await page.keyboard.type("and/or https://a.b/c");
  await expect(page.getByRole("listbox", { name: "Insert" })).toHaveCount(0);
});

test("@ suggests people from the app and inserts a mention", async ({ page }) => {
  await open(page, "mentions", "<p></p>");
  await content(page).click();
  await page.keyboard.type("Hi @ra");
  const menu = page.getByRole("listbox", { name: "Mention" });
  await expect(menu.getByRole("option")).toHaveText(["Rahim", "Rakib"]);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await page.keyboard.type("!");
  await expect(html(page)).toHaveText('<p>Hi <span class="kolom-mention" data-mention="2">@Rakib</span> !</p>');
});

test("a late answer from the app does not change who was picked with the arrows", async ({ page }) => {
  await open(page, "mentions-late", "<p></p>");
  await content(page).click();
  await page.keyboard.type("@r");
  const options = page.getByRole("listbox", { name: "Mention" }).getByRole("option");
  await expect(options).toHaveText(["Rahim", "Rakib"]);
  await page.keyboard.type("a");
  await page.keyboard.press("ArrowDown");
  await page.evaluate(() => (window as unknown as { answer(): void }).answer());
  await expect(options).toHaveText(["Raanan", "Rahim", "Rakib"]);
  await expect(options.nth(2)).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("Enter");
  await page.keyboard.type("!");
  await expect(html(page)).toHaveText('<p><span class="kolom-mention" data-mention="2">@Rakib</span> !</p>');
});
