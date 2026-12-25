import { wrappingInputRule } from "prosemirror-inputrules";
import { Fragment, type Node, type NodeType } from "prosemirror-model";
import { liftListItem, sinkListItem, splitListItem, wrapInList } from "prosemirror-schema-list";
import { Selection, TextSelection, type Command, type EditorState, type Transaction } from "prosemirror-state";
import type { Editor } from "../core/editor";
import { blockAttrs } from "../core/block-attrs";
import type { Extension, ExtensionCommand, ExtensionContext } from "../core/extension";
import { bulletStyles, listStyleAttr, numberStyles, readListStyle, writeListStyle } from "../core/list-style";
import { textSelection } from "../core/selection";
import { readNumber } from "../paste/list-marker";
import { icons } from "../ui/icons.generated";
import { listPicker } from "../ui/pickers";
import { commandItem, type ToolbarItem } from "../ui/toolbar";

const isList = (node: Node) => !!node.firstChild && isItem(node.firstChild);
const isItem = (node: Node) => node.type.name === "list_item" || node.type.name === "check_item";

/** The innermost list around the selection, with its position. */
export function currentList(state: Pick<EditorState, "doc" | "selection">): { list: Node; pos: number } | null {
  const { $from, $to } = textSelection(state);
  for (let depth = $from.sharedDepth($to.pos); depth > 0; depth--) {
    const list = $from.node(depth);
    if (isList(list)) return { list, pos: $from.before(depth) };
  }
  return null;
}

/** Runs a command made for the type of list item around the selection. False outside lists. */
export function onItem(make: (itemType: NodeType) => Command): Command {
  return (state, dispatch, view) => {
    const found = currentList(state);
    return !!found && make(found.list.firstChild!.type)(state, dispatch, view);
  };
}

/**
 * Makes one list from the selected paragraphs and lists. Other blocks, such as code, stay as they are between lists.
 * If everything is already in such lists, takes the content out of them.
 */
function listFromBlocks(listType: NodeType, itemType: NodeType): Command {
  return (state, dispatch) => {
    const range = state.selection.$from.blockRange(state.selection.$to);
    if (!range) return false;
    const { parent, startIndex, endIndex, start } = range;
    const blocks = parent.content.content.slice(startIndex, endIndex);
    const fits = (node: Node) => isList(node) || itemType.contentMatch.matchType(node.type) !== null;
    if (!blocks.some(fits) || !parent.canReplaceWith(startIndex, endIndex, listType)) return false;
    if (!dispatch) return true;

    const unwrap = blocks.every((node) => !fits(node) || node.type === listType);
    const result: Node[] = [];
    let items: Node[] = [];
    const endList = () => {
      if (items.length) result.push(listType.create(null, items));
      items = [];
    };
    for (const block of blocks) {
      if (!fits(block)) {
        endList();
        result.push(block);
      } else if (unwrap) block.forEach((item) => result.push(...item.content.content));
      else if (isList(block))
        block.forEach((item) => items.push(item.type === itemType ? item : itemType.create(null, item.content)));
      else items.push(itemType.create(null, block));
    }
    endList();
    const content = Fragment.from(result);
    const tr = state.tr.replaceWith(start, range.end, content);
    const end = tr.doc.resolve(start + content.size);
    dispatch(tr.setSelection(TextSelection.between(tr.doc.resolve(start), end)).scrollIntoView());
    return true;
  };
}

/** Starts a new item, with the alignment and other settings of the line before. */
const splitItem = (type: NodeType): Command => (state, dispatch, view) => {
  const before = state.selection.$from.parent;
  const keepSettings = (tr: Transaction) => {
    const { $from } = tr.selection;
    dispatch!(tr.setNodeMarkup($from.before(), null, { ...$from.parent.attrs, ...blockAttrs.keep(before) }));
  };
  const attrs = type.name === "check_item" ? { checked: false } : undefined;
  return splitListItem(type, attrs)(state, dispatch && keepSettings, view);
};

/** Turns a list on or off, or changes the type of the list around the selection. */
export function toggleList(listType: NodeType, itemType: NodeType): Command {
  return (state, dispatch, view) => {
    if (state.selection.ranges.length > 1) return false; // several table cells
    const found = currentList(state);
    if (!found) {
      const { $from, $to } = state.selection;
      const range = $from.blockRange($to);
      const hasList = range && range.parent.content.content.slice(range.startIndex, range.endIndex).some(isList);
      const wrap = wrapInList(listType);
      return (!hasList && wrap(state) ? wrap : listFromBlocks(listType, itemType))(state, dispatch, view);
    }
    const { list, pos } = found;
    if (list.type === listType) return liftListItem(itemType)(state, dispatch, view);
    if (!dispatch) return true;

    const items: Node[] = [];
    list.forEach((item) => items.push(itemType.create(null, item.content)));
    const tr = state.tr.replaceWith(pos, pos + list.nodeSize, listType.create(null, items));
    // The new list has the same size, so positions inside it still hold.
    dispatch(tr.setSelection(Selection.fromJSON(tr.doc, state.selection.toJSON())).scrollIntoView());
    return true;
  };
}

/** The list around the selection, or else the lists in it. */
function listsAt(state: Pick<EditorState, "doc" | "selection">): { list: Node; pos: number }[] {
  const current = currentList(state);
  if (current) return [current];
  const found: { list: Node; pos: number }[] = [];
  const { from, to } = state.selection;
  state.doc.nodesBetween(from, to, (node, pos) => {
    if (isList(node)) found.push({ list: node, pos });
    return !isList(node);
  });
  return found;
}

/**
 * Sets the signs of the selected lists, for example `"lower-alpha"` for a, b, c. Makes a list of other text. Null
 * goes back to the normal signs.
 */
