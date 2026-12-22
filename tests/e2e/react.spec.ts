import { expect, test, type Page } from "@playwright/test";

const open = (page: Page, name: string, html = "") =>
  page.goto(`/?case=${name}&html=${encodeURIComponent(html)}`);
const html = (page: Page) => page.getByTestId("html");
const content = (page: Page) => page.locator(".kolom-content");

for (const name of ["controlled", "normalised"])
  test(`${name}: typing in the middle keeps the cursor`, async ({ page }) => {
    await open(page, name, "<p>ad</p>");
    await content(page).click();
    await page.waitForTimeout(300); // ProseMirror settles the selection just after focus
    await page.keyboard.press("Home");
    await page.waitForTimeout(50);
    await page.keyboard.press("ArrowRight");
    await page.waitForTimeout(50);
    await page.keyboard.type("bc", { delay: 40 });
    await expect(html(page)).toHaveText("<p>abcd</p>");
  });

test("debounced: fast typing loses nothing", async ({ page }) => {
  await open(page, "debounced");
  const text = "the quick brown fox jumps over lazy dogs";
  await content(page).click();
  await page.keyboard.type(text, { delay: 25 });
  await page.waitForTimeout(700);
  await expect(content(page)).toHaveText(text);
  await expect(html(page)).toHaveText(`<p>${text}</p>`);
});

test("external: button replaces content without onChange", async ({ page }) => {
  await open(page, "external", "<p>old</p>");
  await page.locator("#external").click();
  await expect(content(page)).toHaveText("external");
  await expect(page.getByTestId("count")).toHaveText("0");
});

test("strict mode: exactly one .kolom, and typing works once", async ({ page }) => {
  await open(page, "strict");
  await expect(page.locator(".kolom")).toHaveCount(1);
  await content(page).click();
  await page.keyboard.type("x");
  await expect(html(page)).toHaveText("<p>x</p>");
  await expect(page.locator(".kolom")).toHaveCount(1);
});

test("external value during composition waits for it to end", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "needs the Chrome DevTools Protocol");
  await open(page, "external");
  await content(page).click();
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.imeSetComposition", { text: "বাং", selectionStart: 3, selectionEnd: 3 });
  await expect(content(page)).toHaveText("বাং");
  await page.evaluate(() => document.getElementById("external")!.click());
  await page.waitForTimeout(200);
  await expect(content(page)).toHaveText("বাং");
  await cdp.send("Input.insertText", { text: "বাংলা" });
  await expect(content(page)).toHaveText("external");
});

for (const name of ["normalised", "normalised-late", "debounced"])
  test(`${name}: spaces, a typo and Backspace in the middle lose nothing`, async ({ page }) => {
    await open(page, name, "<p>ad</p>");
    await content(page).click();
    await page.waitForTimeout(300);
    await page.keyboard.press("Home");
    await page.waitForTimeout(50);
    await page.keyboard.press("ArrowRight");
    await page.waitForTimeout(50);
    await page.keyboard.type("helo", { delay: 40 });
    await page.keyboard.press("Backspace");
    await page.keyboard.type("lo big  world ", { delay: 40 });
    await page.waitForTimeout(700);
    expect(await content(page).evaluate((e) => e.textContent)).toBe("ahello big  world d");
  });

test("null value is an empty document", async ({ page }) => {
  await open(page, "null");
  await expect(page.locator(".kolom-placeholder")).toHaveCount(1);
  await expect(content(page)).toHaveText("");
});
