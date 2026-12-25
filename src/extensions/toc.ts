import type { Node } from "prosemirror-model";
import { Plugin, TextSelection, type Command } from "prosemirror-state";
import type { EditorView, NodeView } from "prosemirror-view";
import type { Extension } from "../core/extension";
import { insertBlock } from "../core/insert";
import { tocEntries, tocList } from "../core/toc";
import { commandItem } from "../ui/toolbar";

const insertTableOfContents: Command = (state, dispatch) => {
  const { tr, selection, schema } = state;
  if (selection.$from.parent.type.spec.code) return false;
  if (!dispatch) return true;
  const after = insertBlock(tr, selection.to, schema.nodes.toc.create());
  if (after >= 0) tr.setSelection(TextSelection.create(tr.doc, after + 1));
  dispatch(tr.scrollIntoView());
  return true;
};

/** Headings with text, and where they are. */
function headings(doc: Node): { level: number; text: string; pos: number }[] {
  const found: { level: number; text: string; pos: number }[] = [];
  doc.descendants((node, pos) => {
    if (node.type.name === "heading" && node.textContent.trim()) found.push({ level: node.attrs.level, text: node.textContent, pos });
    return !node.isTextblock;
  });
  return found;
}

/** A list of the headings that follows the text. It is written into the HTML when the document is saved. */
export function toc(): Extension {
  return {
    name: "toc",
    nodes: {
      toc: {
        group: "block",
        draggable: true,
        parseDOM: [{ tag: "nav.kolom-toc" }],
        toDOM: () => ["nav", { class: "kolom-toc" }],
      },
    },
    commands: () => ({ insertTableOfContents: () => insertTableOfContents }),
    toolbar: [commandItem("tableOfContents", "insertTableOfContents")],
    plugins: ({ label }) => {
      const shown = new Set<HTMLElement>();
      const fill = (dom: HTMLElement, doc: Node) => {
        const entries = tocEntries(headings(doc));
        dom.replaceChildren(entries.length ? tocList(entries, document) : label("tableOfContentsEmpty"));
      };
      const create = (_node: Node, view: EditorView): NodeView => {
        const dom = document.createElement("nav");
        dom.className = "kolom-toc";
        dom.addEventListener("click", (event) => {
          const link = (event.target as Element).closest("a");
          if (!link) return;
          event.preventDefault();
          const heading = headings(view.state.doc)[[...dom.querySelectorAll("a")].indexOf(link)];
          if (!heading) return;
          view.focus();
          view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, heading.pos + 1)).scrollIntoView());
        });
        shown.add(dom);
        fill(dom, view.state.doc);
        return {
          dom,
          stopEvent: (event) => event.target instanceof Element && !!event.target.closest("a"),
          ignoreMutation: () => true,
          destroy: () => shown.delete(dom),
        };
      };
      return [
        new Plugin({
          props: { nodeViews: { toc: create } },
          view: () => ({
            update(view, before) {
              if (!before.doc.eq(view.state.doc)) for (const dom of shown) fill(dom, view.state.doc);
            },
          }),
        }),
      ];
    },
  };
}
