import { expect, test } from "@playwright/test";
import { button, content, open } from "./helpers";

test("full screen fills the window, and the button or Escape leaves it", async ({ page }) => {
  await open(page, "toolbar", "<p>a</p>");
  const root = page.locator(".kolom");
  await button(page, "Full screen").click();
  await expect(button(page, "Full screen")).toHaveAttribute("aria-pressed", "true");
  const box = (await root.boundingBox())!;
  const size = page.viewportSize()!;
  expect([box.x, box.y, box.width, box.height]).toEqual([0, 0, size.width, size.height]);
  await content(page).click();
  await page.keyboard.type("b");
  await page.keyboard.press("Escape");
  await expect(button(page, "Full screen")).toHaveAttribute("aria-pressed", "false");
  expect((await root.boundingBox())!.height).toBeLessThan(size.height);
  await button(page, "Full screen").click();
  // Escape also works from the toolbar.
  await page.keyboard.press("Escape");
  await expect(button(page, "Full screen")).toHaveAttribute("aria-pressed", "false");
  await button(page, "Full screen").click();
  await button(page, "Full screen").click();
  await expect(button(page, "Full screen")).toHaveAttribute("aria-pressed", "false");
});
