import type { Editor } from "../core/editor";
import { inTable } from "../core/table-selection";
import { el, moveFocus } from "./dom";
import { colorPicker } from "./pickers";

const rows = 8;
const cols = 8;

/** Picks the size of a new table. */
function sizePicker(editor: Editor, close: () => void): HTMLElement {
  const header = el("input", { type: "checkbox" });
  header.checked = true;
  const size = el("div", { class: "kolom-size", "aria-hidden": "true" }, "1 × 1");
  const cells = Array.from({ length: rows * cols }, (_, i) => {
    const [row, col] = [Math.floor(i / cols) + 1, (i % cols) + 1];
    const label = `${row} × ${col}`;
    const cell = el("button", { class: "kolom-size-cell", "aria-label": label, tabindex: i ? "-1" : "0" });
    const show = () => {
      size.textContent = label;
      cells.forEach((other, j) =>
        other.toggleAttribute("data-on", Math.floor(j / cols) < row && j % cols < col));
    };
    cell.addEventListener("mouseenter", show);
    cell.addEventListener("focus", show);
    cell.addEventListener("click", () => {
      close();
      editor.focus();
      editor.run("insertTable", { rows: row, cols: col, header: header.checked });
    });
    return cell;
  });
  cells[0].dataset.autofocus = "";
  const grid = el("div", { class: "kolom-size-grid", role: "group", "aria-label": editor.label("tableSize") }, ...cells);
  grid.addEventListener("keydown", (event) => moveFocus(event, cells, cols));
  return el("div", {}, grid, size, el("div", { class: "kolom-row" }, el("label", { class: "kolom-check" }, header, editor.label("headerRow"))));
}

const menu = [
  ["addRowBefore", "addRowAfter", "addColumnBefore", "addColumnAfter"],
  ["mergeCells", "splitCell", "toggleHeaderRow", "toggleHeaderColumn", "cellColor"],
  ["deleteRow", "deleteColumn", "deleteTable"],
];

/** The commands for the table around the cursor. */
function tableMenu(editor: Editor, close: () => void): HTMLElement {
  // After Ctrl+A, select the cells, so that they stay selected while the menu has the focus.
  const { state } = editor.view;
  const { selection } = inTable(state)!;
  if (selection !== state.selection) editor.view.dispatch(state.tr.setSelection(selection));
  const run = (command: string, args?: unknown) => {
    close();
    editor.focus();
    editor.run(command, args);
  };
  const box = el("div", { class: "kolom-list", role: "menu", "aria-label": editor.label("table") });
  for (const group of menu) {
    if (box.childElementCount) box.append(el("div", { class: "kolom-line", role: "separator" }));
    for (const name of group) {
      const item = el("button", { class: "kolom-option", role: "menuitem", tabindex: "-1" }, editor.label(name));
      item.disabled = name !== "cellColor" && !editor.can(name);
      item.addEventListener("click", () => {
        if (name !== "cellColor") return run(name);
        const picker = colorPicker({
          label: editor.label(name),
          current: editor.blockValue("background") as string | null,
          text: (key) => editor.label(key),
          onPick: (color) => run("setCellColor", color),
        });
        box.parentElement!.append(picker);
        picker.querySelector<HTMLElement>("[data-autofocus]")!.focus();
        box.remove();
      });
      box.append(item);
    }
  }
  const items = [...box.querySelectorAll<HTMLButtonElement>("button:enabled")];
  items[0].dataset.autofocus = "";
  box.addEventListener("keydown", (event) => moveFocus(event, items));
  return el("div", {}, box);
}

export const tablePopup = (editor: Editor, close: () => void): HTMLElement =>
  (inTable(editor.view.state) ? tableMenu : sizePicker)(editor, close);
