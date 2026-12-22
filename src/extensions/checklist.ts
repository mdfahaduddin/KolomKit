import { InputRule } from "prosemirror-inputrules";
import type { Node } from "prosemirror-model";
import { Plugin, type Command } from "prosemirror-state";
import type { EditorView, NodeView, ViewMutationRecord } from "prosemirror-view";
import { commandItem } from "../ui/toolbar";
import type { Extension } from "../core/extension";
import { currentList, toggleList } from "./lists";

/** An item with a real checkbox, so it works with a keyboard and a screen reader. */
class CheckItemView implements NodeView {
  readonly dom = document.createElement("li");
  readonly contentDOM = document.createElement("div");
  private readonly input = document.createElement("input");

  constructor(node: Node, view: EditorView, getPos: () => number | undefined) {
    this.input.type = "checkbox";
    this.input.setAttribute("form", ""); // keeps it out of any form around the editor
    this.input.contentEditable = "false";
    this.input.addEventListener("click", (event) => {
      if (!view.editable) event.preventDefault();
    });
    this.input.addEventListener("change", () => {
      const pos = getPos();
      if (pos !== undefined) view.dispatch(view.state.tr.setNodeAttribute(pos, "checked", this.input.checked));
    });
    this.dom.append(this.input, this.contentDOM);
    this.show(node);
  }

  update(node: Node): boolean {
    if (node.type.name !== "check_item") return false;
    this.show(node);
    return true;
  }

  stopEvent(event: Event): boolean {
    return event.target === this.input;
  }

  ignoreMutation(mutation: ViewMutationRecord): boolean {
    return mutation.type !== "selection" && !this.contentDOM.contains(mutation.target);
  }

  private show(node: Node): void {
    this.dom.dataset.checked = String(node.attrs.checked);
    this.input.checked = node.attrs.checked;
    this.input.setAttribute("aria-label", node.firstChild?.textContent || "Item");
  }
}

const toggleChecked: Command = (state, dispatch) => {
  const { $from } = state.selection;
  for (let depth = $from.depth; depth > 0; depth--) {
    const node = $from.node(depth);
    if (node.type.name !== "check_item") continue;
    dispatch?.(state.tr.setNodeAttribute($from.before(depth), "checked", !node.attrs.checked));
    return true;
  }
  return false;
};

export function checklist(): Extension {
  return {
    name: "checklist",
    nodes: {
      check_list: {
        content: "check_item+",
        group: "block",
        parseDOM: [{ tag: "ul.kolom-checklist", priority: 60 }],
        toDOM: () => ["ul", { class: "kolom-checklist" }, 0],
      },
      check_item: {
        attrs: { checked: { default: false, validate: "boolean" } },
        content: "(paragraph | heading) block*",
        defining: true,
        parseDOM: [
          {
            tag: "li",
            context: "check_list/",
            priority: 60,
            getAttrs: (dom) => ({ checked: dom.dataset.checked === "true" }),
          },
        ],
        toDOM: ({ attrs }) => ["li", { "data-checked": String(attrs.checked) }, 0],
      },
    },
    commands: ({ schema: { nodes } }) => ({
      toggleChecklist: () => toggleList(nodes.check_list, nodes.check_item),
      toggleChecked: () => toggleChecked,
    }),
    keys: ({ schema: { nodes } }) => ({
      "Mod-Shift-9": toggleList(nodes.check_list, nodes.check_item),
      "Mod-Enter": toggleChecked,
    }),
    toolbar: [
      commandItem("checklist", "toggleChecklist", {
        shortcut: "Mod-Shift-9",
        isActive: (editor) => currentList(editor.view.state)?.list.type.name === "check_list",
      }),
    ],
    inputRules: ({ schema: { nodes } }) => [
      new InputRule(/^\[( |x)?\]\s$/, (state, match, start, end) => {
        const tr = state.tr.delete(start, end);
        const $start = tr.doc.resolve(start);
        const range = $start.blockRange();
        if (!range || range.parent.type.name !== "doc") return null;
        return tr.wrap(range, [
          { type: nodes.check_list },
          { type: nodes.check_item, attrs: { checked: match[1] === "x" } },
        ]);
      }),
    ],
    plugins: () => [
      new Plugin({
        props: { nodeViews: { check_item: (node, view, getPos) => new CheckItemView(node, view, getPos) } },
      }),
    ],
  };
}
