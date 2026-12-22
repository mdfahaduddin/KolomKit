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

/** The HTML with only the open depths in `data-pm-slice`. */
function withoutContext(html: string): string {
  if (!html.includes("data-pm-slice")) return html;
  const inert = document.implementation.createHTMLDocument("");
  inert.body.innerHTML = html;
  for (const element of inert.querySelectorAll("[data-pm-slice]"))
    element.setAttribute("data-pm-slice", /^\d+ \d+/.exec(element.getAttribute("data-pm-slice")!)?.[0] ?? "0 0");
  return inert.body.innerHTML;
}

/** Cleans what is pasted or dropped from Word, Excel, Google Docs and web pages. */
export function paste(): Extension {
  let own = false; // from this editor, where every space is already right
  return {
    name: "paste",
    plugins: () => [
      new Plugin({
        props: {
          transformPastedHTML(html) {
            // ProseMirror rebuilds the nodes named in this attribute with any attributes in it. Any page can put
            // it on the clipboard, so only the open depths are kept, which ProseMirror also reads.
            html = withoutContext(html);
            const clean = cleanPastedHTML(html);
            own = clean === null;
            return clean ?? html;
          },
          transformPasted: (slice, view, plain) =>
            keepFirstSettings(plain || own ? slice : readSpacesIn(slice), view),
        },
      }),
    ],
  };
}
