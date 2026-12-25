import { expect, test } from "@playwright/test";
import { content, expectHTML, open } from "./helpers";

test("text typed before a reload can be brought back", async ({ page }) => {
  await open(page, "toolbar", "", "&autosave=post");
  await content(page).click();
  await page.keyboard.type("not saved");
  await page.reload(); // at once, before the timer
  const bar = page.locator(".kolom-draft");
  await expect(bar).toContainText("Unsaved text");
  await bar.getByRole("button", { name: "Restore" }).click();
  await expectHTML(page, "<p>not saved</p>");
  await expect(content(page)).toBeFocused();
  await page.reload();
  await page.locator(".kolom-draft").getByRole("button", { name: "Discard" }).click();
  await page.reload();
  await page.locator(".kolom").waitFor();
  await expect(page.locator(".kolom-draft")).toHaveCount(0);
});
