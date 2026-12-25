import { Slice } from "prosemirror-model";
import { Plugin } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import type { Extension } from "../core/extension";
import { readSpacesIn } from "../core/html";
import { cleanPastedHTML } from "../paste/clean";

/** On an empty line, the first pasted paragraph takes its place, with its alignment and other settings. */
function keepFirstSettings(slice: Slice, { state }: EditorView): Slice {
  const { $from, empty } = state.selection;
  const first = slice.content.firstChild;
  if (slice.openStart !== 1 || !empty || first?.type.name !== "paragraph" || first.type !== $from.parent.type) return slice;
  if ($from.parent.content.size || first.hasMarkup(first.type)) return slice;
  return new Slice(slice.content, 0, slice.openEnd);
}

/** Cleans what is pasted or dropped from Word, Excel, Google Docs and web pages. */
export function paste(): Extension {
  let own = false; // from this editor, where every space is already right
  return {
    name: "paste",
    plugins: ({ hasDisabled }) => [
      new Plugin({
        props: {
          transformPastedHTML(html) {
            // A copy from this editor carries its surrounding nodes in data-pm-slice. Any page can write that, but
            // ProseMirror skips nodes whose attributes the schema refuses, and every attribute is checked there.
            const clean = cleanPastedHTML(html);
            own = clean.own;
            // The surrounding nodes would come back without passing the parser, which leaves out disabled features.
            return hasDisabled ? clean.html.replace(/ data-pm-slice="[^"]*"/g, "") : clean.html;
          },
          transformPasted: (slice, view, plain) =>
            keepFirstSettings(plain || own ? slice : readSpacesIn(slice), view),
        },
      }),
    ],
  };
}
