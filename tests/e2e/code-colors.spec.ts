import { expect, test } from "@playwright/test";
import { content, expectHTML, open, ratio } from "./helpers";

const code = '<pre><code class="language-javascript">const a = "b"; // c\nf(1)</code></pre>';
const words = ["comment", "keyword", "string", "number", "name"];

/** The contrast of each kind of word with what is behind it, as painted. */
const contrasts = (page: import("@playwright/test").Page) => page.evaluate((words) => {
  const canvas = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
  const pre = document.querySelector("pre")!;
  let base = "rgb(255,255,255)";
  for (let e: Element | null = pre.parentElement; e; e = e.parentElement) {
    const c = getComputedStyle(e).backgroundColor;
    if (!/, 0\)$|transparent/.test(c)) { base = c; break; }
  }
  const paint = (...colors: string[]) => {
    for (const c of [base, getComputedStyle(pre).backgroundColor, ...colors]) { canvas.fillStyle = c; canvas.fillRect(0, 0, 1, 1); }
    return `rgb(${[...canvas.getImageData(0, 0, 1, 1).data].slice(0, 3).join(",")})`;
  };
  return words.map((w) => [w, paint(getComputedStyle(document.querySelector(`.kolom-code-${w}`)!).color), paint()]);
}, words);

for (const query of ["", "&start=dark"])
  test(`saved code has readable colours${query}`, async ({ page }) => {
    await open(page, "saved", code, `&colors${query}`);
    await expect(page.locator(".kolom-code-name")).toHaveCount(1);
    for (const [word, color, behind] of await contrasts(page)) expect(ratio(color, behind), word).toBeGreaterThanOrEqual(4.5);
  });

test("the language is chosen on the block", async ({ page }) => {
  await open(page, "toolbar", "<pre><code>let a</code></pre><p>b</p>", "&colors");
  await expect(page.locator(".kolom-code-keyword")).toHaveCount(0);
  await page.getByRole("button", { name: "Code language: Plain text" }).click();
  await page.getByRole("option", { name: "JavaScript" }).click();
  await expect(page.locator(".kolom-code-keyword")).toHaveText("let");
  await expectHTML(page, '<pre><code class="language-javascript">let a</code></pre><p>b</p>');
  await expect(page.getByRole("button", { name: "Code language: JavaScript" })).toBeVisible();
});

test("typing, Enter and Backspace work in coloured code", async ({ page }) => {
  await open(page, "toolbar", '<pre><code class="language-js">let a</code></pre>', "&colors");
  await content(page).locator("code").click();
  await page.keyboard.press("End");
  await page.keyboard.type(" = 1;");
  await page.keyboard.press("Enter");
  await page.keyboard.type("return ab");
  await page.keyboard.press("Backspace");
  await expectHTML(page, '<pre><code class="language-js">let a = 1;\nreturn a</code></pre>');
  await page.keyboard.press("Home");
  await page.keyboard.type("x");
  await expect(content(page).locator("code")).toContainText("xreturn a");
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("Backspace");
  await expect(content(page)).toHaveText("");
});
