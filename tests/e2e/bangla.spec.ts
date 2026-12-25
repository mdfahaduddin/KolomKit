import { expect, test } from "@playwright/test";
import { content, expectHTML, open } from "./helpers";

test("the Bangla interface fits, and the menu finds Bangla and English names", async ({ page }) => {
  await open(page, "toolbar", "", "&lang=bn");
  await expect(page.locator(".kolom-toolbar").getByRole("button", { name: /^মোটা/ })).toBeVisible();
  const cut = await page.locator(".kolom-value").evaluateAll((all) =>
    all.filter((e) => e.scrollHeight > e.clientHeight + 1).map((e) => e.textContent));
  expect(cut).toEqual([]);
  await content(page).click();
  await page.keyboard.type("/বুলেট");
  await expect(page.getByRole("option")).toHaveText(["বুলেট তালিকা"]);
  for (let i = 0; i < 6; i++) await page.keyboard.press("Backspace");
  await page.keyboard.type("/quote");
  await expect(page.getByRole("option")).toHaveText(["উদ্ধৃতি"]);
  await page.keyboard.press("Enter");
  await page.keyboard.type("ক");
  await expectHTML(page, "<blockquote><p>ক</p></blockquote>");
  await page.screenshot({ path: "test-results/bangla.png" });
});
