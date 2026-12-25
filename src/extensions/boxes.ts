import { liftTarget } from "prosemirror-transform";
import type { Node, ResolvedPos, Schema } from "prosemirror-model";
import { Plugin, TextSelection, type Command } from "prosemirror-state";
import type { Extension, ExtensionCommand } from "../core/extension";
import { oneOf } from "../core/safe";
import { icons } from "../ui/icons.generated";
import { listPicker } from "../ui/pickers";
import { commandItem, type ToolbarItem } from "../ui/toolbar";

export const notes = ["info", "success", "warning", "danger"];
const noteOf = (value: unknown) => (notes.includes(value as string) ? (value as string) : notes[0]);

/** The innermost node of this type around a place, with its depth. */
function around($pos: ResolvedPos, type: string): { node: Node; depth: number } | null {
  for (let depth = $pos.depth; depth > 0; depth--) if ($pos.node(depth).type.name === type) return { node: $pos.node(depth), depth };
  return null;
}

/**
 * Lets text be deleted or replaced from a section into another box of blocks, or back. ProseMirror compares only what
 * the two start with, a title and a block, and then throws. It still checks that the result is valid.
 */
function joinSections({ nodes }: Schema): void {
  const { details, paragraph } = nodes;
  for (const type of Object.values(nodes)) {
    if (type !== details && !type.contentMatch.matchType(paragraph)) continue;
    const usual = type.compatibleContent.bind(type);
    type.compatibleContent = (other) =>
      usual(other) || (type === details ? !!other.contentMatch.matchType(paragraph) : other === details);
  }
}

/** Puts the selected blocks in a section with a title, or takes them out. */
const toggleDetails: Command = (state, dispatch) => {
  const { schema, selection, tr } = state;
  const { $from, $to, ranges } = selection;
  if (ranges.length > 1) return false; // several table cells
  const { details, summary, paragraph } = schema.nodes;
  const current = around($from, "details");
  if (current) {
    if (!dispatch) return true;
    const start = $from.before(current.depth);
    const blocks: Node[] = [];
    current.node.forEach((child) => {
      if (child.type !== summary) blocks.push(child);
      else if (child.content.size) blocks.push(paragraph.create(null, child.content));
    });
    tr.replaceWith(start, start + current.node.nodeSize, blocks);
    dispatch(tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(selection.from - 1, tr.doc.content.size)))).scrollIntoView());
    return true;
  }
  const range = $from.blockRange($to);
  if (!range || !range.parent.canReplaceWith(range.startIndex, range.endIndex, details)) return false;
  const blocks = range.parent.content.cut(range.start - range.$from.start(range.depth), range.end - range.$from.start(range.depth));
  const made = details.contentMatch.matchType(summary)?.matchFragment(blocks)?.validEnd
    ? details.create(null, blocks.addToStart(summary.create()))
    : null;
  if (!made) return false;
  if (dispatch) {
    tr.replaceWith(range.start, range.end, made);
    dispatch(tr.setSelection(TextSelection.create(tr.doc, range.start + 2)).scrollIntoView());
  }
  return true;
};

/** Puts the selected blocks in a coloured box, changes its kind, or with null takes them out. */
const setNote: ExtensionCommand = (kind) => (state, dispatch) => {
  if (kind !== null && !notes.includes(kind as string)) return false;
  const { $from, $to, ranges } = state.selection;
  if (ranges.length > 1) return false;
  const { note } = state.schema.nodes;
  const current = around($from, "note");
  if (current && kind !== null) {
    dispatch?.(state.tr.setNodeAttribute($from.before(current.depth), "kind", kind));
    return true;
  }
  if (current) {
    const start = $from.start(current.depth);
    const range = state.doc.resolve(start + 1).blockRange(state.doc.resolve(start + current.node.content.size - 1), (node) => node.type === note);
    const target = range && liftTarget(range);
    if (target == null) return false;
    dispatch?.(state.tr.lift(range!, target).scrollIntoView());
    return true;
  }
  const range = kind === null ? null : $from.blockRange($to);
  if (!range || !range.parent.canReplaceWith(range.startIndex, range.endIndex, note)) return false;
  dispatch?.(state.tr.wrap(range, [{ type: note, attrs: { kind } }]).scrollIntoView());
  return true;
};

/** From the title to a new line at the start of the text, or to the empty one that is there. */
const leaveTitle: Command = (state, dispatch) => {
  const { $from, $to } = state.selection;
  if ($from.parent.type.name !== "summary") return false;
  if (!dispatch) return true;
  const { tr } = state;
  if ($to.sameParent($from)) tr.deleteSelection();
  const after = tr.mapping.map($from.after());
  const next = tr.doc.resolve(after).nodeAfter;
  if (next?.type.name !== "paragraph" || next.content.size) tr.insert(after, state.schema.nodes.paragraph.create());
  dispatch(tr.setSelection(TextSelection.create(tr.doc, after + 1)).scrollIntoView());
  return true;
};

const unwrapAtStart: Command = (state, dispatch) => {
  const { $from, empty } = state.selection;
  if (!empty || $from.parentOffset || $from.parent.type.name !== "summary") return false;
  return toggleDetails(state, dispatch);
};

const noteItem: ToolbarItem = {
  name: "note",
  icon: icons.note,
  isActive: (editor) => editor.isInside("note"),
  isEnabled: (editor) => editor.can("setNote", "info"),
  popup(editor, close) {
    const current = around(editor.view.state.selection.$from, "note")?.node.attrs.kind ?? null;
    return listPicker({
      label: editor.label("note"),
      items: [
        ...notes.map((value) => ({ label: editor.label(`note_${value}`), value })),
        ...(current ? [{ label: editor.label("noteRemove"), value: null }] : []),
      ],
      current,
      onPick(value) {
        close();
        editor.focus();
        editor.run("setNote", value);
      },
    });
  },
};

/** Sections that open and close, and coloured notes. */
export function boxes(): Extension {
  return {
    name: "boxes",
    nodes: {
      details: {
        content: "summary block+",
        group: "block",
        defining: true,
        parseDOM: [{ tag: "details" }],
        toDOM: () => ["details", 0],
      },
      summary: {
        content: "inline*",
        defining: true,
        parseDOM: [{ tag: "summary", context: "details/" }],
        toDOM: () => ["summary", 0],
      },
      note: {
        attrs: { kind: { default: "info", validate: oneOf(notes, "note") } },
        content: "block+",
        group: "block",
        defining: true,
        parseDOM: [{ tag: "aside.kolom-note", getAttrs: (dom) => ({ kind: noteOf(dom.dataset.note) }) }],
        toDOM: ({ attrs }) => ["aside", { class: "kolom-note", "data-note": noteOf(attrs.kind) }, 0],
      },
    },
    commands: () => ({ toggleDetails: () => toggleDetails, setNote }),
    keys: () => ({ Enter: leaveTitle, Backspace: unwrapAtStart }),
    toolbar: [commandItem("details", "toggleDetails", { isActive: (editor) => editor.isInside("details") }), noteItem],
    plugins: ({ schema }) => (joinSections(schema), [
      new Plugin({
        props: {
          nodeViews: {
            // Always open while editing. In a real <details>, a click or a space in the title would close it.
            details: () => {
              const dom = document.createElement("div");
              dom.className = "kolom-details";
              return { dom, contentDOM: dom };
            },
          },
        },
      }),
    ]),
  };
}
