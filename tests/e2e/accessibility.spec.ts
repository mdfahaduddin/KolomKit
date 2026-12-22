import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { button, content, html, open } from "./helpers";

const document =
  '<h2>Title</h2><p>Text <a href="https://example.com">link</a> <mark style="background-color: yellow">marked</mark></p>' +
  '<ul class="kolom-checklist"><li data-checked="true"><p>done</p></li></ul><figure><img src="/picture.svg" alt="Blue"></figure>' +
  "<table><tbody><tr><th><p>head</p></th></tr><tr><td><p>cell</p></td></tr></tbody></table><p>end</p>";

const problems = async (page: Page) => {
  const { violations } = await new AxeBuilder({ page }).include(".kolom").withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"]).analyze();
  return violations.map((v) => `${v.id}: ${v.help} ${v.nodes.map((n) => n.html.slice(0, 160)).join(" | ")}`);
};

for (const theme of ["light", "dark"])
  test(`no known accessibility problems (${theme})`, async ({ page }) => {
    test.setTimeout(120_000); // many checks, of a few seconds each in Firefox
    await open(page, "theme", document, `&start=${theme}`);
    expect.soft(await problems(page), "editor").toEqual([]);
    for (const [place, name] of [
      ["end", "Block type"], ["end", "Font"], ["end", "Font size"], ["end", "Text color"], ["end", "Highlight"], ["end", "Align"],
      ["end", "Line height"], ["end", "Link"], ["end", "Image"], ["end", "Video"], ["end", "Table"], ["cell", "Table"],
    ]) {
      await content(page).getByText(place, { exact: true }).click();
      await page.waitForTimeout(300);
      await button(page, name).click();
      await expect(page.locator(".kolom-popup"), name).toBeVisible();
      expect.soft(await problems(page), `${name} at ${place}`).toEqual([]);
      await page.keyboard.press("Escape");
    }
  });

test("the toolbar is one tab stop, and focus comes back to where it was", async ({ page }) => {
  await open(page, "controlled", "<p>text</p>");
  await content(page).click();
  await page.keyboard.press("Alt+F10");
  const focused = () => page.evaluate(() => window.document.activeElement?.getAttribute("aria-label") ?? window.document.activeElement?.className);
  const first = await focused();
  await page.keyboard.press("ArrowRight");
  expect(await focused()).not.toBe(first);
  await page.keyboard.press("End");
  const last = await focused();
  await page.keyboard.press("Tab");
  expect(await focused()).not.toBe(last);
  expect(await page.locator(".kolom-toolbar button[tabindex='0']").count()).toBe(1);
  await page.keyboard.press("Shift+Tab");
  expect(await focused()).toBe(last);
});

test("everything in a table can be done from the keyboard", async ({ page }) => {
  await open(page, "controlled", "<table><tbody><tr><td><p>one</p></td><td><p>two</p></td></tr></tbody></table>");
  await content(page).getByText("one").click();
  await page.waitForTimeout(300);
  await page.keyboard.press("Shift+End");
  await page.keyboard.press("Shift+ArrowRight");
  await expect(content(page).locator(".selectedCell")).toHaveCount(2);
  await page.keyboard.press("Alt+F10");
  await button(page, "Table").focus();
  await page.keyboard.press("Enter");
  for (let i = 0; i < 4; i++) await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("menuitem", { name: "Merge cells" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(html(page)).toContainText('colspan="2"');
});

test("with reduced motion, forced colours and 400% zoom the editor still works", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 256 });
  await page.emulateMedia({ forcedColors: "active", reducedMotion: "reduce" });
  await open(page, "controlled", "<p>text</p>");
  expect(await page.evaluate(() => window.document.querySelector(".kolom")!.scrollWidth - window.document.querySelector(".kolom")!.clientWidth)).toBe(0);
  await button(page, "Text color").click();
  const box = (await page.locator(".kolom-popup").boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(320);
  expect(box.y + box.height).toBeLessThanOrEqual(256);
});
