interface Entry {
  id: string;
  level: number;
  text: string;
}

/** Gives every heading an id of its own. The prefix keeps it from hiding a property of `document` or an id of the app. */
export function tocEntries(headings: { level: number; text: string }[]): Entry[] {
  const top = Math.min(...headings.map(({ level }) => level));
  const used = new Set<string>();
  /** The next number to try for each text, so many equal headings do not start over each time. */
  const next = new Map<string, number>();
  return headings.map(({ level, text }) => {
    const words = text.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu)?.join("-") ?? "";
    const base = `kolom-${[...words].slice(0, 60).join("") || "heading"}`;
    let id = base;
    let number = next.get(base) ?? 2;
    while (used.has(id)) id = `${base}-${number++}`;
    next.set(base, number);
    used.add(id);
    return { id, level: level - top + 1, text: text.replace(/\s+/g, " ").trim() };
  });
}

export function tocList(entries: Entry[], document: Document): HTMLElement {
  const list = document.createElement("ul");
  for (const { id, level, text } of entries) {
    const item = list.appendChild(document.createElement("li"));
    item.dataset.level = String(level);
    const link = item.appendChild(document.createElement("a"));
    link.setAttribute("href", `#${id}`);
    link.textContent = text;
  }
  return list;
}

/** Fills each table of contents in HTML that is about to be saved, and gives the headings their ids. */
export function writeToc(container: Element): void {
  const places = container.querySelectorAll("nav.kolom-toc");
  if (!places.length) return;
  const headings = [...container.querySelectorAll("h1, h2, h3, h4, h5, h6")].filter((heading) => heading.textContent!.trim());
  const entries = tocEntries(headings.map((heading) => ({ level: Number(heading.tagName[1]), text: heading.textContent! })));
  headings.forEach((heading, i) => (heading.id = entries[i].id));
  if (entries.length) for (const place of places) place.append(tocList(entries, container.ownerDocument));
}
