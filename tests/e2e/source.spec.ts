import { expect, test } from "@playwright/test";
import { button, content, html, open } from "./helpers";

test("the HTML source view edits the value as you type, and goes back to the text", async ({ page }) => {
  await open(page, "toolbar", "<p>a</p>");
  await button(page, "HTML source").click();
  const source = page.getByRole("textbox", { name: "HTML source" });
  await expect(source).toBeFocused();
  await expect(button(page, "Bold")).toBeDisabled();
  await source.fill('<h2>Hi</h2><p onclick="x()">b</p>');
  await expect(html(page)).toHaveText("<h2>Hi</h2><p>b</p>");
  await button(page, "HTML source").click();
  await expect(content(page).locator("h2")).toHaveText("Hi");
  await expect(content(page)).toBeFocused();
  await page.keyboard.press("ControlOrMeta+z");
  await expect(html(page)).toHaveText("<p>a</p>");
});
