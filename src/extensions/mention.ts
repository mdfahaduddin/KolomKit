import type { Extension } from "../core/extension";

export interface MentionItem {
  id: string;
  label: string;
}

/** A mention of a person or thing, saved as `<span class="kf-mention" data-mention="id">@label</span>`. */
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
              label: (dom.textContent ?? "").replace(/^@/, ""),
            }),
          },
        ],
        toDOM: (node) => ["span", { class: "kf-mention", "data-mention": node.attrs.id }, `@${node.attrs.label}`],
        leafText: (node) => `@${node.attrs.label}`,
      },
    },
  };
}