const setListStyle =
  ({ schema: { nodes }, isDisabled }: ExtensionContext): ExtensionCommand =>
  (style) => (state, dispatch, view) => {
    const isBullet = bulletStyles.includes(style as string);
    if (style !== null && style !== "decimal" && !isBullet && !numberStyles.includes(style as string)) return false;
    const type = isBullet ? nodes.bullet_list : nodes.ordered_list;
    const fits = ({ list }: { list: Node }) => (style === null ? "marker" in list.attrs : list.type === type);

    let tr = state.tr;
    if (!listsAt(state).some(fits)) {
      if (style === null || isDisabled(isBullet ? "bulletList" : "orderedList")) return false;
      if (!toggleList(type, nodes.list_item)(state, dispatch && ((made) => (tr = made)), view)) return false;
    }
    if (!dispatch) return true;
    for (const { pos } of listsAt(tr).filter(fits)) tr.setNodeAttribute(pos, "marker", style === "decimal" ? null : style);
    dispatch(tr.scrollIntoView());
    return true;
  };

const signs: [style: string, label: string][] = [
  ["decimal", "1, 2, 3"], ["lower-alpha", "a, b, c"], ["upper-alpha", "A, B, C"], ["lower-roman", "i, ii, iii"],
  ["upper-roman", "I, II, III"], ["bengali", "১, ২, ৩"], ["kolom-bangla", "ক, খ, গ"],
];

const listStyleItem: ToolbarItem = {
  name: "listStyle",
  icon: icons.listStyle,
  isEnabled: (editor) => editor.can("setListStyle", "decimal") || editor.can("setListStyle", "disc"),
  popup(editor: Editor, close) {
    const list = currentList(editor.view.state)?.list;
    const items = [...signs, ...bulletStyles.map((style) => [style, editor.label(style)])];
    return listPicker({
      label: editor.label("listStyle"),
      items: items.map(([value, label]) => ({ value, label })).filter(({ value }) => editor.can("setListStyle", value)),
      current: list?.attrs.marker ?? (list?.type.name === "ordered_list" ? "decimal" : null),
      onPick(style) {
        close();
        editor.focus();
        editor.run("setListStyle", style);
      },
    });
  },
};

/** Nests or lifts list items. Inside a list it always handles the key, so Tab does not jump out of the text. */
const tab = (make: (itemType: NodeType) => Command): Command =>
  onItem((itemType) => (state, dispatch, view) => {
    make(itemType)(state, dispatch, view);
    return true;
  });

export function lists(): Extension {
  return {
    name: "lists",
    nodes: {
      bullet_list: {
        content: "list_item+",
        group: "block",
        attrs: { marker: listStyleAttr(bulletStyles) },
        parseDOM: [{ tag: "ul", getAttrs: (dom) => ({ marker: readListStyle(dom, bulletStyles) }) }],
        toDOM: ({ attrs }) => ["ul", writeListStyle(attrs.marker, bulletStyles), 0],
      },
      ordered_list: {
        attrs: { start: { default: 1, validate: "number" }, marker: listStyleAttr(numberStyles) },
        content: "list_item+",
        group: "block",
        parseDOM: [{ tag: "ol", getAttrs: (dom) => ({ start: (dom as HTMLOListElement).start, marker: readListStyle(dom, numberStyles) }) }],
        toDOM: ({ attrs }) => ["ol", { ...(attrs.start !== 1 && { start: attrs.start }), ...writeListStyle(attrs.marker, numberStyles) }, 0],
      },
      list_item: {
        content: "(paragraph | heading) block*",
        defining: true,
        parseDOM: [{ tag: "li" }],
        toDOM: () => ["li", 0],
      },
    },
    commands: (ctx) => ({
      toggleBulletList: () => toggleList(ctx.schema.nodes.bullet_list, ctx.schema.nodes.list_item),
      toggleOrderedList: () => toggleList(ctx.schema.nodes.ordered_list, ctx.schema.nodes.list_item),
      setListStyle: setListStyle(ctx),
    }),
    keys: ({ schema: { nodes } }) => ({
      "Mod-Shift-8": toggleList(nodes.bullet_list, nodes.list_item),
      "Mod-Shift-7": toggleList(nodes.ordered_list, nodes.list_item),
      Enter: onItem(splitItem),
      Tab: tab(sinkListItem),
      "Shift-Tab": tab(liftListItem),
    }),
    toolbar: [
      commandItem("bulletList", "toggleBulletList", {
        shortcut: "Mod-Shift-8",
        isActive: (editor) => currentList(editor.view.state)?.list.type.name === "bullet_list",
      }),
      commandItem("orderedList", "toggleOrderedList", {
        shortcut: "Mod-Shift-7",
        isActive: (editor) => currentList(editor.view.state)?.list.type.name === "ordered_list",
      }),
      listStyleItem,
    ],
    inputRules: ({ schema: { nodes }, isDisabled }) => [
      wrappingInputRule(/^\s*[-*]\s$/, nodes.bullet_list),
      wrappingInputRule(
        /^(\d{1,9})\.\s$/,
        nodes.ordered_list,
        (match) => ({ start: Number(match[1]) }),
        (match, before) => before.childCount + before.attrs.start === Number(match[1]),
      ),
      ...(isDisabled("listStyle") ? [] : [
        wrappingInputRule(
          /^([০-৯]{1,9})[.।]\s$/,
          nodes.ordered_list,
          (match) => ({ start: readNumber(match[1]), marker: "bengali" }),
          (match, before) => before.attrs.marker === "bengali" && before.childCount + before.attrs.start === readNumber(match[1]),
        ),
      ]),
    ],
  };
}
