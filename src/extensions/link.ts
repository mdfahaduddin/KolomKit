import type { Mark, Node } from "prosemirror-model";
import { Plugin, type Command, type EditorState } from "prosemirror-state";
import type { Extension, ExtensionCommand } from "../core/extension";
import { allow, safeLinkUrl } from "../core/safe";
import { textSelection } from "../core/selection";
import { linkDialog } from "../ui/link-dialog";
import { commandItem } from "../ui/toolbar";

export interface LinkInfo {
  href: string;
  newTab: boolean;
  text: string;
  from: number;
  to: number;
}

/** The whole link around the cursor or the start of the selection. */
export function getLink(state: EditorState): LinkInfo | null {
  const { $from, empty } = textSelection(state);
  const { parent, parentOffset } = $from;
  if (!parent.inlineContent) return null;
  const type = state.schema.marks.link;
  const after = parent.childAfter(parentOffset);
  const mark = after.node && type.isInSet(after.node.marks);
  if (!mark) return null;

  const has = (node: Node) => mark.isInSet(node.marks);
  let first = after.index;
  let from = $from.start() + after.offset;
  while (first > 0 && has(parent.child(first - 1))) from -= parent.child(--first).nodeSize;
  let to = $from.start() + after.offset;
  for (let i = after.index; i < parent.childCount && has(parent.child(i)); i++) to += parent.child(i).nodeSize;

  // A cursor just before a link is not inside it.
  if (empty && $from.pos === from) return null;
  return { href: mark.attrs.href, newTab: mark.attrs.newTab, text: state.doc.textBetween(from, to), from, to };
}

const setLink: ExtensionCommand = (args) => {
  const { href, newTab, text } = (args ?? {}) as { href?: unknown; newTab?: unknown; text?: unknown };
  const url = typeof href === "string" ? safeLinkUrl(href) : null;
  if (url === null) return () => false;

  return (state, dispatch) => {
    const { selection, schema, tr } = state;
    const type = schema.marks.link;
    const { $from, $to } = selection;
    if (!$from.parent.inlineContent || !$from.parent.type.allowsMarkType(type)) return false;
    if (!dispatch) return true;

    const current = getLink(state);
    const { from, to } = selection.empty && current ? current : selection;
    const mark = type.create({ href: url, newTab: newTab === undefined ? !!current?.newTab : !!newTab });
    const wanted = typeof text === "string" && text ? text : null;
    const oneBlock = $from.sameParent($to);

    if (from === to || (wanted && oneBlock && wanted !== state.doc.textBetween(from, to))) {
      const marks = from === to ? (state.storedMarks ?? $from.marks()) : (state.doc.nodeAt(from)?.marks ?? []);
      tr.replaceWith(from, to, schema.text(wanted ?? url, mark.addToSet(marks)));
    } else {
      tr.removeMark(from, to, type).addMark(from, to, mark);
    }
    dispatch(tr.scrollIntoView());
    return true;
  };
};

const removeLink: Command = (state, dispatch) => {
  const type = state.schema.marks.link;
  const { from, to } = state.selection.empty ? (getLink(state) ?? state.selection) : state.selection;
  if (from === to || !state.doc.rangeHasMark(from, to, type)) return false;
  dispatch?.(state.tr.removeMark(from, to, type));
  return true;
};

export function link(): Extension {
  return {
    name: "link",
    marks: {
      link: {
        attrs: { href: { validate: allow((v) => typeof v === "string" && safeLinkUrl(v) !== null, "link address") }, newTab: { default: false, validate: "boolean" } },
        inclusive: false,
        parseDOM: [
          {
            tag: "a[href]",
            getAttrs: (dom) => {
              const href = safeLinkUrl(dom.getAttribute("href")!);
              return href !== null && { href, newTab: dom.getAttribute("target") === "_blank" };
            },
          },
        ],
        toDOM: ({ attrs }: Mark) => [
          "a",
          { href: attrs.href, ...(attrs.newTab && { target: "_blank", rel: "noopener noreferrer" }) },
          0,
        ],
      },
    },
    commands: () => ({ setLink, removeLink: () => removeLink }),
    toolbar: [
      commandItem("link", "setLink", {
        shortcut: "Mod-K",
        isEnabled: (editor) => editor.can("setLink", { href: "#" }),
        isActive: (editor) => !!getLink(editor.view.state),
        run: undefined,
        popup: linkDialog,
      }),
    ],
    plugins: ({ isDisabled }) => [
      new Plugin({
        props: {
          handlePaste(view, _event, slice) {
            if (isDisabled("link")) return false;
            const url = slice.content.textBetween(0, slice.content.size, "\n").trim();
            if (!/^https?:\/\/\S+$/i.test(url)) return false;
            // Inside a link, the URL is pasted as text. The link keeps its address.
            if (view.state.selection.empty && getLink(view.state)) return false;
            return setLink({ href: url })(view.state, view.dispatch);
          },
        },
      }),
    ],
  };
}
