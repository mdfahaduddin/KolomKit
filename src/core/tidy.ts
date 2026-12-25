// Rearranges HTML from other editors before it is read, so that it fits this editor's document structure.
import { maxWidth } from "./safe";

const textBlock = "p, h1, h2, h3, h4, h5, h6";
const block = `${textBlock}, ul, ol, div, table, figure, blockquote, pre, hr, img, iframe, details, summary, aside`;

/** Text that shows. A non-breaking space does. */
const visible = /[^ \t\r\n]/;
const lines = `${textBlock}, li, td, th`;

/** The line break a block ends with, if any. Browsers do not show it: there is nothing after it. */
function lastBreak(block: Element): Element | null {
  let last: Node | null = block;
  while (last?.hasChildNodes()) {
    last = last.lastChild;
    while (last && last.nodeType === 3 && !visible.test(last.textContent!) && last.previousSibling) last = last.previousSibling;
  }
  const element = last as Element | null;
  return element?.nodeName === "BR" && element.closest(lines) === block ? element : null;
}

const container = `${block}, li, td, th, tr, tbody, thead, tfoot, center, section, article`;

/** What stands before or after a break on its line: nothing, something in the line, or another block. */
function beside(br: Element, root: Node, side: "previousSibling" | "nextSibling"): "nothing" | "line" | "block" {
  for (let at: Node = br; ; at = at.parentNode!) {
    for (let next = at[side]; next; next = next[side]) {
      if (next.nodeType === 3 && visible.test(next.textContent!)) return "line";
      if (next.nodeType !== 1) continue;
      const element = next as Element;
      if (element.matches(container) || element.querySelector(container)) return "block";
      if (element.matches("br, input") || element.querySelector("br, input") || element.textContent) return "line";
    }
    if (at.parentNode === root || (at.parentNode as Element).matches(container)) return "nothing";
  }
}

/**
 * Browsers do not show a break at the end of a line of text. Alone between blocks it is a blank line, which many
 * editors save as `<p><br></p>` or `<div><br></div>`. Here both would count as one line more.
 */
function tidyBreaks(root: HTMLElement, document: Document): void {
  for (const br of root.querySelectorAll("br")) {
    if (br.closest("pre")) continue;
    const after = beside(br, root, "nextSibling");
    if (after === "line") continue;
    const before = beside(br, root, "previousSibling");
    const around = br.parentElement!.closest(container);
    const isOnlyChild = before === "nothing" && after === "nothing" && around?.matches("li, td, th");
    if (before === "line" || isOnlyChild || br.className || br.closest(textBlock)) br.remove();
    else br.replaceWith(document.createElement("p"));
  }
}

/** The opposite, for saving: a break someone added at the end shows only when another one follows it. */
export function doubleLastBreaks(dom: ParentNode): void {
  for (const block of dom.querySelectorAll(lines)) {
    const last = lastBreak(block);
    last?.after(last.cloneNode());
  }
}

/** Many editors save an image inside a paragraph, which would stay behind, empty. */
function tidyImages(dom: ParentNode, document: Document): void {
  for (const paragraph of dom.querySelectorAll("p")) {
    if (!paragraph.querySelector("img") || paragraph.textContent!.trim()) continue;
    const figure = document.createElement("figure");
    figure.style.textAlign = paragraph.style.textAlign;
    figure.append(...paragraph.childNodes);
    paragraph.replaceWith(figure);
  }
}

/** The title of a section comes first, and is one line of text. */
function tidySections(dom: ParentNode, document: Document, own: boolean): void {
  // Without a title, the first text would become it. A copy from this editor can start in the middle of a section.
  if (!own)
    for (const section of dom.querySelectorAll("details:not(:has(> summary))")) section.prepend(document.createElement("summary"));
  for (const title of dom.querySelectorAll("details > summary")) {
    const section = title.parentElement!;
    if (section.querySelector(":scope > summary") === title && section.firstElementChild !== title) section.prepend(title);
    for (const block of [...title.querySelectorAll(`${textBlock}, div`)].reverse()) block.replaceWith(...block.childNodes);
  }
}

/** Google Docs and old editors write a nested list next to the item it belongs to, not inside it. */
function tidyNestedLists(dom: ParentNode, document: Document): void {
  for (const list of dom.querySelectorAll(":is(ul, ol) > :is(ul, ol)")) {
    const before = list.previousElementSibling;
    if (before?.matches("li")) before.append(list);
    else {
      const item = document.createElement("li");
      list.before(item);
      item.append(document.createElement("p"), list);
    }
  }
}

/** List items start with text. Without it, the list would end at an item that starts with something else. */
function tidyListItems(dom: ParentNode, document: Document): void {
  for (const item of dom.querySelectorAll("li")) {
    if (item.firstElementChild?.matches(textBlock)) continue;
    const first = item.querySelector("img, iframe, table");
    if (!first) continue;
    const before = document.createRange();
    before.setStart(item, 0);
    before.setEndBefore(first);
    if (!before.toString().trim()) item.prepend(document.createElement("p"));
  }
}

const fontSizes = ["", "10px", "13px", "", "18px", "24px", "32px", "48px"];

