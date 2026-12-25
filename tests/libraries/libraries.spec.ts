import { expect, test, type Page } from "@playwright/test";
import { ratio } from "../e2e/helpers";

// Chosen colours show exactly as chosen unless adaptColors is on, which this app sets, so all of it must be readable.
const document =
  '<h2>Heading</h2><p>Text with <a href="https://example.com">a link</a>, <span style="color: #000000">black</span>, ' +
  '<span style="color: #ffffff">white</span> and <mark style="background-color: yellow">marked</mark></p>' +
  '<ul><li><p>bullet</p></li></ul><ol><li><p>number</p></li></ol><ul class="kolom-checklist"><li data-checked="true"><p>done</p></li></ul>' +
  '<blockquote><p>quote</p></blockquote><pre><code>code</code></pre><hr><table><tbody><tr><th><p>head</p></th></tr><tr><td><p>cell</p></td></tr></tbody></table>';

async function open(page: Page, query: string, place: string) {
  await page.goto(`/?lib=${query}&html=${encodeURIComponent(document)}`);
  if (place === "dialog") await page.locator("#open").click();
  await page.locator(`#${place} .kolom`).waitFor();
  await page.waitForTimeout(400); // dialogs fade in
  return page.locator(`#${place}`);
}

/** Every piece of text with its colour and the colour really behind it, as the browser shows them. */
const texts = (page: Page, place: string) =>
  page.locator(`#${place} .kolom`).evaluate((root) => {
    const canvas = window.document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
    const behind = (element: Element | null): string[] => {
      if (!element) return ["white"];
      const { backgroundColor, backgroundImage } = getComputedStyle(element);
      // MUI lightens dark surfaces with a gradient between two equal colours.
      const overlay = /^linear-gradient\((rgba?\([^)]*\)), \1\)$/.exec(backgroundImage)?.[1];
      return [...behind(element.parentElement), backgroundColor, ...(overlay ? [overlay] : [])];
    };
    const paint = (colors: string[]) => {
      canvas.clearRect(0, 0, 1, 1);
      for (const color of colors) {
        canvas.fillStyle = color;
        canvas.fillRect(0, 0, 1, 1);
      }
      const [r, g, b] = canvas.getImageData(0, 0, 1, 1).data;
      return `rgb(${r}, ${g}, ${b})`;
    };
    const result: { text: string; color: string; background: string }[] = [];
    const walker = window.document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const parent = walker.currentNode.parentElement!;
      const text = walker.currentNode.textContent!.trim();
      if (!text || parent.closest("button:disabled") || !parent.getClientRects().length) continue;
      const layers = behind(parent);
      result.push({ text, color: paint([...layers, getComputedStyle(parent).color]), background: paint(layers) });
    }
    return result;
  });

for (const lib of ["tailwind3", "tailwind4", "shadcn", "mui", "bootstrap"])
  for (const theme of ["", "&dark"])
    for (const place of ["page", "dialog"])
      test(`${lib}${theme} in a ${place}`, async ({ page }) => {
        const errors: string[] = [];
        page.on("pageerror", (error) => errors.push(error.message));
        const area = await open(page, `${lib}${theme}`, place);
        const content = area.locator(".kolom-content");
        const style = (selector: string, property: string) =>
          content.locator(selector).first().evaluate((e, p) => getComputedStyle(e).getPropertyValue(p), property);

        await test.step("all text is readable", async () => {
          for (const { text, color, background } of await texts(page, place))
            expect(ratio(color, background), `"${text}": ${color} on ${background}`).toBeGreaterThanOrEqual(4.5);
        });
        await test.step("the editor has measured the background really behind it", async () => {
          const measured = await area.locator(".kolom").evaluate((root) => {
            const probe = window.document.createElement("i");
            probe.style.color = "var(--kolom-auto-surface)";
            root.append(probe);
            const color = getComputedStyle(probe).color;
            probe.remove();
            return color;
          });
          const shown = (await texts(page, place)).find((t) => t.text === "bullet")!.background;
          const parts = (css: string) => css.match(/[\d.]+/g)!.slice(0, 3).map(Number);
          parts(measured).forEach((value, i) => expect(Math.abs(value - parts(shown)[i]), `${measured}, shown ${shown}`).toBeLessThanOrEqual(1));
        });
        await test.step("the library does not undo the look of the content", async () => {
          expect(parseFloat(await style("h2", "font-size"))).toBeCloseTo(parseFloat(await style("p", "font-size")) * 1.5, 0);
          expect(await style("h2", "font-weight")).toBe("700");
          expect(await style("ul", "list-style-type")).toBe("disc");
          expect(await style("ol", "list-style-type")).toBe("decimal");
          expect(parseFloat(await style("ul", "padding-left"))).toBeGreaterThan(20);
          expect(parseFloat(await style("p", "margin-bottom"))).toBeGreaterThan(5);
          expect(await style("a", "text-decoration-line")).toBe("underline");
          expect(await style("blockquote", "border-left-style")).toBe("solid");
          for (const cell of ["td", "th"]) {
            expect(await style(cell, "border-top-style")).toBe("solid");
            expect(await style(cell, "border-top-width")).toBe("1px");
            expect(parseFloat(await style(cell, "padding-left"))).toBeGreaterThan(5);
          }
          const box = (await content.locator("input[type=checkbox]").boundingBox())!;
          expect(box.width).toBeGreaterThan(11);
          expect(box.width).toBeLessThan(18);
        });
        await test.step("toolbar buttons keep their size", async () => {
          const sizes = await area.locator(".kolom-toolbar button").evaluateAll((all) => all.map((b) => b.getBoundingClientRect().height));
          expect(new Set(sizes)).toEqual(new Set([32]));
        });
        await test.step("popups work and stay readable", async () => {
          await content.getByText("bullet").click();
          await page.waitForTimeout(300);
          await page.keyboard.press("Control+k");
          const address = page.getByLabel("URL");
          await address.fill("not a link:");
          await page.keyboard.press("Escape");
          await expect(address).toHaveCount(0);
          await expect(area, "Escape closes the popup, not the dialog").toBeVisible();
          await area.locator(".kolom-toolbar").getByRole("button", { name: /^Table( \(|:|$)/ }).click();
          for (const { text, color, background } of await texts(page, place))
            expect(ratio(color, background), `popup "${text}"`).toBeGreaterThanOrEqual(4.5);
          const grid = area.locator(".kolom-size-cell");
          await grid.nth(9).click();
          await expect(content.locator("table")).toHaveCount(2);
          await page.keyboard.type("typed");
          await expect(content.locator("table").first()).toContainText("typed");
        });
        expect(errors).toEqual([]);
      });

for (const lib of ["tailwind3", "tailwind4", "shadcn", "mui", "bootstrap"])
  test(`${lib}: the order of the stylesheets does not matter`, async ({ page }) => {
    const look = async (query: string) => {
      const area = await open(page, query, "page");
      return area.locator(".kolom").evaluate((root) =>
        [...root.querySelectorAll(":scope, :scope *")].map((e) => {
          const s = getComputedStyle(e);
          const { width, height } = e.getBoundingClientRect();
          return [e.tagName, e.className.toString(), Math.round(width), Math.round(height), s.color, s.backgroundColor, s.font, s.margin, s.padding, s.border].join("|");
        }));
    };
    const after = await look(lib);
    expect(await look(`${lib}&cssfirst`)).toEqual(after);
  });
