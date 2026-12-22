import { parseColor } from "../core/color";
import { disarm } from "../core/inert";
import { toPixels } from "../core/tidy";
import { rebuildWordLists } from "./word-lists";

const headings = "h1, h2, h3, h4, h5, h6";
const blocks = `p, div, section, article, ul, ol, li, blockquote, pre, ${headings}`;
// The standard fonts of Google Docs, Sheets, Excel and Word on the web.
const standardFont = /^"?(Arial|Aptos|Calibri)\b/;
const standardSize = /^1[012]pt$/;
const formatting = ["color", "background-color", "font-weight", "font-style", "text-decoration", "text-align"];

const all = (root: ParentNode, selector: string) => [...root.querySelectorAll<HTMLElement>(selector)];
const unwrap = (element: Element) => element.replaceWith(...element.childNodes);

function removeStyles(element: HTMLElement, ...names: string[]): void {
  for (const name of names) element.style.removeProperty(name);
}

/**
 * Excel and Word keep some formatting in classes of their own. Rules for elements and for Word's built-in
 * classes only hold the standard font of the source document, so they are left out.
 */
function applyClasses(document: Document): void {
  const found = new Map<HTMLElement, Map<string, string>>();
  for (const sheet of document.styleSheets)
    for (const { selectorText, style } of sheet.cssRules as Iterable<Partial<CSSStyleRule>>) {
      if (!selectorText || !style) continue;
      const own = selectorText.split(",").filter((part) => /^\s*\w*\.(?!Mso|western\b|cjk\b|ctl\b)[\w-]+\s*$/i.test(part));
      if (!own.length) continue;
      for (const element of all(document, own.join())) {
        const values = found.get(element) ?? new Map<string, string>();
        for (const name of formatting) if (style.getPropertyValue(name)) values.set(name, style.getPropertyValue(name));
        if (style.display === "none") values.set("display", "none");
        found.set(element, values);
      }
    }
  for (const [element, values] of found)
    for (const [name, value] of values) if (!element.style.getPropertyValue(name)) element.style.setProperty(name, value);
}

function cleanWord(document: Document): void {
  for (const element of document.querySelectorAll("*")) {
    if (!element.localName.includes(":")) continue; // <o:p> and others
    if (element.textContent!.trim()) unwrap(element);
    else element.remove();
  }
  for (const element of all(document, "xml, .EOP, .MsoCommentReference, a.msocomanchor")) element.remove();
  for (const element of all(document, "br, div")) {
    const style = element.getAttribute("style") ?? "";
    if (element.matches("br") ? /page-break-before:\s*always|mso-break-type/i.test(style) : /mso-element:\s*comment/i.test(style))
      element.remove();
  }
  rebuildWordLists(document);
  for (const link of all(document, "a[href^='#_ftn'], a[href^='#_edn']")) unwrap(link); // the notes stay behind
  for (const title of all(document, "p.MsoTitle")) {
    const heading = document.createElement("h1");
    heading.style.textAlign = title.style.textAlign;
    heading.append(...title.childNodes);
    title.replaceWith(heading);
  }
  for (const line of all(document, "p.MsoQuote, p.MsoIntenseQuote")) {
    const before = line.previousElementSibling;
    const quote = before?.matches("blockquote") ? before : document.createElement("blockquote");
    if (quote !== before) line.before(quote);
    quote.append(line);
  }
}

function cleanGoogleDocs(document: Document): void {
  const wrapper = document.querySelector("[id^='docs-internal-guid']");
  if (!wrapper) return;
  // An empty line is a line break between blocks.
  for (const br of all(wrapper, ":scope > br")) br.replaceWith(document.createElement("p"));
  for (const { style } of all(wrapper, "span")) if (/^(super|sub)$/.test(style.verticalAlign)) style.fontSize = "";
  unwrap(wrapper);
  for (const br of all(document.body, ":scope > br")) br.remove();
}

/** Removes what text looks like when nobody has formatted it. */
function removeDefaults(document: Document): void {
  const isDocs = !!document.querySelector("[id^='docs-internal-guid']");
  for (const { style } of all(document, `${isDocs ? "span, li, " : ""}[data-sheets-root], .TextRun, table, tr, td, th`)) {
    if (parseColor(style.color)?.slice(0, 3).every((part) => part === 0)) style.color = "";
    if (standardFont.test(style.fontFamily)) style.fontFamily = "";
    if (standardSize.test(style.fontSize)) style.fontSize = "";
  }
}

/** Removes the looks of the page the text comes from. Formatting of a piece of text stays. */
function removeLooks(document: Document): void {
  for (const element of all(document, "[style]")) {
    // Chrome and Safari write the computed style of the page on the outer elements, which includes this property.
    if (element.matches(blocks) || element.style.cssText.includes("-webkit-text-stroke-width"))
      removeStyles(element, "color", "background-color", "font-size", "font-family");
    if (element.matches(headings)) removeStyles(element, "font-weight");
    if (element.closest(headings)) removeStyles(element, "font-size", "font-family");
    if (element.closest("a[href]")) removeStyles(element, "color", "background-color", "text-decoration");
    if (element.style.marginLeft && element.matches(`p, ${headings}`))
      element.style.marginLeft = `${toPixels(element.style.marginLeft)}px`;
  }
}

/** Task lists from Google Docs and from pages that use real checkboxes. */
function markChecklists(document: Document): void {
  const box = (item: Element) => {
    const input = item.querySelector<HTMLInputElement>("input[type=checkbox]");
    return input?.closest("li") === item ? input : null;
  };
  for (const list of all(document, "ul")) {
    const items = [...list.children].filter((child) => child.matches("li"));
    if (!items.some((item) => item.matches("[role=checkbox]") || box(item))) continue;
    list.className = "kolom-checklist";
    for (const item of items) {
      const input = box(item);
      item.setAttribute("data-checked", String(input ? input.checked : item.getAttribute("aria-checked") === "true"));
      (input ?? item.querySelector("img[aria-roledescription=checkbox]"))?.remove();
    }
  }
}

/** Someone who copies one cell of a spreadsheet wants its text, not a table. */
function unwrapSingleCell(document: Document): void {
  const cells = document.querySelectorAll<HTMLElement>("td, th");
  if (cells.length !== 1 || document.body.textContent!.trim() !== cells[0].textContent!.trim()) return;
  const text = document.createElement("span");
  text.style.cssText = cells[0].style.cssText;
  removeStyles(text, "background-color");
  text.append(...cells[0].childNodes);
  document.body.replaceChildren(text);
}

/**
 * Turns HTML from Word, Excel, Google Docs and web pages into plain HTML with the formatting this editor supports.
 * A copy from this editor is `own` and needs none of this.
 */
export function cleanPastedHTML(html: string): { html: string; own: boolean } {
  const inert = document.implementation.createHTMLDocument("");
  inert.documentElement.innerHTML = html;
  disarm(inert);
  if (inert.querySelector("[data-pm-slice]")) return { html: inert.body.innerHTML, own: true };

  const isSheet = /office:excel|Excel\.Sheet|google-sheets|data-sheets/i.test(html);
  // First, because it reads Word's own properties, which browsers drop from a style once it changes.
  cleanWord(inert);
  removeLooks(inert);
  applyClasses(inert);
  for (const element of all(inert, "style, script, [hidden], [style*=display]"))
    if (element.matches("style, script, [hidden]") || element.style.display === "none") element.remove();
  removeDefaults(inert);
  cleanGoogleDocs(inert);
  markChecklists(inert);
  if (isSheet) unwrapSingleCell(inert);
  return { html: inert.body.innerHTML, own: false };
}
