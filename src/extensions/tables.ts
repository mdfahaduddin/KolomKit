import type { Node } from "prosemirror-model";
import { TextSelection, type Command } from "prosemirror-state";
import {
  addColumnAfter, addColumnBefore, addRowAfter, addRowBefore, deleteColumn, deleteRow, goToNextCell, isInTable,
  mergeCells, setCellAttr, splitCell, tableNodes, toggleHeader,
} from "prosemirror-tables";
import type { Extension, ExtensionCommand } from "../core/extension";
import { insertBlock } from "../core/insert";
import { allow, asLoaded, maxWidth, safeColor } from "../core/safe";
import { inTable, onTable } from "../core/table-selection";
import { tablePopup } from "../ui/table-popup";
import { commandItem } from "../ui/toolbar";
import { tablePlugins } from "./table-plugins";

/** Deletes the table around the cursor. Leaves an empty paragraph if nothing else is there. */
const deleteTable: Command = (state, dispatch) => {
  const { $head } = state.selection;
  for (let depth = $head.depth; depth > 0; depth--) {
    if ($head.node(depth).type.spec.tableRole !== "table") continue;
    if (!dispatch) return true;
    const { tr } = state;
    const [from, to] = [$head.before(depth), $head.after(depth)];
    const parent = $head.node(depth - 1);
    const index = $head.index(depth - 1);
    if (parent.childCount > 1) tr.delete(from, to);
    const isText = (node: Node | null) => !!node?.isTextblock;
    if (parent.childCount === 1) tr.replaceWith(from, to, state.schema.nodes.paragraph.create());
    else if (!isText(parent.maybeChild(index - 1)) && !isText(parent.maybeChild(index + 1)))
      tr.insert(from, state.schema.nodes.paragraph.create()); // between images, for example, there is no place to type
    const $at = tr.doc.resolve(from);
    const place = $at.nodeAfter?.isTextblock ? TextSelection.near($at, 1) : TextSelection.near($at, -1);
    dispatch(tr.setSelection(place).scrollIntoView());
    return true;
  }
  return false;
};

/** Deletes rows or columns. The engine refuses to delete all of them, and people then want the table gone. */
const deletePart =
  (part: Command): Command =>
  (state, dispatch, view) => {
    if (!dispatch) return isInTable(state);
    let done = false;
    part(state, (tr) => ((done = true), dispatch(tr)), view);
    return done || deleteTable(state, dispatch, view);
  };

const insertTable: ExtensionCommand = (args) => {
  const { rows, cols, header } = (args ?? {}) as { rows?: unknown; cols?: unknown; header?: unknown };
  const fits = (n: unknown, most: number): n is number => Number.isInteger(n) && (n as number) > 0 && (n as number) <= most;
  return (state, dispatch) => {
    const { selection, schema, tr } = state;
    if (!fits(rows, 200) || !fits(cols, 50)) return false;
    if (isInTable(state) || selection.$from.parent.type.spec.code) return false;
    if (!dispatch) return true;
    const { table, table_row, table_cell, table_header } = schema.nodes;
    const node = table.create(
      null,
      Array.from({ length: rows }, (_, i) =>
        table_row.create(
          null,
          Array.from({ length: cols }, () => (header && i === 0 ? table_header : table_cell).createAndFill()!),
        ),
      ),
    );
    const after = insertBlock(tr, selection.to, node);
    if (after >= 0) tr.setSelection(TextSelection.near(tr.doc.resolve(after - node.nodeSize + 1)));
    dispatch(tr.scrollIntoView());
    return true;
  };
};

const setCellColor: ExtensionCommand = (args) => {
  const color = typeof args === "string" ? safeColor(args) : null;
  return color === null && args !== null ? () => false : onTable(setCellAttr("background", color && asLoaded("background-color", color)));
};

/** Tab goes to the next cell, and from the last one to a new row. Inside a table it never leaves the editor. */
const tab: Command = (state, dispatch, view) => {
  if (!isInTable(state)) return false;
  if (goToNextCell(1)(state, dispatch, view) || !view) return true;
  addRowAfter(state, dispatch);
  goToNextCell(1)(view.state, dispatch);
  return true;
};
const shiftTab: Command = (state, dispatch, view) => {
  goToNextCell(-1)(state, dispatch, view);
  return isInTable(state);
};

