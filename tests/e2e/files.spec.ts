import { expect, test } from "@playwright/test";
import { button, content, expectHTML, html, open } from "./helpers";

test("a chosen file is attached, and a click does not leave the page", async ({ page }) => {
  await open(page, "toolbar", "", "&files");
  await content(page).click();
  await button(page, "Attach a file").click();
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Upload from device" }).click();
  await (await chooser).setFiles({ name: "plan.pdf", mimeType: "application/pdf", buffer: Buffer.from("12345") });
  await expectHTML(page, '<p class="kolom-file" data-size="5"><a href="/files/plan.pdf" download="plan.pdf">plan.pdf</a> <span>5 B</span></p><p></p>');
  const url = page.url();
  await page.locator(".kolom-file").click();
  await expect(page.locator(".kolom-file")).toHaveClass(/selectednode/);
  expect(page.url()).toBe(url);
  await page.keyboard.press("Delete");
  await expect(html(page)).not.toContainText("plan.pdf");
});

test("an embed code is read, and other sites are refused", async ({ page }) => {
  await page.route("https://codepen.io/**", (route) => route.fulfill({ contentType: "text/html", body: "<p>pen</p><script>try{top.location='https://evil.example/'}catch{}</script>" }));
  await open(page, "toolbar", "", "&embeds=codepen.io");
  await content(page).click();
  await button(page, "Embed a page").click();
  const input = page.getByLabel("Web address or embed code");
  await input.fill("https://evil.example/x");
  await input.press("Enter");
  await expect(page.getByRole("alert")).toContainText("codepen.io");
  await input.fill('<iframe height="300" onload="alert(1)" src="https://codepen.io/a/embed/b"></iframe>');
  await input.press("Enter");
  await expect(html(page)).toContainText('<iframe src="https://codepen.io/a/embed/b" height="300"');
  await expect(page.frameLocator(".kolom-embed iframe").getByText("pen")).toBeVisible();
  expect(page.url()).toContain("case=toolbar"); // the sandbox kept the frame from replacing the page
  expect((await page.locator(".kolom-embed iframe").boundingBox())!.height).toBe(300);
});

test("the table of contents follows the headings and goes to them", async ({ page }) => {
  await open(page, "toolbar", '<nav class="kolom-toc"></nav><h2>First</h2>' + "<p>x</p>".repeat(60) + "<h3>Second</h3><p>end</p>");
  await page.locator(".kolom-toc a", { hasText: "Second" }).click();
  await expect(content(page).locator("h3")).toBeInViewport();
  await page.keyboard.press("End");
  await page.keyboard.type(" part");
  await expect(page.locator(".kolom-toc a").nth(1)).toHaveText("Second part");
  await expect(html(page)).toContainText('<a href="#kolom-second-part">Second part</a>');
  await page.evaluate(() => scrollTo(0, 0));
  await page.screenshot({ path: `test-results/toc-${test.info().project.name}.png` });
});
