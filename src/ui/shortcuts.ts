import type { Editor } from "../core/editor";
import { el } from "./dom";
import { showShortcut, type ToolbarItem } from "./toolbar";

/** Keys that no button shows, with the feature they belong to. */
const extra: [keys: string, label: string, feature?: string][] = [
  ["Mod-Z", "undo", "undo"],
  ["Mod-Y", "redo", "redo"],
  ["Mod-Alt-0", "paragraph"],
  ["Mod-Alt-1 … 6", "heading", "blockType"],
  ["Mod-Shift-V", "shortcutPastePlain"],
  ["Alt-Shift-↑ ↓", "shortcutMove", "dragBlocks"],
  ["Alt-F10", "shortcutToolbar"],
  ["Tab", "shortcutTab"],
  ["Mod-Enter", "shortcutCheck", "checklist"],
  ["/", "insert", "slashMenu"],
];

/** A list of the keyboard shortcuts of the features that are on. */
export function shortcutsPanel(editor: Editor, items: ToolbarItem[], isOn: (feature: string) => boolean): HTMLElement {
  const rows: [string, string][] = [
    ...items.filter((item) => item.shortcut).map((item): [string, string] => [item.shortcut!, item.name]),
    ...extra.filter(([, , feature]) => !feature || isOn(feature)).map(([keys, label]): [string, string] => [keys, label]),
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
