import type { Editor } from "../core/editor";
import { el } from "./dom";
import { showShortcut, type ToolbarItem } from "./toolbar";

/** Keys that no button shows. */
const extra: [string, string][] = [
  ["Mod-Z", "undo"],
  ["Mod-Y", "redo"],
  ["Mod-Alt-0", "paragraph"],
  ["Mod-Alt-1 … 6", "heading"],
  ["Mod-Shift-V", "shortcutPastePlain"],
  ["Alt-F10", "shortcutToolbar"],
  ["Tab", "shortcutTab"],
  ["Mod-Enter", "shortcutCheck"],
  ["/", "insert"],
];

/** A list of the keyboard shortcuts. */
export function shortcutsPanel(editor: Editor, items: ToolbarItem[]): HTMLElement {
  const rows: [string, string][] = [
    ...items.filter((item) => item.shortcut).map((item): [string, string] => [item.shortcut!, item.name]),
    ...extra,
  ];
  const seen = new Set<string>();
  const list = el("dl", { class: "kolom-shortcuts", tabindex: "0", "data-autofocus": "" });
  for (const [keys, label] of rows) {
    if (seen.has(label)) continue;
    seen.add(label);
    list.append(el("dt", {}, el("kbd", {}, showShortcut(keys))), el("dd", {}, editor.label(label)));
  }
  return el("div", { class: "kolom-dialog kolom-shortcuts-panel" }, list);
}
