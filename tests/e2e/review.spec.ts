import { expect, test, type Page } from "@playwright/test";
import { button, content, html, open, selectText } from "./helpers";

const short = async (page: Page) => (await html(page).textContent())!.replace(/ (class|data-author|data-time)="[^"]*"/g, "");
const expectShort = (page: Page, value: string) => expect.poll(() => short(page)).toBe(value);
const popup = (page: Page) => page.locator(".kolom-popup");

async function cursorAfter(page: Page, text: string) {
  await selectText(page, text);
  await page.evaluate(() => getSelection()!.collapseToEnd());
  await page.waitForTimeout(80);
}

test("tracked typing and deleting", async ({ page }) => {
  await open(page, "toolbar", "<p>one two three</p>", "&track=Rahim");
  await cursorAfter(page, "two");
  await page.keyboard.type(" and", { delay: 30 });
  await expectShort(page, "<p>one two<ins> and</ins> three</p>");
  for (let i = 0; i < 6; i++) await page.keyboard.press("Backspace", { delay: 20 });
  await expectShort(page, "<p>one t<del>wo</del> three</p>");
  await page.keyboard.type("en", { delay: 30 });
  await expectShort(page, "<p>one t<ins>en</ins><del>wo</del> three</p>");
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await page.keyboard.type("new", { delay: 30 });
  await expectShort(page, "<p>one t<ins>en</ins><del>wo</del> three</p><p><ins>new</ins></p>");
});

test("tracked: deleting a word, a selection and forward", async ({ page }) => {
  await open(page, "toolbar", "<p>one two three four</p>", "&track=Rahim");
  await cursorAfter(page, "one");
  for (let i = 0; i < 4; i++) await page.keyboard.press("Delete", { delay: 20 });
  await expectShort(page, "<p>one<del> two</del> three four</p>");
  await selectText(page, "three");
  await page.keyboard.type("3");
  await expectShort(page, "<p>one<del> two</del> <del>three</del><ins>3</ins> four</p>");
  await page.keyboard.press("ControlOrMeta+z");
  await expectShort(page, "<p>one<del> two</del> three four</p>");
});

test("tracked: the review panel moves, accepts and rejects", async ({ page }) => {
  const [ins, del] = ["ins", "del"].map((tag) => `<${tag} class="kolom-${tag}" data-author="Sumi" data-time="2026-12-25T10:00Z">${tag}</${tag}>`);
  await open(page, "toolbar", `<p>one ${ins} two ${del}</p>`, "&track=Rahim");
  await content(page).click();
  await page.waitForTimeout(300);
  await button(page, "Review changes").click();
  await popup(page).getByRole("button", { name: "Next change" }).click();
  await expect(popup(page).getByRole("status")).toContainText(/(Added|Deleted): Sumi/);
  await popup(page).getByRole("button", { name: "Reject all" }).click();
  await expectShort(page, "<p>one &nbsp;two del</p>");
  await expect(popup(page).getByRole("status")).toHaveText("No changes");
  await expect(popup(page).getByRole("button", { name: "Accept", exact: true })).toBeDisabled();
});

test("tracked: Bangla from an input method", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "needs the Chrome DevTools Protocol");
  await open(page, "toolbar", "<p>আমি যাই</p>", "&track=Rahim");
  await cursorAfter(page, "আমি");
  const cdp = await page.context().newCDPSession(page);
  const compose = async (...steps: string[]) => {
    for (const text of steps) {
      await cdp.send("Input.imeSetComposition", { text, selectionStart: text.length, selectionEnd: text.length });
      await page.waitForTimeout(30);
    }
    await cdp.send("Input.insertText", { text: steps.at(-1)! });
    await page.waitForTimeout(200);
  };
  await page.keyboard.type(" ");
  await compose("ব", "বা", "বাং", "বাংলা");
  await expectShort(page, "<p>আমি<ins> বাংলা</ins> যাই</p>");
  await compose("য়", "য়");
  await expectShort(page, "<p>আমি<ins> বাংলায়</ins> যাই</p>");
  await selectText(page, "যাই");
  await compose("গ", "গা", "গাই");
  await expectShort(page, "<p>আমি<ins> বাংলায়</ins> <del>যা</del><ins>গা</ins>ই</p>");
  await page.keyboard.type("!");
  await expectShort(page, "<p>আমি<ins> বাংলায়</ins> <del>যা</del><ins>গা</ins>ই<ins>!</ins></p>");
});

test("a comment is written, answered, resolved and opened from the list", async ({ page }) => {
  await open(page, "toolbar", "<p>one two three</p>", "&comments");
  await selectText(page, "two");
  await page.waitForTimeout(300);
  await page.locator(".kolom-selection-toolbar").getByRole("button", { name: "Comment" }).click();
  await page.keyboard.type("<img src=x> Why?");
  await popup(page).getByRole("button", { name: "Send" }).click();
  await expect(page).toHaveTitle('[[false,"<img src=x> Why?"]]');
  await expect(html(page)).toContainText('data-comment="');
  await expect(page.locator(".kolom-comment-open")).toHaveText("two");
  await page.locator(".kolom-comment-open").click();
  await expect(popup(page)).toContainText("Rahim");
  await expect(popup(page)).toContainText("<img src=x> Why?");
  await popup(page).getByRole("textbox").fill("Because");
  await popup(page).getByRole("textbox").press("ControlOrMeta+Enter");
  await expect(page).toHaveTitle('[[false,"<img src=x> Why?","Because"]]');
  await popup(page).getByRole("button", { name: "Mark as done" }).click();
  await expect(popup(page)).toHaveCount(0);
  await expect(page.locator(".kolom-comment-open")).toHaveCount(0);
  await content(page).press("Home");
  await button(page, "Comment").click();
  await popup(page).getByRole("button", { name: /Why/ }).click();
  await popup(page).getByRole("button", { name: "Delete" }).click();
  await expect(html(page)).toHaveText("<p>one two three</p>");
  await expect(page).toHaveTitle("[]");
});

test("typing goes on inside commented text, and a read-only editor still shows comments", async ({ page }) => {
  const threads = JSON.stringify([{ id: "a", isResolved: false, messages: [{ id: "m", author: { id: "2", name: "Sumi" }, text: "Hm", time: "x" }] }]);
  const query = `&comments=${encodeURIComponent(threads)}`;
  const saved = '<p>one <span class="kolom-comment" data-comment="a">two</span></p>';
  await open(page, "toolbar", saved, query);
  await cursorAfter(page, "tw");
  await page.keyboard.type("x");
  await expect(html(page)).toHaveText('<p>one <span class="kolom-comment" data-comment="a">twxo</span></p>');
  await open(page, "toolbar", saved, `${query}&readonly`);
  await page.locator(".kolom-comment-open").click();
  await expect(popup(page)).toContainText("Sumi");
  await expect(popup(page).getByRole("button", { name: "Delete" })).toHaveCount(0);
});
