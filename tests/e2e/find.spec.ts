import { expect, test } from "@playwright/test";
import { button, content, html, open } from "./helpers";

const text = "<p>Cat cat <strong>cat</strong></p><p>dog</p>";

test("Ctrl+F opens find, Enter moves through matches, Escape closes and clears", async ({ page }) => {
  await open(page, "toolbar", text);
  await content(page).click();
  await page.keyboard.press("ControlOrMeta+f");
  const find = page.getByRole("textbox", { name: "Find", exact: true });
  await expect(find).toBeFocused();
  await find.fill("cat");
  const status = page.locator(".kolom-find-status");
  await expect(status).toHaveText("1 of 3");
  await expect(content(page).locator(".kolom-match")).toHaveCount(3);
  await find.press("Enter");
  await expect(status).toHaveText("2 of 3");
  await find.press("Shift+Enter");
  await find.press("Shift+Enter");
  await expect(status).toHaveText("3 of 3");
  // The current match stays the same.
  await page.getByRole("checkbox", { name: "Match case" }).check();
  await expect(status).toHaveText("2 of 2");
  await find.fill("zebra");
  await expect(status).toHaveText("No results");
  await page.keyboard.press("Escape");
  await expect(page.locator(".kolom-popup")).toHaveCount(0);
  await expect(content(page)).toBeFocused();
  await expect(content(page).locator(".kolom-match")).toHaveCount(0);
});

test("replace and replace all from the toolbar, then undo", async ({ page }) => {
  await open(page, "toolbar", text);
  await button(page, "Find and replace").click();
  await page.getByRole("textbox", { name: "Find", exact: true }).fill("cat");
  const replaceWith = page.getByRole("textbox", { name: "Replace with" });
  await replaceWith.fill("cow");
  await page.getByRole("button", { name: "Replace", exact: true }).click();
  await expect(html(page)).toHaveText("<p>cow cat <strong>cat</strong></p><p>dog</p>");
  await expect(page.locator(".kolom-find-status")).toHaveText("1 of 2");
  await page.getByRole("button", { name: "Replace all" }).click();
  await expect(html(page)).toHaveText("<p>cow cow <strong>cow</strong></p><p>dog</p>");
  await expect(page.locator(".kolom-find-status")).toHaveText("No results");
  await page.keyboard.press("Escape");
  await content(page).click();
  await page.keyboard.press("ControlOrMeta+z");
  await expect(html(page)).toHaveText("<p>cow cat <strong>cat</strong></p><p>dog</p>");
});

test("the selected word is searched, and find works when read-only", async ({ page }) => {
  await open(page, "toolbar", text, "&readonly");
  await content(page).getByText("dog").dblclick();
  await button(page, "Find and replace").click();
  await expect(page.getByRole("textbox", { name: "Find", exact: true })).toHaveValue("dog");
  await expect(page.locator(".kolom-find-status")).toHaveText("1 of 1");
  await expect(page.getByRole("textbox", { name: "Replace with" })).toHaveCount(0);
});
