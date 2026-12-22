import { expect, test, type Page } from "@playwright/test";
import { content as editorText, open as openCase } from "./helpers";

const open = async (page: Page, query = "") => {
  await page.goto(`/?case=theme&html=${encodeURIComponent("<p>Text</p>")}${query}`);
  await page.locator(".kolom").waitFor();
};

/** What the editor thinks, next to what the page really shows. */
const state = (page: Page) =>
  page.evaluate(() => {
    const root = document.querySelector<HTMLElement>(".kolom")!;
    const probe = document.createElement("i");
    root.append(probe);
    const resolve = (css: string) => {
      probe.style.color = css;
      return getComputedStyle(probe).color;
    };
    const result = {
      scheme: root.dataset.kolomScheme,
      surface: resolve("var(--kolom-surface, var(--kolom-auto-surface))"),
      accent: resolve("var(--kolom-accent, var(--kolom-auto-accent))"),
      text: getComputedStyle(root).color,
    };
    probe.remove();
    return result;
  });

const luminance = (css: string) => {
  const [r, g, b] = css.match(/[\d.]+/g)!.map((v) => {
    const c = Number(v) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a: string, b: string) => {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

test("starts light and switches with each method", async ({ page }) => {
  await open(page);
  expect(await state(page)).toMatchObject({ scheme: "light", surface: "rgb(255, 255, 255)" });
  for (const [id, scheme, surface] of [
    ["dark-class", "dark", "rgb(11, 15, 25)"],
    ["sepia", "light", "rgb(244, 236, 216)"],
    ["bootstrap", "dark", "rgb(33, 37, 41)"],
    ["light", "light", "rgb(255, 255, 255)"],
  ]) {
    await page.locator(`#${id}`).click();
    await expect.poll(() => state(page)).toMatchObject({ scheme, surface });
    const s = await state(page);
    expect(ratio(s.accent, s.surface), `${id} accent`).toBeGreaterThanOrEqual(4.5);
    expect(ratio(s.text, s.surface), `${id} text`).toBeGreaterThanOrEqual(4.5);
  }
});

test("starts dark when the page is already dark", async ({ page }) => {
  await open(page, "&start=dark");
  expect(await state(page)).toMatchObject({ scheme: "dark", surface: "rgb(11, 15, 25)" });
});

test("animated switch ends on the final colour", async ({ page }) => {
  await open(page);
  await page.locator("#animate").click();
  await page.locator("#dark-class").click();
  await expect.poll(() => state(page)).toMatchObject({ scheme: "dark", surface: "rgb(11, 15, 25)" });
});

test("dark section on a light page is dark", async ({ page }) => {
  await open(page, "&section=dark");
  expect(await state(page)).toMatchObject({ scheme: "dark", surface: "rgb(20, 20, 40)" });
});

test("color-scheme: dark with no background set anywhere is dark", async ({ page }) => {
  await open(page, "&start=scheme");
  expect(await state(page)).toMatchObject({ scheme: "dark" });
});

test("system theme change is followed", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await open(page, "&start=system");
  expect(await state(page)).toMatchObject({ scheme: "light" });
  await page.emulateMedia({ colorScheme: "dark" });
  await expect.poll(() => state(page)).toMatchObject({ scheme: "dark" });
});

test("--kolom-accent set by the app is used unchanged", async ({ page }) => {
  await open(page, "&accent=1");
  expect((await state(page)).accent).toBe("rgb(250, 240, 200)");
});

test("theme='dark' on a light page gives a dark surface and light text", async ({ page }) => {
  await open(page, "&theme=dark");
  const s = await state(page);
  expect(s.scheme).toBe("dark");
  expect(ratio(s.text, s.surface)).toBeGreaterThanOrEqual(7);
  expect(await page.locator(".kolom").evaluate((e) => getComputedStyle(e).backgroundColor)).toBe(s.surface);
});

for (const layer of ["unlayered", "layered"])
  test(`${layer} reset keeps headings and paragraph spacing`, async ({ page }) => {
    await page.goto(`/?case=theme&reset=${layer}&html=${encodeURIComponent("<p>a</p><h2>b</h2><p>c</p>")}`);
    const gap = await page.locator(".kolom-content p").first().evaluate((e) => getComputedStyle(e).marginBottom);
    expect(gap).toBe("12px");
    const heading = await page.locator(".kolom-content h2").evaluate((e) => {
      const { fontSize, fontWeight } = getComputedStyle(e);
      return { fontSize, fontWeight };
    });
    expect(heading).toEqual({ fontSize: "24px", fontWeight: "700" });
  });

test("destroy stops all theme listeners", async ({ page }) => {
  await open(page);
  const surface = () => page.evaluate(() => (window as unknown as { detachedRoot: HTMLElement }).detachedRoot.style.getPropertyValue("--kolom-auto-surface"));
  await page.evaluate(() => ((window as unknown as { detachedRoot: HTMLElement }).detachedRoot = document.querySelector<HTMLElement>(".kolom")!));
  const before = await surface();
  await page.locator("#unmount").click();
  await page.locator("#dark-class").click();
  await page.waitForTimeout(100);
  expect(await surface()).toBe(before);
});

test("white text shows as white, and adaptColors makes it readable", async ({ page }) => {
  const white = '<p><span style="color: rgb(255, 255, 255);">white</span></p>';
  for (const [query, expected] of [["", "rgb(255, 255, 255)"], ["&adapt=on", null]] as const) {
    await openCase(page, "toolbar", white, query);
    const color = await editorText(page).getByText("white").evaluate((e) => getComputedStyle(e).color);
    if (expected) expect(color).toBe(expected);
    else expect(color).not.toBe("rgb(255, 255, 255)");
  }
});
