import { expect, test, type Page } from "@playwright/test";
import { button, content, html, open, ratio } from "./helpers";

const row = (...cells: string[]) => `<tr>${cells.map((c) => `<td><p>${c}</p></td>`).join("")}</tr>`;
const table = `<table><tbody>${row("aa", "bb")}${row("cc", "dd")}</tbody></table>`;
const cell = (page: Page, text: string) => content(page).locator("td, th").filter({ hasText: new RegExp(`^${text}$`) });

async function dragCells(page: Page, from: string, to: string) {
  const [a, b] = [(await cell(page, from).boundingBox())!, (await cell(page, to).boundingBox())!];
  await page.mouse.move(a.x + 12, a.y + 14);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 8 });
  await page.mouse.up();
}
const choose = async (page: Page, name: string) => {
  await button(page, "Table").click();
  await page.getByRole("menuitem", { name, exact: true }).click();
};

test("a table is picked from the grid, filled with Tab, and grows", async ({ page }) => {
  await open(page, "media");
  await content(page).click();
  await button(page, "Table").click();
  await page.getByRole("button", { name: "2 × 2" }).hover();
  await expect(page.locator(".kolom-size-cell[data-on]")).toHaveCount(4);
  await page.getByRole("button", { name: "2 × 2" }).click();
  for (const text of ["a", "b", "c", "d"]) {
    await page.keyboard.type(text);
    await page.keyboard.press("Tab");
  }
  await page.keyboard.type("e");
  await expect(html(page)).toHaveText(
    "<table><tbody><tr><th><p>a</p></th><th><p>b</p></th></tr><tr><td><p>c</p></td><td><p>d</p></td></tr><tr><td><p>e</p></td><td><p></p></td></tr></tbody></table><p></p>");
});

test("the grid works with the keyboard only", async ({ page }) => {
  await open(page, "media");
  await button(page, "Table").focus();
  for (const key of ["Enter", "ArrowRight", "ArrowDown", "ArrowDown", "Enter"]) await page.keyboard.press(key);
  await expect(content(page).locator("tr")).toHaveCount(3);
  await expect(content(page).locator("th")).toHaveCount(2);
  await page.keyboard.type("x");
  await expect(html(page)).toContainText("<th><p>x</p></th>");
});

test("cells are selected by dragging, then merged, coloured and split", async ({ page }) => {
  await open(page, "media", table);
  await dragCells(page, "aa", "bb");
  await expect(content(page).locator(".selectedCell")).toHaveCount(2);
  await button(page, "Table").click();
  await page.getByRole("menuitem", { name: "Cell color" }).click();
  await page.locator(".kolom-popup .kolom-swatch").nth(3).click();
  await expect(content(page).locator("td[style*=background]")).toHaveCount(2);
  await choose(page, "Merge cells");
  await expect(html(page)).toContainText('colspan="2"');
  await expect(html(page)).toContainText("<p>aa</p><p>bb</p>");
  await choose(page, "Split cell");
  await expect(html(page)).not.toContainText("colspan");
});

test("Delete clears selected cells and undo brings them back", async ({ page }) => {
  await open(page, "media", table);
  await dragCells(page, "aa", "dd");
  await page.keyboard.press("Delete");
  await expect(content(page)).not.toContainText("aa");
  await page.keyboard.press("Control+z");
  await expect(html(page)).toHaveText(table);
});

test("a column is resized by dragging its border, and stays that size", async ({ page }) => {
  await open(page, "media", table);
  const box = (await cell(page, "aa").boundingBox())!;
  const [x, y] = [box.x + box.width, box.y + box.height / 2];
  await page.mouse.move(x - 2, y);
  await expect(content(page).locator(".column-resize-handle").first()).toBeVisible();
  await page.mouse.down();
  await page.mouse.move(x - 102, y, { steps: 5 });
  await page.mouse.up();
  const after = (await cell(page, "aa").boundingBox())!.width;
  expect(after).toBeGreaterThan(box.width - 104);
  expect(after).toBeLessThan(box.width - 96);
  await expect(html(page)).toHaveText(/<colgroup><col style="width: \d+px;"><col><\/colgroup>/);
  await open(page, "media", (await html(page).textContent())!);
  expect((await cell(page, "aa").boundingBox())!.width).toBeCloseTo(after, -0.5);
});

test("a read-only table cannot be resized", async ({ page }) => {
  await open(page, "media", table, "&readonly=1");
  const box = (await cell(page, "aa").boundingBox())!;
  await page.mouse.move(box.x + box.width - 2, box.y + 10);
  await expect(content(page).locator(".column-resize-handle")).toHaveCount(0);
});

