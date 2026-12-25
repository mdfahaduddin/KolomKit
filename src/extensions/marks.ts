import { toggleMark } from "prosemirror-commands";
import type { MarkSpec, MarkType, ParseRule } from "prosemirror-model";
import type { Command } from "prosemirror-state";
import { commandItem } from "../ui/toolbar";
import type { Extension } from "../core/extension";

/** Skips a tag whose own style switches it off, as in the <b> Google Docs wraps around a copy. */
const switchedOff: Record<string, (style: CSSStyleDeclaration) => boolean> = {
  strong: (style) => /^(normal|400)$/.test(style.fontWeight),
  em: (style) => style.fontStyle === "normal",
};
switchedOff.b = switchedOff.strong;
switchedOff.i = switchedOff.em;

const tags = (...names: string[]): ParseRule[] =>
  names.map((tag) => ({ tag, getAttrs: ({ style }) => (switchedOff[tag]?.(style) ? false : null) }));
const style = (name: string, pattern: RegExp): ParseRule => ({
  style: name,
  getAttrs: (value) => (pattern.test(value as string) ? null : false),
});
/** Lets inner HTML switch a mark off. */
const clear = (name: string, value: string, mark: string): ParseRule => ({
  style: `${name}=${value}`,
  clearMark: (m) => m.type.name === mark,
});
const mark = (tag: string, parseDOM: ParseRule[], rest: Partial<MarkSpec> = {}): MarkSpec => ({
  parseDOM: [...tags(tag), ...parseDOM],
  toDOM: () => [tag, 0],
  ...rest,
});

export function marks(): Extension {
  const specs: Record<string, MarkSpec> = {
    bold: mark("strong", [
      ...tags("b"),
      clear("font-weight", "normal", "bold"),
      clear("font-weight", "400", "bold"),
      style("font-weight", /^(bold|bolder|[6-9]\d\d)$/),
    ]),
    italic: mark("em", [...tags("i"), clear("font-style", "normal", "italic"), style("font-style", /^italic$/)]),
    underline: mark("u", [style("text-decoration", /\bunderline\b/), style("text-decoration-line", /\bunderline\b/)]),
    strike: mark("s", [
      ...tags("del", "strike"),
      style("text-decoration", /\bline-through\b/),
      style("text-decoration-line", /\bline-through\b/),
    ]),
    subscript: mark("sub", [style("vertical-align", /^sub$/)], { excludes: "subscript superscript" }),
    superscript: mark("sup", [style("vertical-align", /^super$/)], { excludes: "subscript superscript" }),
    code: mark("code", [], {
      code: true,
      excludes: "code bold italic underline strike subscript superscript textColor highlight fontFamily fontSize",
    }),
  };

  return {
    name: "marks",
    marks: specs,
    toolbar: [
      ...(
        [
          ["bold", "toggleBold", "Mod-B"],
          ["italic", "toggleItalic", "Mod-I"],
          ["underline", "toggleUnderline", "Mod-U"],
          ["strike", "toggleStrike", "Mod-Shift-X"],
          ["code", "toggleCode", "Mod-E"],
          ["subscript", "toggleSubscript", "Mod-,"],
          ["superscript", "toggleSuperscript", "Mod-."],
        ] as const
      ).map(([name, command, shortcut]) =>
        commandItem(name, command, { shortcut, isActive: (editor) => editor.isActive(name) })),
      commandItem("clearFormatting", "clearFormatting", { shortcut: "Mod-\\" }),
    ],
    commands: ({ schema }) => ({
      toggleBold: () => toggle(schema.marks.bold),
      toggleItalic: () => toggle(schema.marks.italic),
      toggleUnderline: () => toggle(schema.marks.underline),
      toggleStrike: () => toggle(schema.marks.strike),
      toggleSubscript: () => toggle(schema.marks.subscript),
      toggleSuperscript: () => toggle(schema.marks.superscript),
      toggleCode: () => toggle(schema.marks.code),
      clearFormatting: () => clearFormatting,
    }),
    keys: ({ schema }) => ({
      "Mod-b": toggle(schema.marks.bold),
      "Mod-i": toggle(schema.marks.italic),
      "Mod-u": toggle(schema.marks.underline),
      "Mod-Shift-x": toggle(schema.marks.strike),
      "Mod-,": toggle(schema.marks.subscript),
      "Mod-.": toggle(schema.marks.superscript),
      "Mod-e": toggle(schema.marks.code),
      "Mod-\\": clearFormatting,
    }),
  };
}

/** Adds the mark unless all of the selection has it, which is also when its button shows as on. */
const toggle = (type: MarkType) => toggleMark(type, null, { removeWhenPresent: false });

/** Removes every mark except links, and those that are not formatting, such as comments. */
const clearFormatting: Command = (state, dispatch) => {
  if (!dispatch) return true;
  const { tr, selection, schema } = state;
  for (const type of Object.values(schema.marks)) {
    if (type.name === "link" || type.spec.keep) continue;
    if (selection.empty) tr.removeStoredMark(type);
    else for (const { $from, $to } of selection.ranges) tr.removeMark($from.pos, $to.pos, type);
  }
  dispatch(tr);
  return true;
};
