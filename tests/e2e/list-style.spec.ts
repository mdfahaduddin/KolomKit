import { expect, test } from "@playwright/test";
import { button, content, expectHTML, open } from "./helpers";

test("a list gets Bangla letters from the toolbar", async ({ page }) => {
  await open(page, "toolbar", "<ol><li>one</li><li>two</li></ol>");
  await content(page).getByText("two").click();
  await button(page, "List style").click();
  await expect(page.getByRole("option", { selected: true })).toHaveText("1, 2, 3");
  await page.getByRole("option", { name: "ক, খ, গ" }).click();
  await expectHTML(page, '<ol style="list-style-type: kolom-bangla;"><li><p>one</p></li><li><p>two</p></li></ol>');
  await expect(content(page).locator("ol")).toHaveCSS("list-style-type", "kolom-bangla");
  // The browser knows the letters: the list is as wide as one with a real marker, not a number fallback.
  const known = await page.evaluate(() =>
    [...document.styleSheets].some((sheet) => [...sheet.cssRules].some((rule) => rule.cssText.startsWith("@counter-style kolom-bangla"))));
  expect(known).toBe(true);
  await page.keyboard.type("!");
  await expect(content(page)).toContainText("two!");
});
