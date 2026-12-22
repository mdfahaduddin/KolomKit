import { expect, test } from "@playwright/test";
import { button, content, open } from "./helpers";

test("Ctrl+/ lists the keyboard shortcuts", async ({ page }) => {
  await open(page, "toolbar", "<p>a</p>");
  await content(page).click();
  await page.keyboard.press("ControlOrMeta+/");
  const dialog = page.getByRole("dialog", { name: "Keyboard shortcuts" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText("Bold", { exact: true })).toBeVisible();
  await expect(dialog.getByText("Paste as plain text")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(content(page)).toBeFocused();
  await button(page, "Keyboard shortcuts").click();
  await expect(dialog).toBeVisible();
});
