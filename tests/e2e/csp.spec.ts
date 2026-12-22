import { expect, test } from "@playwright/test";
import { button, content, open } from "./helpers";

test("works under a strict Content Security Policy", async ({ page }) => {
  await page.route("**/*", async (route) => {
    const response = await route.fetch();
    const headers = { ...response.headers() };
    if (route.request().resourceType() === "document")
      headers["content-security-policy"] =
        "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; frame-src https://www.youtube-nocookie.com";
    await route.fulfill({ response, headers });
  });
  const violations: string[] = [];
  page.on("console", (message) => /Content Security Policy|Refused/i.test(message.text()) && violations.push(message.text()));
  await page.addInitScript(() =>
    document.addEventListener("securitypolicyviolation", (e) => console.error(`Refused ${e.violatedDirective} ${e.blockedURI}`)));
  await open(page, "toolbar", "<p>hello</p>");
  await content(page).click();
  await page.keyboard.type(" world");
  await button(page, "Bold").click();
  await button(page, "Table").click();
  await page.keyboard.press("Escape");
  await expect(content(page)).toContainText("hello world");
  expect(violations).toEqual([]);
  // The policy is in force: it blocks inline scripts.
  const ran = await page.evaluate(() => {
    const script = document.createElement("script");
    script.textContent = "window.inlineRan = true";
    document.head.append(script);
    return (window as unknown as { inlineRan?: boolean }).inlineRan ?? false;
  });
  expect(ran).toBe(false);
});