/** "5" is a size, "+2" is relative to the normal size, which is 3. */
const fontSize = (size: string) =>
  fontSizes[Math.min(Math.max(/^[+-]/.test(size) ? 3 + Number(size) : Number(size), 0), 7)] ?? "";

/** LibreOffice and old pages use `<font>`. One element can hold several of its attributes. */
function tidyFonts(dom: ParentNode, document: Document): void {
  for (const font of dom.querySelectorAll("font")) {
    const span = document.createElement("span");
    span.style.color = font.getAttribute("color") ?? "";
    span.style.fontFamily = font.getAttribute("face") ?? "";
    span.style.fontSize = fontSize(font.getAttribute("size") ?? "");
    span.style.cssText += font.style.cssText;
    span.append(...font.childNodes);
    font.replaceWith(span);
  }
}

const unitSizes: Record<string, number> = { px: 1, "": 1, pt: 4 / 3, pc: 16, in: 96, cm: 96 / 2.54, mm: 96 / 25.4 };

/** A length in whole pixels, or 0 if it depends on something else, like a percentage. */
export function toPixels(length: string): number {
  // Short, and a pattern without overlapping parts, so a long value cannot take long to check.
  if (length.length > 30) return 0;
  const [, number, unit] = /^(\d+(?:\.\d+)?|\.\d+)(px|pt|pc|in|cm|mm|)$/.exec(length.trim()) ?? [];
  return number ? Math.round(Number(number) * unitSizes[unit]) : 0;
}
const pixels = (element: HTMLElement) => toPixels(element.style.width || element.getAttribute("width") || "");

/** The width of each column from the `<col>` elements, or 0. */
const columnWidths = (table: HTMLTableElement): number[] =>
  [...table.querySelectorAll<HTMLTableColElement>(":scope > colgroup > col, :scope > col")].flatMap((col) =>
    Array<number>(Math.min(col.span, 100)).fill(pixels(col)));

/** How many missing cells one document can get. Without a limit, a few crooked rows could freeze the page. */
const mostPadding = 20_000;
const mostColumns = 2000;
/** Places in one table, including those merged cells cover, so that a few huge rowspans cannot freeze the page. */
const mostPlaces = 100_000;

/**
 * Makes every row equally long and every merged cell fit, the way browsers show the table. Returns the number
 * of cells added, or null if that would be more than `allowed`.
 */
function evenOut(table: HTMLTableElement, document: Document, allowed: number): number | null {
  const rows = [...table.rows];
  /** For each column, the number of rows below that a cell above still covers. */
  const covered: number[] = [];
  const places: { cell: HTMLTableCellElement; column: number }[] = [];
  const ends: number[][] = [];
  for (const [i, row] of rows.entries()) {
    const free = (column: number) => !covered[column];
    let column = 0;
    const next: [number, number][] = [];
    for (const cell of row.cells) {
      while (!free(column)) column++;
      let colspan = 1;
      while (colspan < Math.min(cell.colSpan, 100) && free(column + colspan)) colspan++;
      const rowspan = Math.min(Math.max(cell.rowSpan, 1), rows.length - i);
      cell.setAttribute("colspan", String(colspan));
      cell.setAttribute("rowspan", String(rowspan));
      places.push({ cell, column });
      for (let end = column + colspan; column < end; column++) next.push([column, rowspan]);
    }
    for (const [at, rowspan] of next) covered[at] = rowspan;
    for (let at = 0; at < covered.length; at++) covered[at] ??= 0;
    ends.push(covered.flatMap((left, at) => (left ? [at] : [])));
    covered.forEach((left, at) => (covered[at] = Math.max(left - 1, 0)));
    if (covered.length > mostColumns || (i + 1) * covered.length > mostPlaces) return null;
  }
  const width = covered.length;
  const padding = ends.reduce((sum, taken) => sum + width - taken.length, 0);
  if (padding > allowed) return null;

  for (const [i, taken] of ends.entries()) {
    const tag = rows[i].cells.length && [...rows[i].cells].every((cell) => cell.tagName === "TH") ? "th" : "td";
    const used = new Set(taken);
    for (let column = 0; column < width; column++) {
      if (used.has(column)) continue;
      const cell = document.createElement(tag) as HTMLTableCellElement;
      rows[i].append(cell);
      places.push({ cell, column });
    }
  }

  const widths = columnWidths(table);
  if (!widths.some(Boolean))
    for (const { cell, column } of places) if (cell.colSpan === 1) widths[column] ||= pixels(cell);
  if (widths.some(Boolean))
    for (const { cell, column } of places)
      cell.setAttribute("data-colwidth", Array.from({ length: cell.colSpan }, (_, i) => widths[column + i] || 0).join());
  return padding;
}

