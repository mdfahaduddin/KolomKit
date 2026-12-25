import { Plugin, TextSelection } from "prosemirror-state";
import type { Extension, ExtensionCommand } from "../core/extension";
import { insertBlock } from "../core/insert";
import { allow, fileName, safeImageUrl } from "../core/safe";
import { selectedNode } from "../core/selection";
import { fileDialog } from "../ui/media-dialogs";
import { commandItem } from "../ui/toolbar";

const isSize = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0;

function showSize(bytes: number): string {
  const units = ["B", "KB", "MB", "GB", "TB"];
  let i = 0;
  for (; bytes >= 1024 && i < units.length - 1; i++) bytes /= 1024;
  return `${i ? Number(bytes.toFixed(1)) : bytes} ${units[i]}`;
}

/** Changes the selected file, or adds one after the selection. */
const setFile: ExtensionCommand = (args) => {
  const { href, name, size } = (args ?? {}) as Record<string, unknown>;
  const url = typeof href === "string" ? safeImageUrl(href) : null;
  const attrs = url !== null && typeof name === "string" && fileName(name)
    ? { href: url, name: fileName(name), size: isSize(size) ? size : null } : null;
  return (state, dispatch) => {
    const { tr, selection, schema } = state;
    if (!attrs || selection.$from.parent.type.spec.code) return false;
    if (!dispatch) return true;
    if (selectedNode(state, "file")) tr.setNodeMarkup(selection.from, null, attrs);
    else {
      const after = insertBlock(tr, selection.to, schema.nodes.file.create(attrs));
      if (after >= 0) tr.setSelection(TextSelection.create(tr.doc, after + 1));
    }
    dispatch(tr.scrollIntoView());
    return true;
  };
};

/** Attached files, such as a PDF, as a link on a line of its own. */
export function file(): Extension {
  return {
    name: "file",
    nodes: {
      file: {
        attrs: {
          href: { validate: allow((v) => typeof v === "string" && safeImageUrl(v) !== null, "file address") },
          name: { validate: allow((v) => typeof v === "string" && !!v && fileName(v) === v, "file name") },
          size: { default: null, validate: allow((v) => v === null || isSize(v), "file size") },
        },
        group: "block",
        draggable: true,
        leafText: ({ attrs }) => attrs.name,
        parseDOM: [{
          tag: "p.kolom-file",
          priority: 60, // before other paragraphs
          getAttrs(dom) {
            const link = dom.querySelector("a[href]");
            const href = safeImageUrl(link?.getAttribute("href") ?? "");
            const name = fileName(link?.textContent ?? "");
            const size = /^\d{1,15}$/.test(dom.dataset.size ?? "") ? Number(dom.dataset.size) : null;
            return href !== null && !!name && { href, name, size };
          },
        }],
        toDOM: ({ attrs: { href, name, size } }) => [
          "p",
          { class: "kolom-file", ...(size !== null && { "data-size": String(size) }) },
          ["a", { href, download: name }, name],
          ...(size !== null ? [" ", ["span", showSize(size)]] : []),
        ],
      },
    },
    commands: () => ({ setFile }),
    toolbar: [
      commandItem("file", "setFile", {
        isEnabled: (editor) => editor.can("setFile", { href: "/", name: "a" }),
        isActive: (editor) => !!selectedNode(editor.view.state, "file"),
        run: undefined,
        popup: fileDialog,
      }),
    ],
    plugins: () => [
      new Plugin({
        props: {
          handleDOMEvents: {
            // While editing, opening the file would leave the page.
            click(view, event) {
              if (view.editable && (event.target as Element).closest?.(".kolom-file a")) event.preventDefault();
              return false;
            },
          },
        },
      }),
    ],
  };
}
