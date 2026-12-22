import type { Extension } from "../core/extension";

export interface MentionItem {
  id: string;
  label: string;
}

/** A name has no line breaks. They would change with every save. */
export const oneLine = (text: string) => text.replace(/\s+/g, " ").trim();

/** A mention of a person or thing, saved as `<span class="kolom-mention" data-mention="id">@label</span>`. */
export function mention(): Extension {
  return {
    name: "mention",
    nodes: {
      mention: {
        group: "inline",
        inline: true,
        atom: true,
        selectable: true,
        attrs: { id: { validate: "string" }, label: { validate: "string" } },
        parseDOM: [
          {
            tag: "span[data-mention]",
            getAttrs: (dom: HTMLElement) => ({
              id: dom.getAttribute("data-mention") ?? "",
              label: oneLine(dom.textContent ?? "").replace(/^@/, ""),
            }),
          },
        ],
        toDOM: (node) => ["span", { class: "kolom-mention", "data-mention": node.attrs.id }, `@${node.attrs.label}`],
        leafText: (node) => `@${node.attrs.label}`,
      },
    },
  };
}