function tidyTables(dom: ParentNode, document: Document): void {
  let allowed = mostPadding;
  for (const table of dom.querySelectorAll("table")) {
    if (table.caption?.textContent!.trim() || table.caption?.querySelector("img")) {
      const text = document.createElement(table.caption.querySelector(block) ? "div" : "p");
      text.append(...table.caption.childNodes);
      table.before(text);
    }
    table.caption?.remove();
    if (![...table.rows].some((row) => row.cells.length)) {
      table.remove();
      continue;
    }
    tidyBackgrounds(table);
    for (const row of table.rows) for (const cell of row.cells) tidyCell(cell, document);

    const rows = [...table.rows]; // the header first and the footer last, wherever they were written
    const added = evenOut(table, document, allowed);
    if (added === null) {
      // Nobody made this as a table. Its text is kept as lines.
      const lines = document.createElement("div");
      for (const row of rows)
        for (const cell of row.cells) {
          const line = document.createElement("div");
          line.append(...cell.childNodes);
          lines.append(line);
        }
      table.replaceWith(lines);
      continue;
    }
    allowed -= added;
    const body = document.createElement("tbody");
    body.append(...rows);
    table.replaceChildren(body);
  }
}

/**
 * Moves backgrounds of the table and its rows to the cells, as `bgcolor`. Left in a style, they would be read as
 * highlighting of all the text inside.
 */
function tidyBackgrounds(table: HTMLTableElement): void {
  const take = (element: HTMLElement) => {
    const color = element.style.backgroundColor || element.getAttribute("bgcolor") || "";
    element.style.background = "";
    return /^([\da-f]{3}|[\da-f]{6})$/i.test(color) ? `#${color}` : color; // old pages leave out the #
  };
  const ofTable = take(table);
  for (const row of table.rows) {
    const section = row.parentElement!;
    const ofRow = take(row) || (section === table ? "" : section.style.backgroundColor) || ofTable;
    for (const cell of row.cells) {
      const color = take(cell) || ofRow;
      if (color) cell.setAttribute("bgcolor", color);
    }
  }
  for (const section of table.children) (section as HTMLElement).style.background = "";
}

/** Here alignment and direction belong to the text in a cell, not to the cell. */
function tidyCell(cell: HTMLTableCellElement, document: Document): void {
  const widths = cell.getAttribute("data-colwidth");
  if (widths && !widths.split(",").every((w) => /^\d{1,4}$/.test(w) && Number(w) <= maxWidth)) cell.removeAttribute("data-colwidth");
  const align = cell.style.textAlign || cell.getAttribute("align");
  const dir = cell.getAttribute("dir") ?? cell.parentElement!.getAttribute("dir") ?? cell.closest("table")!.getAttribute("dir");
  if (!align && !dir) return;
  const children = [...cell.children] as HTMLElement[];
  if (!children.some((child) => child.matches(block))) {
    const text = document.createElement("p");
    text.append(...cell.childNodes);
    cell.append(text);
    children.splice(0, children.length, text);
  }
  for (const child of children) {
    if (!child.matches(`${textBlock}, div`)) continue;
    if (align) child.style.textAlign ||= align;
    if (dir && !child.hasAttribute("dir")) child.setAttribute("dir", dir);
  }
}

/**
 * A `<div>` with its own alignment or direction is a paragraph in all but name. If it holds other blocks, they
 * get its alignment and direction.
 */
function tidyDivs(dom: ParentNode, document: Document): void {
  for (const div of dom.querySelectorAll<HTMLElement>("div, center")) {
    const align = div.style.textAlign || div.getAttribute("align") || (div.matches("center") ? "center" : "");
    const dir = div.getAttribute("dir");
    if (!align && !dir) continue;
    const take = (element: HTMLElement) => {
      if (align && !element.hasAttribute("align")) element.style.textAlign ||= align;
      if (dir && !element.hasAttribute("dir")) element.setAttribute("dir", dir);
      return element;
    };
    const paragraph = () => take(document.createElement("p"));
    if (!div.querySelector(`${block}, center`)) {
      const text = paragraph();
      text.append(...div.childNodes);
      div.replaceWith(text);
      continue;
    }
    let text: HTMLElement | null = null; // what stands between the blocks
    for (const child of [...div.childNodes]) {
      const isBlock = child.nodeType === 1 && (child as Element).matches(`${block}, center`) && child.nodeName !== "IMG";
      if (isBlock) {
        text = null;
        if ((child as Element).matches(`${textBlock}, div, center, figure`)) take(child as HTMLElement);
      } else if (text || child.nodeName === "IMG" || visible.test(child.textContent!)) {
        if (!text) child.before((text = paragraph()));
        text.append(child);
      }
    }
  }
}

export function tidy(dom: Node): void {
  const root = dom as HTMLElement;
  const document = root.ownerDocument;
  const own = !!root.querySelector("[data-pm-slice]") || !!root.closest?.("[data-pm-slice]"); // a copy from this editor
  if (!own) tidyBreaks(root, document);
  tidyFonts(root, document);
  tidyDivs(root, document);
  tidyImages(root, document);
  tidySections(root, document, own);
  tidyNestedLists(root, document);
  tidyListItems(root, document);
  // A copy of some cells from this editor is read from inside its table.
  const around = root.closest?.("table");
  if (around) tidyBackgrounds(around);
  tidyTables(root, document);
  tidyDivs(root, document); // again, for those in cells with an alignment
}
