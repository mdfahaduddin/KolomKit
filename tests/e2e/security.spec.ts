import { expect, test } from "@playwright/test";
import { content, html, open } from "./helpers";

const attack = `<span data-pm-slice='0 0 ["heading",{"level":"ttp://www.w3.org/1999/xhtml script"}]'>window.__hit = 1</span>`;

for (const kind of ["paste", "drop"] as const)
  test(`a crafted ${kind} cannot run script`, async ({ page }) => {
    await open(page, "toolbar", kind === "paste" ? "" : "<p>a</p><p>b</p>");
    await content(page).click();
    await content(page).evaluate((element, [markup, kind]) => {
      const data = new DataTransfer();
      data.setData("text/html", markup);
      data.setData("text/plain", "x");
      const box = element.getBoundingClientRect();
      const event =
        kind === "paste"
          ? new ClipboardEvent("paste", { bubbles: true, cancelable: true })
          : new DragEvent("drop", { bubbles: true, cancelable: true, clientX: box.left + 5, clientY: box.bottom - 5 });
      Object.defineProperty(event, kind === "paste" ? "clipboardData" : "dataTransfer", { value: data });
      element.dispatchEvent(event);
    }, [attack, kind]);
    await expect(html(page)).toContainText("window.__hit");
    expect(await page.evaluate(() => (window as unknown as { __hit?: number }).__hit)).toBeUndefined();
    expect(await html(page).textContent()).not.toMatch(/<script/i);
    await expect(content(page).locator("script")).toHaveCount(0);
  });

test("a pasted table whose merged cells would cover millions of places is quick", async ({ page }) => {
  // WebKit itself takes minutes to hand this HTML to the page, before the editor sees it.
  test.skip(test.info().project.name === "webkit", "WebKit reads this clipboard HTML slowly on its own");
  await open(page, "toolbar", "<p>start</p>");
  await content(page).click();
  const took = await content(page).evaluate((element) => {
    const cells = `<td colspan="100" rowspan="999999">a</td>`.repeat(20);
    const data = new DataTransfer();
    data.setData("text/html", `<table><tr>${cells}</tr>${"<tr></tr>".repeat(40000)}</table>`);
    data.setData("text/plain", "a");
    const event = new ClipboardEvent("paste", { bubbles: true, cancelable: true });
    Object.defineProperty(event, "clipboardData", { value: data });
    const start = performance.now();
    element.dispatchEvent(event);
    return performance.now() - start;
  });
  expect(took).toBeLessThan(3000);
});

// Each of these once hid document.body or a method, or sent the reader round in circles for ever.
for (const [name, markup] of Object.entries({
  body: '<img name="body" src="/x.png"><p>text</p>',
  method: '<img name="createElement" src="/x.png"><p>text</p><font color="red">a</font>',
  circle: '<input form="f" name="nextSibling"><form id="f"><p>a</p></form><p>text</p>',
  attributes: '<form style="color: red"><input name="style"><input name="matches"><p>text</p></form>',
}))
  test(`names in HTML cannot break the editor: ${name}`, async ({ page }) => {
    await open(page, "toolbar", markup);
    await expect(html(page)).toContainText("text");
    await expect(content(page)).toContainText("text");
    await open(page, "toolbar", "");
    await content(page).click();
    await content(page).evaluate((element, markup) => {
      const data = new DataTransfer();
      data.setData("text/html", markup);
      const event = new ClipboardEvent("paste", { bubbles: true, cancelable: true });
      Object.defineProperty(event, "clipboardData", { value: data });
      element.dispatchEvent(event);
    }, markup);
    await expect(html(page)).toContainText("text");
  });
