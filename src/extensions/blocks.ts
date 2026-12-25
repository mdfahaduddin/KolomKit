import {
  chainCommands, createParagraphNear, liftEmptyBlock, newlineInCode, setBlockType, splitBlockAs, wrapIn,
} from "prosemirror-commands";
import { InputRule, textblockTypeInputRule, wrappingInputRule } from "prosemirror-inputrules";
import type { Attrs, NodeType, Schema } from "prosemirror-model";
import { TextSelection, type Command, type Transaction } from "prosemirror-state";
import { liftTarget } from "prosemirror-transform";
import { alignments, blockAttrs, lineHeights } from "../core/block-attrs";
import { allow, isLanguage, oneOf } from "../core/safe";
import type { Editor } from "../core/editor";
import type { Extension, ExtensionCommand } from "../core/extension";
import { textAfter } from "../core/insert";
import { icons } from "../ui/icons.generated";
import { listPicker, type ListItem } from "../ui/pickers";
import { commandItem, type ToolbarItem } from "../ui/toolbar";

/** Changes the block type and keeps alignment, line height, indent and direction. */
function changeType(type: NodeType, attrs: Attrs | null = null): Command {
  return (state, dispatch) => {
    if (!setBlockType(type, attrs)(state)) return false;
    if (!dispatch) return true;
    const { tr, selection } = state;
    for (const { $from, $to } of selection.ranges)
      tr.setBlockType($from.pos, $to.pos, type, (node) =>
        type.spec.attrs && "align" in type.spec.attrs ? { ...blockAttrs.keep(node), ...attrs } : attrs);
    dispatch(tr.scrollIntoView());
    return true;
  };
}

/** Sets one shared setting on every selected block that has it. */
export function updateBlocks(name: string, next: (current: unknown) => unknown): Command {
  return (state, dispatch) => {
    const { tr, selection } = state;
    let found = false;
    for (const { $from, $to } of selection.ranges)
      state.doc.nodesBetween($from.pos, $to.pos, (node, pos) => {
        // Without `dispatch` one block is enough. The toolbar asks after every change, also in long documents.
        if (found && !dispatch) return false;
        if (!(name in node.attrs)) return;
        const value = next(node.attrs[name]);
        if (value === undefined) return;
        found = true;
        if (dispatch) tr.setNodeAttribute(pos, name, value);
      });
    if (found) dispatch?.(tr.scrollIntoView());
    return found;
  };
}

const choice =
  (name: string, allowed: string[]): ExtensionCommand =>
  (args) =>
    args === null || allowed.includes(args as string) ? updateBlocks(name, () => args) : () => false;

function toggleBlockquote(type: NodeType): Command {
  return (state, dispatch, view) => {
    const { $from, $to, ranges } = state.selection;
    if (ranges.length > 1) return false; // several table cells
    const range = $from.blockRange($to, (node) => node.type === type);
    if (!range) return wrapIn(type)(state, dispatch, view);
    const target = liftTarget(range);
    if (target === null) return false;
    dispatch?.(state.tr.lift(range, target).scrollIntoView());
    return true;
  };
}

/** Replaces the selection with a line, and puts the cursor in a paragraph after it. */
function addRule(tr: Transaction, schema: Schema): Transaction {
  const rule = schema.nodes.horizontal_rule.create();
  tr.replaceSelectionWith(rule);
  const after = textAfter(tr, rule);
  return after < 0 ? tr : tr.setSelection(TextSelection.create(tr.doc, after + 1)).scrollIntoView();
}

const levels = [1, 2, 3, 4, 5, 6];

function blockLabel(editor: Editor, type: string | null): string {
  const level = /^heading(\d)$/.exec(type ?? "")?.[1];
  if (level) return `${editor.label("heading")} ${level}`;
  return editor.label(type === "paragraph" ? "paragraph" : type === "code_block" ? "codeBlock" : "blockType");
}

const blockTypeItem: ToolbarItem = {
  name: "blockType",
  text: (editor) => blockLabel(editor, editor.blockType()),
  popup: (editor, close) =>
    listPicker({
      label: editor.label("blockType"),
      items: [
        { label: editor.label("paragraph"), value: "paragraph" },
        ...levels.map((level) => ({
          label: blockLabel(editor, `heading${level}`),
          value: `heading${level}`,
          style: `font-weight: 700; font-size: ${1.5 - level * 0.08}em`,
        })),
      ],
      current: editor.blockType(),
      onPick: (value) => {
        close();
        editor.focus();
        if (value === "paragraph") editor.run("setParagraph");
        else editor.run("setHeading", Number(value!.slice(-1)));
      },
    }),
};

const settingItem = (
  name: "align" | "lineHeight" | "direction",
  command: string,
  items: (editor: Editor) => ListItem[],
  attr: string = name,
): ToolbarItem => ({
  name,
  icon: icons[name],
  isEnabled: (editor) => editor.can(command, null),
  popup: (editor, close) =>
    listPicker({
      label: editor.label(name),
      items: [{ label: editor.label("default"), value: null }, ...items(editor)],
      current: editor.blockValue(attr) as string | null,
      onPick: (value) => {
        close();
        editor.focus();
        editor.run(command, value);
      },
    }),
});

