import { expect, test } from "@playwright/test";
import { button, open } from "./helpers";

test("print prints only the content, with the page's styles", async ({ page }) => {
  await open(page, "toolbar", '<h2>Title</h2><p>a <strong>b</strong></p><details><summary>Q</summary><p>A</p></details><p><span class="kolom-math">x^2</span></p>', "&math");
  await page.evaluate(() => {
    new MutationObserver((records) => {
      for (const record of records)
        for (const node of record.addedNodes)
          if (node instanceof HTMLIFrameElement)
            node.addEventListener("load", () => {
              const win = node.contentWindow as Window & { print(): void };
              win.print = () => {
                const doc = node.contentDocument!;
                (window as unknown as { printed: unknown }).printed = {
                  html: doc.querySelector(".kolom-content")!.innerHTML,
                  styles: doc.querySelectorAll("style, link[rel=stylesheet]").length,
                  editable: doc.querySelectorAll("[contenteditable]").length,
                };
                win.dispatchEvent(new Event("afterprint"));
              };
            });
    }).observe(document.body, { childList: true });
  });
  await button(page, "Print or save as PDF").click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { printed?: unknown }).printed)).toEqual({
    html: expect.stringMatching(/^<h2>Title<\/h2><p>a <strong>b<\/strong><\/p><details open=""><summary>Q<\/summary><p>A<\/p><\/details><p><span class="kolom-math"><math.*<msup>.*<\/p>$/s),
    styles: expect.any(Number),
    editable: 0,
  });
  expect(await page.evaluate(() => (window as unknown as { printed: { styles: number } }).printed.styles)).toBeGreaterThan(0);
  await expect(page.locator("iframe")).toHaveCount(0);
});