test("a wide table scrolls inside the editor, not the page", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 700 });
  const wide = `<table><colgroup>${'<col style="width: 400px;">'.repeat(3)}</colgroup><tbody>${row("a", "b", "c")}</tbody></table>`;
  await open(page, "media", wide);
  const { editor, page: whole } = await page.evaluate(() => ({
    editor: document.querySelector(".kolom-content")!.scrollWidth - document.querySelector(".kolom-content")!.clientWidth,
    page: document.querySelector(".kolom")!.scrollWidth - document.querySelector(".kolom")!.clientWidth,
  }));
  expect([editor, whole]).toEqual([0, 0]);
});

test("text on coloured cells is readable in light and dark", async ({ page }) => {
  const colored = '<table><tbody><tr><td style="background-color: #111"><p>dark</p></td><td style="background-color: #ffff99"><p>light</p></td></tr></tbody></table>';
  for (const theme of ["light", "dark"]) {
    await open(page, "theme", colored, `&start=${theme}`);
    for (const text of ["dark", "light"]) {
      const [color, background] = await cell(page, text).evaluate((td) => {
        let inner: Element = td;
        while (inner.firstElementChild) inner = inner.firstElementChild;
        return [getComputedStyle(inner).color, getComputedStyle(td).backgroundColor];
      });
      expect(ratio(color, background), `${text} on ${theme}`).toBeGreaterThanOrEqual(4.5);
    }
  }
});

test("a click on a column's border changes nothing", async ({ page }) => {
  await open(page, "media", table);
  const box = (await cell(page, "aa").boundingBox())!;
  await page.mouse.move(box.x + box.width - 2, box.y + 12);
  await expect(content(page).locator(".column-resize-handle").first()).toBeVisible();
  await page.mouse.down();
  await page.mouse.up();
  await page.mouse.move(box.x + 60, box.y + 12);
  await page.mouse.move(box.x + 160, box.y + 12);
  await expect(page.getByTestId("count")).toHaveText("0");
  expect((await cell(page, "aa").boundingBox())!.width).toBe(box.width);
  await page.keyboard.type("x"); // the cursor is there
  await expect(html(page)).toHaveText(/aax|xbb/);
});

test("after Ctrl+A on a table alone, the table button colours every cell", async ({ page }) => {
  await open(page, "media", table);
  await content(page).click();
  await page.waitForTimeout(300);
  await page.keyboard.press("Control+a");
  await button(page, "Table").click();
  await page.getByRole("menuitem", { name: "Cell color" }).click();
  await page.locator(".kolom-popup .kolom-swatch").nth(3).click();
  await expect(content(page).locator("td[style*=background]")).toHaveCount(4);
});

test("copied cells keep their colour when pasted into other cells", async ({ page, browserName }) => {
  test.skip(browserName === "webkit", "The WebKit build for Windows loses data that any page puts on the clipboard");
  await open(page, "media", table.replace("<td><p>aa", '<td style="background-color: pink"><p>aa').replace("<td><p>bb", '<td style="background-color: pink"><p>bb'));
  await dragCells(page, "aa", "bb");
  await page.keyboard.press("Control+c");
  await cell(page, "cc").click();
  await page.waitForTimeout(300);
  await page.keyboard.press("Control+v");
  await expect(content(page).locator("td[style*=background]")).toHaveCount(4);
  await expect(html(page)).not.toContainText("<mark");
});

test("crooked tables with huge spans do not freeze the page", async ({ page }) => {
  await open(page, "media", "<p>x</p>");
  await content(page).click();
  const time = await content(page).evaluate((element) => {
    const data = new DataTransfer();
    data.setData("text/html", `<table>${"<tr><td rowspan=1000 colspan=100>a</td></tr>".repeat(150)}</table><table><tr>${"<td>a</td>".repeat(1000)}</tr>${"<tr><td>b</td></tr>".repeat(1000)}</table>`);
    // Firefox leaves the data out of events made by a script.
    const event = new ClipboardEvent("paste", { bubbles: true, cancelable: true });
    Object.defineProperty(event, "clipboardData", { value: data });
    const start = performance.now();
    element.dispatchEvent(event);
    return performance.now() - start;
  });
  expect(time).toBeLessThan(3000);
  await expect(content(page)).toContainText("ab");
});

test("copied cells go into a cell that spans more rows", async ({ page, browserName }) => {
  test.skip(browserName === "webkit", "The WebKit build for Windows loses data that any page puts on the clipboard");
  await open(page, "media", `<p>Figures for each region</p>${table}<p>and</p><table><tbody><tr><td rowspan="2"><p>MM</p></td><td><p>b1</p></td></tr><tr><td><p>b2</p></td></tr></tbody></table>`);
  await dragCells(page, "aa", "bb");
  await page.keyboard.press("Control+c");
  await cell(page, "MM").click();
  await page.waitForTimeout(300);
  await page.keyboard.press("Control+v");
  await expect(content(page).locator("table").nth(1).locator("tr").first().locator("td")).toHaveText(["aa", "bb"]);
  await expect(content(page).locator("table").nth(1).locator("tr").nth(1).locator("td")).toHaveText(["", "b2"]);
  await expect(content(page).locator("table")).toHaveCount(2);
});
