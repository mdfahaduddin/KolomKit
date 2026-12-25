import { expect, test } from "@playwright/test";
import { button, content, expectHTML, open } from "./helpers";

test("a formula is written, drawn, changed and typed", async ({ page }) => {
  await open(page, "toolbar", "", "&math");
  await content(page).click();
  await button(page, "Formula").click();
  await page.getByRole("button", { name: "a⁄b", exact: true }).click();
  await page.keyboard.type("1");
  await expect(page.getByLabel("Formula in LaTeX")).toHaveValue("\\frac{1}{}");
  await page.getByLabel("Formula in LaTeX").fill("\\frac{1}{2}");
  await expect(page.locator(".kolom-math-preview math mfrac")).toHaveCount(1);
  await page.screenshot({ path: `test-results/math-${test.info().project.name}.png` });
  await page.keyboard.press("Enter");
  await expectHTML(page, '<p><span class="kolom-math">\\frac{1}{2}</span></p>');
  await page.keyboard.type(" and $$x^2$$");
  await expect(content(page).locator("math msup")).toHaveCount(1);
  await content(page).locator(".kolom-math").first().dblclick();
  await page.getByLabel("Formula in LaTeX").fill("y");
  await page.keyboard.press("Enter");
  await expectHTML(page, '<p><span class="kolom-math">y</span> and <span class="kolom-math">x^2</span></p>');
});

test("a formula cannot run anything", async ({ page }) => {
  let asked = false;
  page.on("dialog", (d) => { asked = true; void d.dismiss(); });
  await open(page, "toolbar", '<p><span class="kolom-math">\\href{javascript:alert(1)}{x} \\text{&lt;img src=x onerror=alert(1)&gt;}</span></p>', "&math");
  await expect(content(page).locator(".kolom-math")).toBeVisible();
  expect(await content(page).locator('[href^="javascript"], img[src="x"]').count()).toBe(0);
  expect(asked).toBe(false);
});
