import type { MarkSpec, MarkType, ParseRule } from "prosemirror-model";
import type { Command } from "prosemirror-state";
import type { Extension, ExtensionCommand } from "../core/extension";
import { icons } from "../ui/icons.generated";
import { colorPicker, listPicker, type ListItem } from "../ui/pickers";
import type { ToolbarItem } from "../ui/toolbar";
import { asLoaded, safeColor, safeFontFamily, safeFontSize } from "../core/safe";

type Check = (value: string) => string | null;

function valueMark(tag: string, property: string, check: Check, parseDOM: ParseRule[] = []): MarkSpec {
  return {
    attrs: { value: { validate: "string" } },
    parseDOM: [
      ...parseDOM,
      {
        style: property,
        getAttrs: (css) => {
          const value = check(css as string);
          return value !== null && { value };
        },
      },
    ],
    toDOM: (m) => [tag, { style: `${property}: ${m.attrs.value}` }, 0],
  };
}

function setValue(type: MarkType, value: string | null): Command {
  return (state, dispatch) => {
    const { tr, selection } = state;
    const applies = selection.ranges.some(({ $from, $to }) => {
      let found = selection.empty && $from.parent.inlineContent && $from.parent.type.allowsMarkType(type);
      state.doc.nodesBetween($from.pos, $to.pos, (node) => {
        if (node.inlineContent && node.type.allowsMarkType(type)) found = true;
      });
      return found;
    });
    if (!applies) return false;
    if (!dispatch) return true;
    if (selection.empty) {
      if (value === null) tr.removeStoredMark(type);
      else tr.addStoredMark(type.create({ value }));
    } else {
      for (const { $from, $to } of selection.ranges) {
        if (value === null) tr.removeMark($from.pos, $to.pos, type);
        else tr.addMark($from.pos, $to.pos, type.create({ value }));
      }
    }
    dispatch(tr.scrollIntoView());
    return true;
  };
}

const command =
  (type: MarkType, property: string, check: Check): ExtensionCommand =>
  (args) => {
    const checked = typeof args === "string" ? check(args) : null;
    const value = checked && asLoaded(property, checked);
    return value === null && args !== null ? () => false : setValue(type, value);
  };

// Names only: a font shows if the reader's device or the app has it.
const fonts = ["Arial", "Georgia", "Times New Roman", "Courier New", "Verdana", "Noto Sans Bengali", "SolaimanLipi"];
const sizes = [12, 14, 16, 18, 20, 24, 30, 36, 48];
const firstFont = (value: string) => value.split(",")[0].replace(/["']/g, "").trim();

const listItem = (name: string, command: string, items: ListItem[], show: (value: string) => string): ToolbarItem => ({
  name,
  isEnabled: (editor) => editor.can(command, null),
  text: (editor) => {
    const value = editor.markValue(name);
    return value === null ? editor.label(name) : show(value);
  },
  popup: (editor, close) => {
    const value = editor.markValue(name);
    return listPicker({
      label: editor.label(name),
      items: [{ label: editor.label("default"), value: null }, ...items],
      current: value && (items.find((i) => show(i.value!) === show(value))?.value ?? value),
      onPick: (picked) => {
        close();
        editor.focus();
        editor.run(command, picked);
      },
    });
  },
});

const colorItem = (name: "textColor" | "highlight", command: string): ToolbarItem => ({
  name,
  icon: icons[name],
  color: (editor) => editor.markValue(name),
  isEnabled: (editor) => editor.can(command, null),
  popup: (editor, close) =>
    colorPicker({
      label: editor.label(name),
      current: editor.markValue(name),
      text: (key) => editor.label(key),
      onPick: (picked) => {
        close();
        editor.focus();
        editor.run(command, picked);
      },
    }),
});

/** Colours, fonts and sizes. Each mark holds its CSS value in `value`. */
export function textStyle(): Extension {
  return {
    name: "textStyle",
    marks: {
      textColor: valueMark("span", "color", safeColor),
      highlight: valueMark("mark", "background-color", safeColor, [
        { tag: "mark", getAttrs: (dom) => ({ value: safeColor(dom.style.backgroundColor) ?? "yellow" }) },
      ]),
      fontFamily: valueMark("span", "font-family", safeFontFamily),
      fontSize: valueMark("span", "font-size", safeFontSize),
    },
    toolbar: [
      listItem(
        "fontFamily",
        "setFontFamily",
        fonts.map((font) => ({ label: font, value: font, style: `font-family: "${font}"` })),
        firstFont,
      ),
      listItem(
        "fontSize",
        "setFontSize",
        sizes.map((size) => ({ label: String(size), value: `${size}px` })),
        (value) => value.replace(/px$/, ""),
      ),
      colorItem("textColor", "setTextColor"),
      colorItem("highlight", "setHighlight"),
    ],
    commands: ({ schema }) => ({
      setTextColor: command(schema.marks.textColor, "color", safeColor),
      setHighlight: command(schema.marks.highlight, "background-color", safeColor),
      setFontFamily: command(schema.marks.fontFamily, "font-family", safeFontFamily),
      setFontSize: command(schema.marks.fontSize, "font-size", safeFontSize),
    }),
  };
}
