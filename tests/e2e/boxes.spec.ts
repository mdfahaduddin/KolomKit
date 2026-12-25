import { expect, test } from "@playwright/test";
import { button, content, expectHTML, open } from "./helpers";

test("a section is made, filled and left by keyboard", async ({ page }) => {
  await open(page, "toolbar");
  await content(page).click();
  await button(page, "Section that opens and closes").click();
  await page.keyboard.type("What is it");
  await page.keyboard.press("Enter");
  await page.keyboard.type("An editor");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await page.keyboard.type("after");
  await expectHTML(page, "<details><summary>What is it</summary><p>An editor</p></details><p>after</p>");
});

test("a space and a click in the title do not close the section", async ({ page }) => {
  await open(page, "toolbar", "<details><summary>Q</summary><p>Answer</p></details>");
  await page.locator(".kolom-content summary").click();
  await page.keyboard.press("End");
  await page.keyboard.type(" and more");
  await expect(content(page).getByText("Answer")).toBeVisible();
  await expectHTML(page, "<details><summary>Q and more</summary><p>Answer</p></details>");
});

test("a note is made from the toolbar and the slash menu", async ({ page }) => {
  await open(page, "toolbar");
  await content(page).click();
  await button(page, "Note").click();
  await page.getByRole("option", { name: "Danger" }).click();
  await page.keyboard.type("Stop");
  await expectHTML(page, '<aside class="kolom-note" data-note="danger"><p>Stop</p></aside>');
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await page.keyboard.type("/note");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Hi");
  await expectHTML(page, '<aside class="kolom-note" data-note="danger"><p>Stop</p></aside><aside class="kolom-note" data-note="info"><p>Hi</p></aside>');
  await page.screenshot({ path: `test-results/note-${test.info().project.name}.png` });
});
