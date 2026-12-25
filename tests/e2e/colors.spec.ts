import { expect, test, type Page } from "@playwright/test";
import { content, open, ratio } from "./helpers";
import { start } from "./payloads";

const black = '<p>plain <span style="color: rgb(0, 0, 0);">black</span></p>';
const shown = (page: Page, text: string) =>
  page.getByText(text, { exact: true }).last().evaluate((e) => getComputedStyle(e).color);

test("chosen colours show exactly as chosen", async ({ page }) => {
  await open(page, "theme", black, "&start=dark");
  expect(await shown(page, "black")).toBe("rgb(0, 0, 0)");
});

test("with adaptColors, black text on dark is readable, and the saved HTML keeps black", async ({ page }) => {
  await open(page, "theme", black, "&start=dark&adapt=on");
  expect(ratio(await shown(page, "black"), "rgb(11, 15, 25)")).toBeGreaterThanOrEqual(4.5);
  await content(page).click();
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.type("!");
  await expect(page.getByTestId("html")).toHaveText('<p>plain <span style="color: rgb(0, 0, 0);">black!</span></p>');
});

test("unstyled text on a yellow highlight in dark mode is readable", async ({ page }) => {
  await open(page, "theme", '<p><mark style="background-color: rgb(255, 255, 0);">marked</mark></p>', "&start=dark");
  expect(ratio(await shown(page, "marked"), "rgb(255, 255, 0)")).toBeGreaterThanOrEqual(4.5);
});

test("with adaptColors, switching theme updates shown colours without onChange", async ({ page }) => {
  await open(page, "theme", black, "&adapt=on");
  expect(await shown(page, "black")).toBe("rgb(0, 0, 0)");
  await page.locator("#dark-class").click();
  await expect.poll(async () => ratio(await shown(page, "black"), "rgb(11, 15, 25)")).toBeGreaterThanOrEqual(4.5);
  await page.locator("#light").click();
  await expect.poll(() => shown(page, "black")).toBe("rgb(0, 0, 0)");
  await expect(page.getByTestId("count")).toHaveText("0");
});

test("adaptContentColors fixes displayed saved content, follows the theme, and undo restores it", async ({ page }) => {
  await open(page, "saved", black);
  const color = () => page.locator("#saved span").evaluate((e: HTMLElement) => e.style.color);
  expect(await color()).toBe("rgb(0, 0, 0)");
  await page.locator("#dark").click();
  await expect.poll(async () => ratio(await color(), "rgb(11, 15, 25)")).toBeGreaterThanOrEqual(4.5);
  await page.locator("#undo").click();
  expect(await color()).toBe("rgb(0, 0, 0)");
});

test("a colour that the browser does not know is refused", async ({ page }) => {
  await start(page);
  const results = await page.evaluate(() => {
    const { attack } = window as unknown as { attack: { make(html: string): import("../../src").Editor } };
    return ["#12345", "notacolor", "rgb(1..2,3,4)"].map((color) => {
      const editor = attack.make("<p>abc</p>");
      const { doc, selection, tr } = editor.view.state;
      const Selection = selection.constructor as unknown as { create(doc: unknown, from: number, to: number): typeof selection };
      editor.view.dispatch(tr.setSelection(Selection.create(doc, 1, 4)));
      const result = [editor.can("setTextColor", color), editor.run("setHighlight", color), editor.getHTML()];
      editor.destroy();
      return result;
    });
  });
  for (const result of results) expect(result).toEqual([false, false, "<p>abc</p>"]);
});
