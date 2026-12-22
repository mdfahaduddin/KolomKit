import { expect, test } from "@playwright/test";
import { button, content, html, open } from "./helpers";

test("special characters and emoji are inserted at the cursor", async ({ page }) => {
  await open(page, "toolbar", "<p>ab</p>");
  await content(page).click();
  await page.keyboard.press("End");
  await button(page, "Special characters").click();
  const dialog = page.getByRole("dialog", { name: "Special characters" });
  await dialog.getByRole("button", { name: "©" }).click();
  await expect(html(page)).toHaveText("<p>ab©</p>");
  await expect(content(page)).toBeFocused();
  await button(page, "Special characters").click();
  await dialog.getByRole("combobox").selectOption({ label: "Bangla" });
  await dialog.getByRole("button", { name: "৳" }).focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await expect(html(page)).not.toHaveText("<p>ab©</p>");
  await button(page, "Special characters").click();
  await dialog.getByRole("combobox").selectOption({ label: "Emoji" });
  await dialog.getByRole("button", { name: "👍" }).click();
  await expect(html(page)).toContainText("👍");
});
