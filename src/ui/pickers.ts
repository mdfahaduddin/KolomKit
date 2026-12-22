import { parseColor, toCSS, type RGB } from "../core/color";
import { el, moveFocus } from "./dom";

export interface ListItem {
  label: string;
  value: string | null;
  /** CSS for the label, for example to show a font. */
  style?: string;
  icon?: string;
}

export function listPicker(options: {
  label: string;
  items: ListItem[];
  current: string | null;
  onPick(value: string | null): void;
}): HTMLElement {
  const buttons = options.items.map(({ label, value, style, icon }) => {
    const selected = String(value === options.current);
    const button = el("button", { class: "kolom-option", role: "option", "aria-selected": selected, tabindex: "-1" });
    if (icon) button.innerHTML = icon;
    button.append(el("span", style ? { style } : {}, label));
    button.addEventListener("click", () => options.onPick(value));
    return button;
  });
  (buttons.find((b) => b.getAttribute("aria-selected") === "true") ?? buttons[0]).dataset.autofocus = "";

  const list = el("div", { class: "kolom-list", role: "listbox", "aria-label": options.label }, ...buttons);
  let typed = "";
  let timer: ReturnType<typeof setTimeout> | undefined;
  list.addEventListener("keydown", (event) => {
    if (moveFocus(event, buttons) || event.key.length !== 1 || event.key === " " || event.ctrlKey || event.metaKey) return;
    clearTimeout(timer);
    timer = setTimeout(() => (typed = ""), 700);
    typed += event.key.toLowerCase();
    buttons.find((b) => b.textContent!.toLowerCase().startsWith(typed))?.focus();
  });
  return list;
}

const grays = ["#000000", "#27272a", "#3f3f46", "#52525b", "#71717a", "#a1a1aa", "#d4d4d8", "#e4e4e7", "#f4f4f5", "#ffffff"];
const hues: [string, number][] = [
  ["red", 0], ["orange", 28], ["yellow", 50], ["green", 140], ["teal", 172],
  ["cyan", 192], ["blue", 217], ["indigo", 244], ["purple", 275], ["pink", 330],
];

const hex = (color: number[]) => `#${color.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;

function hsl(h: number, s: number, l: number): number[] {
  return [0, 8, 4].map((n) => {
    const k = (n + h / 30) % 12;
    return (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1))) * 255;
  });
}

/** 40 colours: a row of grays, then light, medium and dark rows of ten hues. */
const swatches = [
  ...grays.map((value, i) => ({ value, name: "gray", level: i + 1 })),
  ...[0.86, 0.5, 0.3].flatMap((light, row) =>
    hues.map(([name, hue]) => ({ value: hex(hsl(hue, 0.85, light)), name, level: row + 1 }))),
];

export function colorPicker(options: {
  label: string;
  current: string | null;
  /** Looks up interface text. */
  text(key: string): string;
  onPick(value: string | null): void;
}): HTMLElement {
  const { text, onPick } = options;
  const current = options.current ? parseColor(options.current) : null;
  const same = (value: string) => !!current && toCSS(parseColor(value)!.slice(0, 3) as RGB) === toCSS(current.slice(0, 3) as RGB);

  const buttons = swatches.map(({ value, name, level }) => {
    const label = `${text(name)} ${level}`;
    const button = el("button", {
      class: "kolom-swatch",
      style: `background-color: ${value}`,
      title: label,
      "aria-label": label,
      "aria-pressed": String(same(value)),
      tabindex: "-1",
    });
    button.addEventListener("click", () => onPick(value));
    return button;
  });
  const first = buttons.find((b) => b.getAttribute("aria-pressed") === "true") ?? buttons[0];
  first.tabIndex = 0;
  first.dataset.autofocus = "";
  const grid = el("div", { class: "kolom-swatches", role: "group", "aria-label": options.label }, ...buttons);
  grid.addEventListener("keydown", (event) => moveFocus(event, buttons, 10));

  const reset = el("button", { class: "kolom-text-button" }, text("default"));
  reset.addEventListener("click", () => onPick(null));
  const custom = el("input", { type: "color" });
  if (current) custom.value = hex(current.slice(0, 3));
  custom.addEventListener("change", () => onPick(custom.value));

  return el("div", { class: "kolom-colors" }, grid,
    el("div", { class: "kolom-row" }, reset, el("label", { class: "kolom-custom" }, text("customColor"), custom)));
}
