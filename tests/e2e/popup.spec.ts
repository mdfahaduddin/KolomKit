import { expect, test, type Page } from "@playwright/test";
import { button, content, expectHTML, open, selectText } from "./helpers";

const popup = (page: Page) => page.locator(".kolom-popup");

for (const name of ["toolbar", "card", "modal", "radix"])
  test.describe(`in ${name}`, () => {
    test("opens, is not clipped, is clickable, and applies", async ({ page }) => {
      await open(page, name, "<p>one two</p>");
      await selectText(page, "two");
      await button(page, "Block type").click();
      await expect(popup(page)).toBeVisible();
      const last = page.getByRole("option", { name: "Heading 6" });
      const hit = await last.evaluate((e) => {
        const r = e.getBoundingClientRect();
        return e.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
      });
      expect(hit).toBe(true);
      await last.click();
      await expect(popup(page)).toHaveCount(0);
      await expectHTML(page, "<h6>one two</h6>");
      await expect(content(page)).toBeFocused();
    });

    test("Escape closes the popup, not the dialog, and returns focus", async ({ page }) => {
      await open(page, name, "<p>one two</p>");
      await selectText(page, "two");
      await button(page, "Block type").click();
      await expect(popup(page)).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(popup(page)).toHaveCount(0);
      await expect(page.locator(".kolom")).toBeVisible();
      await expect(content(page)).toBeFocused();
    });

    test("click outside closes it", async ({ page }) => {
      await open(page, name, "<p>one two</p>");
      await button(page, "Text color").click();
      await expect(popup(page)).toBeVisible();
      await page.getByTestId("html").click({ position: { x: 1, y: 1 }, force: true });
      await expect(popup(page)).toHaveCount(0);
      await expect(page.locator(".kolom")).toBeVisible();
    });
  });

test("a second click on its button closes it; another button replaces it", async ({ page }) => {
  await open(page, "toolbar", "<p>a</p>");
  await button(page, "Block type").click();
  await expect(button(page, "Block type")).toHaveAttribute("aria-expanded", "true");
  await button(page, "Block type").click();
  await expect(popup(page)).toHaveCount(0);
  await button(page, "Block type").click();
  await button(page, "Text color").click();
  await expect(popup(page)).toHaveCount(1);
  await expect(page.getByRole("dialog", { name: "Text color" })).toBeVisible();
});

test("stays within a small window", async ({ page }) => {
  await page.setViewportSize({ width: 340, height: 420 });
  await open(page, "toolbar", "<p>a</p>");
  for (const name of ["Block type", "Text color", "Highlight", "Link"]) {
    await button(page, name).click();
    const box = (await popup(page).boundingBox())!;
    expect(box.x, name).toBeGreaterThanOrEqual(0);
    expect(box.y, name).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width, name).toBeLessThanOrEqual(340);
    expect(box.y + box.height, name).toBeLessThanOrEqual(420);
    await page.keyboard.press("Escape");
  }
});

test("uses the current theme's surface colour", async ({ page }) => {
  await open(page, "theme", "<p>a</p>", "&start=dark");
  await button(page, "Block type").click();
  await expect(popup(page)).toHaveCSS("background-color", "rgb(11, 15, 25)");
  await expect(popup(page)).toHaveCSS("color", "rgb(229, 231, 235)");
});

test("unmounting with an open popup leaves nothing behind", async ({ page }) => {
  await open(page, "theme", "<p>a</p>");
  await button(page, "Block type").click();
  await page.locator("#unmount").evaluate((b: HTMLElement) => b.click());
  await expect(popup(page)).toHaveCount(0);
  const prevented = await page.evaluate(() => {
    const event = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
    document.body.dispatchEvent(event);
    return event.defaultPrevented;
  });
  expect(prevented).toBe(false);
});

// Safari gives the focus of a pressed button to the element around it that can have it, such as a dialog or <main>.
for (const name of ["toolbar", "radix"])
  test(`buttons in a popup work by mouse inside something that can have the focus (${name})`, async ({ page }) => {
    await open(page, name, "<p>one two</p>", "&comments=[]");
    await page.evaluate(() => document.querySelector(".kolom")!.parentElement!.setAttribute("tabindex", "-1"));
    await selectText(page, "two");
    await button(page, "Link").click();
    await popup(page).getByRole("textbox").first().fill("https://example.com");
    await popup(page).getByRole("button", { name: "Save", exact: true }).click();
    await expect(popup(page)).toHaveCount(0);
    await expect(content(page).locator("a")).toHaveAttribute("href", "https://example.com");

    if (name === "radix") return; // that one has no comments
    await selectText(page, "one");
    await button(page, "Comment").click();
    await popup(page).getByRole("textbox").fill("why?");
    await popup(page).getByRole("button", { name: "Send" }).click();
    await expect(content(page).locator(".kolom-comment")).toHaveText("one");

    await button(page, "Image").click();
    await popup(page).getByRole("textbox").first().fill("/a.png");
    await popup(page).getByRole("button", { name: /^(Save|Insert)$/ }).click();
    await expect(content(page).locator("img")).toHaveCount(1);
  });
