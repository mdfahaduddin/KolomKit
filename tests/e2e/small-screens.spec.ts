import { expect, test } from "@playwright/test";
import { content, open } from "./helpers";

const table = "<table><tr><td>one</td><td>b</td></tr></table>";

for (const [width, height] of [[320, 568], [375, 667], [667, 375], [1280, 520]])
  test(`every popup fits a ${width}x${height} screen, with one scrollbar at most`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page, "toolbar", table); // the table button shows its longer menu
    await content(page).getByText("one").click();
    const buttons = page.locator('.kolom-toolbar button[aria-haspopup="dialog"]');
    const problems: string[] = [];
    for (const button of await buttons.all()) {
      if (!(await button.isEnabled())) continue;
      const name = await button.getAttribute("aria-label");
      await button.click();
      const popup = page.locator(".kolom-popup");
      await expect(popup).toBeVisible();
      problems.push(...(await popup.evaluate((popup, name) => {
        const found: string[] = [];
        const box = popup.getBoundingClientRect();
        if (box.left < 0 || box.top < 0 || box.right > innerWidth || box.bottom > innerHeight) found.push(`${name}: off the screen`);
        if (popup.scrollWidth > popup.clientWidth) found.push(`${name}: scrolls sideways`);
        for (const inner of popup.querySelectorAll("*"))
          if (/auto|scroll/.test(getComputedStyle(inner).overflowY) && inner.scrollHeight > inner.clientHeight)
            found.push(`${name}: second scrollbar on ${inner.className}`);
        return found;
      }, name)));
      await page.keyboard.press("Escape");
      await expect(popup).toHaveCount(0);
    }
    expect(await page.locator(".kolom").evaluate((editor) => editor.getBoundingClientRect().right <= innerWidth)).toBe(true);
    expect(problems).toEqual([]);
  });

test("the end of the shortcut list can be reached with the keyboard", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 500 });
  await open(page, "toolbar", "<p>a</p>");
  await content(page).click();
  await page.keyboard.press("ControlOrMeta+/");
  await expect(async () => {
    await page.keyboard.press("PageDown");
    await expect(page.locator(".kolom-shortcuts dd").last()).toBeInViewport({ ratio: 1, timeout: 300 });
  }).toPass({ timeout: 8000 });
});
