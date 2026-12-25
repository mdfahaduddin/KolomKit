import type { Node } from "prosemirror-model";
import { Selection, type Command, type Transaction } from "prosemirror-state";
import type { Extension } from "../core/extension";

/** Nodes whose children can change places. */
const holders = /^(doc|blockquote|note|details|bullet_list|ordered_list|check_list|table_cell|table_header)$/;

/** Moves the selected blocks past the one before or after them, in the innermost place with room to move. */
const moveBlock = (step: -1 | 1): Command => (state, dispatch) => {
  const { $from, $to, ranges } = state.selection;
  if (ranges.length > 1) return false; // several table cells
  for (let depth = $from.sharedDepth($to.pos); depth >= 0; depth--) {
    const parent = $from.node(depth);
    if (!holders.test(parent.type.name)) continue;
    const other = step < 0 ? $from.index(depth) - 1 : $to.indexAfter(depth);
    if (other < 0 || other >= parent.childCount) continue;
    // The title of a section stays first.
    if (parent.type.name === "details" && Math.min(other, $from.index(depth)) === 0) continue;
    if (!dispatch) return true;
    // The neighbour goes to the other side, so the selection stays in the moved blocks.
    const neighbour = parent.child(other);
    const start = $from.posAtIndex($from.index(depth), depth);
    const end = $from.posAtIndex($to.indexAfter(depth), depth);
    const tr = state.tr;
    if (step < 0) tr.insert(end, neighbour).delete(start - neighbour.nodeSize, start);
    else tr.delete(end, end + neighbour.nodeSize).insert(start, neighbour);
    dispatch(tr.scrollIntoView());
    return true;
  }
  return false;
};

/** Moves the node at `from` to the place `to`, which is before or after it. A selection inside goes along. */
export function moveNode(tr: Transaction, from: number, node: Node, to: number): Transaction {
  const json = tr.selection.toJSON() as { anchor?: number; head?: number };
  const inside = tr.selection.from >= from && tr.selection.to <= from + node.nodeSize;
  const start = to > from ? to - node.nodeSize : to;
  tr.delete(from, from + node.nodeSize).insert(start, node);
  if (!inside || json.anchor === undefined) return tr;
  const shift = start - from;
  return tr.setSelection(Selection.fromJSON(tr.doc, {
    ...json, anchor: json.anchor + shift, ...(json.head !== undefined && { head: json.head + shift }),
  }));
}

export function move(): Extension {
  return {
    name: "move",
    commands: () => ({ moveBlockUp: () => moveBlock(-1), moveBlockDown: () => moveBlock(1) }),
  };
}
