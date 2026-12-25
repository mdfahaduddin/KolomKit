// Word copies a list as ordinary paragraphs, or as one list per item. This turns them back into lists.

import { readMarker, styleOfLabel } from "./list-marker";

interface Item {
  level: number;
  /** The numbers its marker can mean. None for a bullet. */
  numbers: number[];
  /** The look of a list that starts with this number. */
  style?(start: number): string | null;
  content: Node[];
}

const listStyle = /mso-list:\s*l\d+ level(\d+)/i;
const markerStyle = /mso-list:\s*ignore/i;
const styleOf = (element: Element) => element.getAttribute("style") ?? "";
const isHeading = (element: Element) => /^H[1-6]$/.test(element.tagName);

/** Takes the bullet or number out of a paragraph and returns its text. */
function takeMarker(paragraph: HTMLElement): string {
  let marker: Element | undefined = [...paragraph.querySelectorAll("span")].find((e) => markerStyle.test(styleOf(e)));
  if (!marker) return "";
  const text = marker.textContent!;
  while (marker.parentElement !== paragraph && marker.parentElement!.textContent === text) marker = marker.parentElement!;
  marker.remove();
  return text.trim();
}

/** Null if the paragraph has a marker that only text can show. It then stays a paragraph. */
function itemFromParagraph(paragraph: HTMLElement): Item | null {
  const level = Number(listStyle.exec(styleOf(paragraph))![1]);
  const text = takeMarker(paragraph);
  const marker = readMarker(text);
  if (marker.kind === "text") {
    paragraph.prepend(`${text} `);
    return null;
  }
  paragraph.style.marginLeft = "";
  return marker.kind === "number"
    ? { level, numbers: marker.values, style: (start) => styleOfLabel(marker.label, start), content: [paragraph] }
    : { level, numbers: [], content: [paragraph] };
}

const itemsFromWebList = (list: HTMLElement): Item[] =>
  [...list.children].map((item, i) => ({
    level: Number(item.getAttribute("data-aria-level")) || 1,
    numbers: list.tagName === "OL" ? [(list as HTMLOListElement).start + i] : [],
    style: () => list.style.listStyleType,
    content: [...item.childNodes],
  }));

function buildLists(items: Item[], document: Document): HTMLElement[] {
  const roots: HTMLElement[] = [];
  /** The lists around the current item, outermost first, with the number each expects next. */
  let open: { list: HTMLElement; level: number; next: number }[] = [];
  for (const { level, numbers, style, content } of items) {
    while (open.length > 1 && open[open.length - 1].level > level) open.pop();
    let last = open[open.length - 1];
    if (last && last.level > level) last.level = level; // the list started at a deeper level than this item

    const tag = numbers.length ? "OL" : "UL";
    const goesOn =
      last?.level === level && last.list.tagName === tag && (tag === "UL" || numbers.includes(last.next));
    if (!goesOn) {
      const list = document.createElement(tag);
      const start = numbers[0] ?? 1;
      if (start !== 1) list.setAttribute("start", String(start));
      list.style.listStyleType = style?.(start) ?? "";
      if (!list.style.length) list.removeAttribute("style");
      if (last?.level === level) open.pop();
      const parent = open[open.length - 1]?.list.lastElementChild;
      if (parent) parent.append(list);
      else {
        roots.push(list);
        open = [];
      }
      open.push((last = { list, level, next: start }));
    }
    const item = document.createElement("li");
    item.append(...content);
    last.list.append(item);
    last.next++;
  }
  return roots;
}

/** The element after this one, unless there is text in between. */
function neighbour(element: Element): Node | null {
  let next = element.nextSibling;
  while (next && (next.nodeType === 8 || (next.nodeType === 3 && !next.textContent!.trim()))) next = next.nextSibling;
  return next;
}

/** Runs of neighbouring elements. */
function runs(elements: HTMLElement[]): HTMLElement[][] {
  const result: HTMLElement[][] = [];
  for (const element of elements) {
    const run = result[result.length - 1];
    if (run && neighbour(run[run.length - 1]) === element) run.push(element);
    else result.push([element]);
  }
  return result;
}

export function rebuildWordLists(document: Document): void {
  const marked = [...document.querySelectorAll<HTMLElement>("p, div, h1, h2, h3, h4, h5, h6")].filter((element) =>
    listStyle.test(styleOf(element)));
  for (const heading of marked.filter(isHeading)) {
    const marker = takeMarker(heading);
    if (/[\p{L}\p{N}]/u.test(marker)) heading.prepend(`${marker} `);
  }
  const replace = (run: HTMLElement[], items: Item[]) => {
    const place = document.createComment("");
    run[0].before(place);
    const lists = buildLists(items, document);
    run.forEach((element) => element.parentElement === place.parentElement && element.remove());
    place.replaceWith(...lists);
  };
  const items = new Map<HTMLElement, Item>();
  for (const paragraph of marked) {
    const item = isHeading(paragraph) ? null : itemFromParagraph(paragraph);
    if (item) items.set(paragraph, item);
  }
  for (const run of runs([...items.keys()])) replace(run, run.map((paragraph) => items.get(paragraph)!));

  for (const wrapper of document.querySelectorAll(".ListContainerWrapper")) wrapper.replaceWith(...wrapper.childNodes);
  const webLists = [...document.querySelectorAll<HTMLElement>("ul, ol")].filter((list) =>
    list.firstElementChild?.hasAttribute("data-aria-level"));
  for (const run of runs(webLists)) replace(run, run.flatMap(itemsFromWebList));
}
