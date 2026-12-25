/** Creates an element. Inputs are detached from any host form, so they cannot submit or validate with it. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attributes: Record<string, string> = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  if (tag === "button") element.setAttribute("type", "button");
  if (tag === "input" || tag === "textarea") element.setAttribute("form", "");
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  element.append(...children);
  return element;
}

/** Arrow keys, Home and End move focus between items. With `columns`, the items form a grid. */
export function moveFocus(event: KeyboardEvent, items: HTMLElement[], columns = 1): boolean {
  const index = items.indexOf(document.activeElement as HTMLElement);
  const last = items.length - 1;
  const next = {
    ArrowDown: Math.min(index + columns, last),
    ArrowUp: Math.max(index - columns, 0),
    ArrowRight: columns > 1 ? Math.min(index + 1, last) : undefined,
    ArrowLeft: columns > 1 ? Math.max(index - 1, 0) : undefined,
    Home: 0,
    End: last,
  }[event.key];
  if (next === undefined || !items.length) return false;
  event.preventDefault();
  items[next].focus();
  return true;
}