const alignIcons: Record<string, string> = {
  left: icons.align,
  center: icons.alignCenter,
  right: icons.alignRight,
  justify: icons.alignJustify,
};

/** The language is written as a class such as "language-js", on the code or on the block. */
function readLanguage(pre: HTMLElement): string | null {
  const classes = `${pre.querySelector("code")?.className ?? ""} ${pre.className}`;
  const name = /(?:^|\s)lang(?:uage)?-(\S+)/.exec(classes)?.[1];
  return isLanguage(name) ? name : null;
}

export function blocks(): Extension {
  return {
    name: "blocks",
    nodes: {
      heading: {
        attrs: { ...blockAttrs.attrs, level: { default: 1, validate: oneOf(levels, "heading level") } },
        content: "inline*",
        group: "block",
        defining: true,
        parseDOM: levels.map((level) => ({
          tag: `h${level}`,
          getAttrs: (dom) => ({ ...blockAttrs.parse(dom), level }),
        })),
        toDOM: (node) => [`h${levels.includes(node.attrs.level) ? node.attrs.level : 1}`, blockAttrs.render(node), 0],
      },
      blockquote: {
        content: "block+",
        group: "block",
        defining: true,
        parseDOM: [{ tag: "blockquote" }],
        toDOM: () => ["blockquote", 0],
      },
      code_block: {
        content: "text*",
        marks: "",
        group: "block",
        code: true,
        defining: true,
        attrs: { language: { default: null, validate: allow((v) => v === null || isLanguage(v), "code language") } },
        parseDOM: [{ tag: "pre", preserveWhitespace: "full", getAttrs: (dom) => ({ language: readLanguage(dom) }) }],
        toDOM: ({ attrs: { language } }) =>
          ["pre", ["code", isLanguage(language) ? { class: `language-${language}` } : {}, 0]],
      },
      horizontal_rule: { group: "block", parseDOM: [{ tag: "hr" }], toDOM: () => ["hr"] },
    },

    toolbar: [
      blockTypeItem,
      commandItem("blockquote", "toggleBlockquote", { isActive: (editor) => editor.isInside("blockquote") }),
      commandItem("codeBlock", "toggleCodeBlock", { isActive: (editor) => editor.isInside("code_block") }),
      commandItem("horizontalRule", "insertHorizontalRule"),
      settingItem("align", "setAlign", (editor) =>
        alignments.map((value) => ({ label: editor.label(value), value, icon: alignIcons[value] }))),
      settingItem("lineHeight", "setLineHeight", () => lineHeights.map((value) => ({ label: value, value }))),
      settingItem("direction", "setDirection", (editor) => [
        { label: editor.label("ltr"), value: "ltr", icon: icons.direction },
        { label: editor.label("rtl"), value: "rtl", icon: icons.directionRtl },
      ], "dir"),
    ],

    commands: ({ schema }) => {
      const { paragraph, heading, blockquote, code_block } = schema.nodes;
      return {
        setParagraph: () => changeType(paragraph),
        setHeading: (level) =>
          levels.includes(level as number) ? changeType(heading, { level }) : () => false,
        toggleBlockquote: () => toggleBlockquote(blockquote),
        toggleCodeBlock: () => (state, dispatch, view) =>
          (state.selection.$from.parent.type === code_block ? changeType(paragraph) : changeType(code_block))(
            state, dispatch, view),
        setCodeLanguage: (language) => (state, dispatch) => {
          const { $from } = state.selection;
          if ($from.parent.type !== code_block || (language !== null && !isLanguage(language))) return false;
          dispatch?.(state.tr.setNodeAttribute($from.before(), "language", language));
          return true;
        },
        insertHorizontalRule: () => (state, dispatch) => {
          const { $from, ranges } = state.selection;
          if ($from.parent.type.spec.code || ranges.length > 1) return false;
          dispatch?.(addRule(state.tr, schema));
          return true;
        },
        setAlign: choice("align", alignments),
        setLineHeight: choice("lineHeight", lineHeights),
        setDirection: choice("dir", ["ltr", "rtl"]),
      };
    },

    keys: ({ schema }) => ({
      "Mod-Alt-0": changeType(schema.nodes.paragraph),
      ...Object.fromEntries(
        levels.map((level) => [`Mod-Alt-${level}`, changeType(schema.nodes.heading, { level })]),
      ),
      Enter: chainCommands(
        newlineInCode,
        createParagraphNear,
        liftEmptyBlock,
        // Like the default, but a new paragraph keeps the alignment and other settings.
        splitBlockAs((node, atEnd) =>
          atEnd && "align" in node.attrs ? { type: schema.nodes.paragraph, attrs: blockAttrs.keep(node) } : null),
      ),
    }),

    inputRules: ({ schema }) => [
      textblockTypeInputRule(/^(#{1,6})\s$/, schema.nodes.heading, (match) => ({ level: match[1].length })),
      wrappingInputRule(/^\s*>\s$/, schema.nodes.blockquote),
      textblockTypeInputRule(/^```$/, schema.nodes.code_block),
      new InputRule(/^---$/, (state, _match, start, end) => addRule(state.tr.delete(start, end), schema)),
    ],
  };
}
