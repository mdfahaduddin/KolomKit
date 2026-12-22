import { expect, test, type Page } from "@playwright/test";

const open = async (page: Page, html: string, query = "") => {
  await page.goto(`/?case=controlled&html=${encodeURIComponent(html)}${query}`);
  await page.locator(".kolom").waitFor();
};
const html = (page: Page) => page.getByTestId("html");
const item = (checked: boolean, text = "Milk") =>
  `<ul class="kolom-checklist"><li data-checked="${checked}"><p>${text}</p></li></ul>`;

test("Tab nests and Shift+Tab lifts; focus stays in the editor", async ({ page }) => {
  await open(page, "<ul><li><p>a</p></li><li><p>b</p></li></ul>");
  await page.getByText("b", { exact: true }).click();
  await page.waitForTimeout(300);
  await page.keyboard.press("Tab");
  await expect(html(page)).toHaveText("<ul><li><p>a</p><ul><li><p>b</p></li></ul></li></ul>");
  await page.keyboard.press("Tab"); // cannot nest further
  await expect(page.locator(".kolom-content")).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(html(page)).toHaveText("<ul><li><p>a</p></li><li><p>b</p></li></ul>");
});

test("Tab in a normal paragraph moves focus out", async ({ page }) => {
  await open(page, "<p>a</p>");
  await page.locator(".kolom-content").click();
  await page.keyboard.press("Tab");
  await expect(page.locator(".kolom-content")).not.toBeFocused();
});

test("clicking a checkbox toggles it and calls onChange", async ({ page }) => {
  await open(page, item(false));
  await page.getByRole("checkbox", { name: "Milk" }).click();
  await expect(html(page)).toHaveText(item(true));
  await expect(page.getByRole("checkbox", { name: "Milk" })).toBeChecked();
});

test("checkbox works by keyboard, from itself and from the text", async ({ page }) => {
  await open(page, item(false));
  await page.getByRole("checkbox", { name: "Milk" }).focus();
  await page.keyboard.press("Space");
  await expect(html(page)).toHaveText(item(true));
  await page.getByText("Milk", { exact: true }).click();
  await page.keyboard.press("ControlOrMeta+Enter");
  await expect(html(page)).toHaveText(item(false));
});

test("read-only checkbox does not change", async ({ page }) => {
  await open(page, item(false), "&readonly=1");
  await page.getByRole("checkbox", { name: "Milk" }).click({ force: true });
  await expect(page.getByRole("checkbox", { name: "Milk" })).not.toBeChecked();
  await expect(html(page)).toHaveText(item(false));
});
