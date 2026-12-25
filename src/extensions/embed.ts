import { TextSelection } from "prosemirror-state";
import type { Extension, ExtensionCommand } from "../core/extension";
import { insertBlock } from "../core/insert";
import { allow, embedUrl } from "../core/safe";
import { selectedNode } from "../core/selection";
import { embedDialog } from "../ui/media-dialogs";
import { commandItem } from "../ui/toolbar";

const usualHeight = 360;
const isHeight = (v: unknown) => Number.isInteger(v) && (v as number) >= 50 && (v as number) <= 2000;
const readHeight = (value: unknown) => {
  const height = typeof value === "string" && /^\d{1,4}(px)?$/.test(value) ? parseInt(value) : value;
  return isHeight(height) ? (height as number) : usualHeight;
};

/** Pages of other sites, only from the hosts the app allows. */
export function embed(hosts: readonly string[]): Extension {
  for (const host of hosts)
    if (!/^[a-z\d.-]+$/.test(host)) throw new Error(`\`embeds\` needs plain lowercase host names such as "codepen.io", not "${host}"`);

  const insertEmbed: ExtensionCommand = (args) => {
    const { url, height } = (args ?? {}) as Record<string, unknown>;
    const src = typeof url === "string" ? embedUrl(url, hosts) : null;
    return (state, dispatch) => {
      const { tr, selection, schema } = state;
      if (src === null || selection.$from.parent.type.spec.code) return false;
      if (!dispatch) return true;
      const attrs = { src, height: readHeight(height) };
      if (selectedNode(state, "embed")) tr.setNodeMarkup(selection.from, null, attrs);
      else {
        const after = insertBlock(tr, selection.to, schema.nodes.embed.create(attrs));
        if (after >= 0) tr.setSelection(TextSelection.create(tr.doc, after + 1));
      }
      dispatch(tr.scrollIntoView());
      return true;
    };
  };

  return {
    name: "embed",
    nodes: {
      embed: {
        attrs: {
          src: { validate: allow((v) => typeof v === "string" && embedUrl(v, hosts) === v, "embed address") },
          height: { default: usualHeight, validate: allow(isHeight, "embed height") },
        },
        group: "block",
        draggable: true,
        parseDOM: [{
          tag: "iframe[src]",
          getAttrs(dom) {
            const src = embedUrl(dom.getAttribute("src") ?? "", hosts);
            return src !== null && { src, height: readHeight(dom.getAttribute("height")) };
          },
        }],
        toDOM: ({ attrs }) => [
          "figure",
          { class: "kolom-embed" },
          [
            "iframe",
            {
              src: attrs.src,
              height: String(attrs.height),
              title: new URL(attrs.src).hostname,
              // It cannot replace the page around it, or download files. The app's own site is never allowed as an
              // embed, because with these two together it could remove its own sandbox.
              sandbox: "allow-scripts allow-same-origin allow-forms allow-popups",
              loading: "lazy",
              allowfullscreen: "",
              referrerpolicy: "strict-origin-when-cross-origin",
            },
          ],
        ],
      },
    },
    commands: () => ({ insertEmbed }),
    toolbar: [
      commandItem("embed", "insertEmbed", {
        isEnabled: (editor) => hosts.length > 0 && editor.can("insertEmbed", { url: `https://${hosts[0]}/` }),
        isActive: (editor) => !!selectedNode(editor.view.state, "embed"),
        run: undefined,
        popup: (editor, close) => embedDialog(editor, close, hosts),
      }),
    ],
  };
}