/** Standard HTML for column widths. Without any, the columns share the line. */
function columns(table: Node): { style?: string; colgroup: [string, ...unknown[]][] } {
  const widths: (number | null)[] = [];
  table.firstChild!.forEach(({ attrs: { colspan, colwidth } }) => {
    for (let i = 0; i < colspan; i++) {
      const width = colwidth?.[i];
      widths.push(Number.isInteger(width) && width > 0 && width <= maxWidth ? width : null);
    }
  });
  if (!widths.some(Boolean)) return { colgroup: [] };
  const all = widths.every(Boolean) ? widths.reduce<number>((sum, width) => sum + width!, 0) : 0;
  const cols = widths.map((width) => ["col", width ? { style: `width: ${width}px;` } : {}]);
  return { ...(all && { style: `width: ${all}px;` }), colgroup: [["colgroup", ...cols]] };
}

const cellHTML =
  (tag: string) =>
  ({ attrs: { colspan, rowspan, background } }: Node) =>
    [
      tag,
      {
        ...(colspan !== 1 && { colspan }),
        ...(rowspan !== 1 && { rowspan }),
        ...(background && { style: `background-color: ${background};` }),
      },
      0,
    ] as const;

export function tables(): Extension {
  const nodes = tableNodes({
    tableGroup: "block",
    cellContent: "block+",
    cellAttributes: {
      background: {
        default: null,
        validate: allow((v) => v === null || (typeof v === "string" && safeColor(v) === v), "cell colour"),
        getFromDOM: (dom) => safeColor(dom.getAttribute("bgcolor") ?? ""),
      },
    },
  });
  // Spans and widths a crafted copy could make huge. Tables made here never come close.
  for (const cell of [nodes.table_cell, nodes.table_header]) {
    const span = (most: number) => allow((v) => Number.isInteger(v) && (v as number) >= 1 && (v as number) <= most, "cell span");
    cell.attrs!.colspan.validate = span(100);
    cell.attrs!.rowspan.validate = span(1000);
    const widths = cell.attrs!.colwidth.validate as (v: unknown) => void;
    cell.attrs!.colwidth.validate = (v: unknown) => {
      widths(v);
      if (Array.isArray(v) && v.some((w) => w < 0 || w > maxWidth)) throw new RangeError("Invalid column width");
    };
  }
  return {
    name: "tables",
    nodes: {
      table: {
        ...nodes.table,
        toDOM: (node) => {
          const { style, colgroup } = columns(node);
          return ["table", style ? { style } : {}, ...colgroup, ["tbody", 0]];
        },
      },
      table_row: nodes.table_row,
      table_cell: { ...nodes.table_cell, toDOM: cellHTML("td") },
      table_header: { ...nodes.table_header, toDOM: cellHTML("th") },
    },
    commands: () => ({
      insertTable,
      deleteTable: () => onTable(deleteTable),
      addRowBefore: () => onTable(addRowBefore),
      addRowAfter: () => onTable(addRowAfter),
      addColumnBefore: () => onTable(addColumnBefore),
      addColumnAfter: () => onTable(addColumnAfter),
      deleteRow: () => onTable(deletePart(deleteRow)),
      deleteColumn: () => onTable(deletePart(deleteColumn)),
      mergeCells: () => onTable(mergeCells),
      splitCell: () => onTable(splitCell),
      toggleHeaderRow: () => onTable(toggleHeader("row")),
      toggleHeaderColumn: () => onTable(toggleHeader("column")),
      setCellColor,
    }),
    keys: () => ({ Tab: tab, "Shift-Tab": shiftTab }),
    toolbar: [
      commandItem("table", "insertTable", {
        isEnabled: (editor) => !!inTable(editor.view.state) || editor.can("insertTable", { rows: 1, cols: 1 }),
        isActive: (editor) => !!inTable(editor.view.state),
        run: undefined,
        popup: tablePopup,
      }),
    ],
    plugins: tablePlugins,
  };
}
