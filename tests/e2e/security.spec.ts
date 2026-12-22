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
