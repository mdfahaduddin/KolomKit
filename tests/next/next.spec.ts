import { expect, test } from "@playwright/test";

for (const path of ["/", "/legacy"])
  test(`${path} loads without hydration errors and accepts typing`, async ({ page }) => {
    const problems: string[] = [];
    page.on("console", (m) => {
      if (["error", "warning"].includes(m.type())) problems.push(m.text());
    });
    page.on("pageerror", (e) => problems.push(e.message));
    await page.goto(path);
    await page.locator(".kolom-content").click();
    await page.keyboard.type("hello");
    await expect(page.getByTestId("html")).toHaveText("<p>hello</p>");
    expect(problems).toEqual([]);
  });
