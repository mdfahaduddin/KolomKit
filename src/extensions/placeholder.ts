import { Plugin } from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";
import { isEmptyDocument } from "../core/html";

/** Shows text in an empty document. It is a decoration, so it is never part of the content. */
export function placeholderPlugin(getText: () => string): Plugin {
  return new Plugin({
    props: {
      decorations({ doc }) {
        const text = getText();
        if (!text || !isEmptyDocument(doc)) return null;
        return DecorationSet.create(doc, [
          Decoration.node(0, doc.content.size, { class: "kolom-placeholder", "data-placeholder": text }),
        ]);
      },
    },
  });
}
