import { TextSelection } from "prosemirror-state";
import type { Extension, ExtensionCommand } from "../core/extension";
import { insertBlock } from "../core/insert";
import { allow, videoEmbedUrl } from "../core/safe";
import { selectedNode } from "../core/selection";
import { videoDialog } from "../ui/media-dialogs";
import { commandItem } from "../ui/toolbar";

const read = (url: string | null) => {
  const src = videoEmbedUrl(url ?? "");
  return src !== null && { src };
};

/** Inserts a YouTube or Vimeo video after the selection, or changes the selected one. */
const insertVideo: ExtensionCommand = (args) => {
  const { url } = (args ?? {}) as { url?: unknown };
  const src = typeof url === "string" ? videoEmbedUrl(url) : null;
  return (state, dispatch) => {
    const { tr, selection, schema } = state;
    if (src === null || selection.$from.parent.type.spec.code) return false;
    if (!dispatch) return true;
    if (selectedNode(state, "video")) tr.setNodeAttribute(selection.from, "src", src);
    else {
      const after = insertBlock(tr, selection.to, schema.nodes.video.create({ src }));
      if (after >= 0) tr.setSelection(TextSelection.create(tr.doc, after + 1));
    }
    dispatch(tr.scrollIntoView());
    return true;
  };
};

export function video(): Extension {
  return {
    name: "video",
    nodes: {
      video: {
        attrs: { src: { validate: allow((v) => typeof v === "string" && videoEmbedUrl(v) === v, "video address") } },
        group: "block",
        draggable: true,
        parseDOM: [
          { tag: "iframe[src]", getAttrs: (dom) => read(dom.getAttribute("src")) },
          { tag: "oembed[url]", getAttrs: (dom) => read(dom.getAttribute("url")) },
        ],
        toDOM: ({ attrs }) => [
          "figure",
          [
            "iframe",
            {
              src: attrs.src,
              width: "640",
              height: "360",
              title: "Video",
              loading: "lazy",
              allow: "encrypted-media; picture-in-picture",
              allowfullscreen: "",
              referrerpolicy: "strict-origin-when-cross-origin", // YouTube refuses to play without a referrer
            },
          ],
        ],
      },
    },
    commands: () => ({ insertVideo }),
    toolbar: [
      commandItem("video", "insertVideo", {
        isEnabled: (editor) => editor.can("insertVideo", { url: "https://vimeo.com/1" }),
        isActive: (editor) => !!selectedNode(editor.view.state, "video"),
        run: undefined,
        popup: videoDialog,
      }),
    ],
  };
}
