import { expect, type Page } from "@playwright/test";

export async function open(page: Page, name: string, html = "", query = "") {
  await page.goto(`/?case=${name}&html=${encodeURIComponent(html)}${query}`);
  if (name === "modal" || name === "radix") await page.locator("#open").click();
  await page.locator(".kolom").waitFor();
}
export const html = (page: Page) => page.getByTestId("html");
export const content = (page: Page) => page.locator(".kolom-content");
export const button = (page: Page, name: string) =>
  page.locator(".kolom-toolbar").getByRole("button", { name: new RegExp(`^${name}( \\(|:|$)`) });

export async function selectText(page: Page, text: string) {
  await content(page).click();
  await page.waitForTimeout(300); // ProseMirror settles the selection just after focus
  await page.evaluate((wanted) => {
    const walker = document.createTreeWalker(document.querySelector(".kolom-content")!, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const index = walker.currentNode.textContent!.indexOf(wanted);
      if (index >= 0) return getSelection()!.setBaseAndExtent(walker.currentNode, index, walker.currentNode, index + wanted.length);
    }
    throw new Error(`"${wanted}" not found`);
  }, text);
  await page.waitForTimeout(60);
}
export const expectHTML = (page: Page, value: string) => expect(html(page)).toHaveText(value);

const luminance = (css: string) => {
  const [r, g, b] = css.match(/[\d.]+/g)!.map((v) => {
    const c = Number(v) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const ratio = (a: string, b: string) => {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
