import { expect, test } from "@playwright/test";
import { button, content, expectHTML } from "./helpers";

test("the element takes attributes and options, fires events, and is part of its form", async ({ page }) => {
  await page.goto("/element.html");
  await page.waitForFunction("window.ready");
  await expect(content(page)).toHaveText("start");
  await expect(button(page, "Thick")).toBeVisible();
  await expect(button(page, "Italic")).toBeVisible();
  await expect(page.locator(".kolom-toolbar button")).toHaveCount(3);
  await content(page).click();
  await page.keyboard.press("End");
  await page.keyboard.type("ed");
  await expect(page.locator("#log")).toHaveText("ii");
  await page.getByRole("button", { name: "Send" }).focus();
  await expect(page.locator("#log")).toHaveText("iic");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.locator("#log")).toHaveText("<p>started</p>");
  await page.getByRole("button", { name: "Reset" }).click();
  await expect(content(page)).toHaveText("start");
});

test("the element keeps its text when it is moved, and follows its properties", async ({ page }) => {
  await page.goto("/element.html");
  await page.waitForFunction("window.ready");
  const result = await page.evaluate(() => {
    const element = document.querySelector("kolom-kit")!;
    element.value = "<p>new</p><script>1</script>";
    document.body.append(element); // moved
    const moved = element.value;
    element.setAttribute("readonly", "");
    const readOnly = element.editor!.isReadOnly;
    element.removeAttribute("readonly");
    element.options = { toolbar: false };
    const other = document.createElement("kolom-kit");
    other.value = "<p>made</p>";
    document.body.append(other);
    const made = other.value;
    other.remove();
    return { moved, readOnly, after: element.editor!.isReadOnly, value: element.value, made, removed: other.value, editor: other.editor, log: document.querySelector("#log")!.textContent };
  });
  expect(result).toEqual({ moved: "<p>new</p>", readOnly: true, after: false, value: "<p>new</p>", made: "<p>made</p>", removed: "<p>made</p>", editor: null, log: "" });
  await expect(page.locator(".kolom")).toHaveCount(1);
});

test("the Vue component works with v-model", async ({ page }) => {
  await page.goto("/vue.html");
  await content(page).click();
  await page.waitForTimeout(300);
  await page.keyboard.press("Home");
  await page.keyboard.type("re");
  await expectHTML(page, "<p>restart</p>");
  await expect(page.getByTestId("count")).toHaveText("2");
  await page.locator("#external").click();
  await expect(content(page)).toHaveText("external");
  await expect(page.getByTestId("count")).toHaveText("2");
  await page.locator("#run").click();
  await expect(page.getByTestId("html")).toContainText("<hr>");
  await page.locator("#readonly").click();
  await expect(content(page)).toHaveAttribute("aria-readonly", "true");
  await page.locator("#unmount").click();
  await expect(page.locator(".kolom")).toHaveCount(0);
});
