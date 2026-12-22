import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { content, html, open } from "./helpers";

// HTML in the form each program puts on the clipboard. These run here because they need a real browser's CSS.
async function paste(page: Page, markup: string, text = "x", image = false) {
  await content(page).click();
  await page.waitForTimeout(300);
  await content(page).evaluate((element, [markup, text, image]) => {
    const data = new DataTransfer();
    data.setData("text/html", markup as string);
    data.setData("text/plain", text as string);
    // Word and Excel add a picture of what was copied.
    if (image) data.items.add(new File(["x"], "image.png", { type: "image/png" }));
    // Firefox leaves the data out of events made by a script.
    const event = new ClipboardEvent("paste", { bubbles: true, cancelable: true });
    Object.defineProperty(event, "clipboardData", { value: data });
    element.dispatchEvent(event);
  }, [markup, text, image]);
}
const sample = (name: string) => readFileSync(`tests/pasted/${name}.html`, "utf8");
/** The saved HTML without the differences between browsers in how they write the same style. */
const saved = async (page: Page) =>
  (await html(page).textContent())!.replace(/;"/g, '"').replaceAll(" ", "&nbsp;").replace(/ ?&nbsp; ?/g, "&nbsp;");

test("Word", async ({ page }) => {
  await open(page, "media", "", "&upload=ok");
  await paste(page, sample("word"), "x", true);
  expect(await saved(page)).toBe(
    "<h1>Annual report</h1><h1>Sales</h1>" +
      '<p>We sold <strong>more</strong> tea,&nbsp;and <span style="color: red">less</span> <mark style="background-color: yellow">coffee</mark>.&nbsp;Really.</p>' +
      "<p></p>" +
      '<p><strong><span style="color: red">Take care</span></strong></p>' +
      "<ul><li><p>Green</p><ul><li><p>From Sylhet</p></li></ul></li><li><p>Black</p></li></ul>" +
      '<p style="text-align: center; margin-left: 48px">Steps:</p>' +
      '<ol start="3"><li><p>Boil</p></li><li><p>Pour</p></li></ol>' +
      '<table style="width: 300px"><colgroup><col style="width: 200px"><col style="width: 100px"></colgroup><tbody><tr>' +
      '<td style="background-color: rgb(255, 255, 0)"><p>One</p></td><td><p>Two</p></td></tr></tbody></table><p>End</p>',
  );
  await page.keyboard.press("Control+z");
  expect(await saved(page)).toBe("");
});

test("Excel", async ({ page }) => {
  await open(page, "media", "", "&upload=ok");
  await paste(page, sample("excel"), "x", true);
  expect(await saved(page)).toBe(
    '<table style="width: 192px"><colgroup><col style="width: 128px"><col style="width: 64px"></colgroup><tbody>' +
      '<tr><td style="background-color: rgb(255, 192, 0)"><p style="text-align: center"><strong>Name</strong></p></td>' +
      '<td style="background-color: rgb(255, 192, 0)"><p style="text-align: center"><strong>Total</strong></p></td></tr>' +
      '<tr><td><p>Tea</p></td><td><p style="text-align: right"><span style="color: red">12.5</span></p></td></tr></tbody></table>',
  );
});

test("Google Docs", async ({ page }) => {
  await open(page, "media");
  await paste(page, sample("google-docs"));
  expect(await saved(page)).toBe(
    '<h1 dir="ltr">Menu</h1>' +
      '<p dir="ltr">Fresh&nbsp;<strong><em><u><span style="color: rgb(255, 0, 0)">today</span></u></em></strong>' +
      '<a href="https://example.com/"><span style="font-family: Georgia, serif"><span style="font-size: 18pt">link</span></span></a></p>' +
      "<p></p>" +
      '<ul><li><p dir="ltr">one</p><ul><li><p dir="ltr">two</p></li></ul></li></ul>' +
      '<ul class="kolom-checklist"><li data-checked="true"><p dir="ltr">done</p></li></ul>',
  );
});

test("Ctrl+C and Ctrl+V keep formatting, Ctrl+Shift+V pastes plain text", async ({ page, browserName }) => {
  test.skip(browserName === "webkit", "The WebKit build for Windows loses data that any page puts on the clipboard");
  await open(page, "media", "<p><strong>bold</strong></p>");
  await content(page).click();
  await page.waitForTimeout(300);
  for (const key of ["Control+a", "Control+c", "ArrowRight", "Enter", "Control+v", "Enter", "Control+Shift+v"]) await page.keyboard.press(key);
  await expect(html(page)).toHaveText(/^(<p><strong>bold<\/strong><\/p>){2}/);
  await expect(html(page)).toHaveText(/<p>(<strong>)?bold(<\/strong>)?<\/p>$/);
});
