import type { Node } from "prosemirror-model";
import { Plugin } from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";
import { blend, contrast, ensureContrast, parseColor, toCSS, type RGB } from "../core/color";

export interface Surroundings {
  background: RGB;
  text: RGB;
  link: RGB;
}

/** Colours for text that is hard to read on its highlight, its table cell or the theme. */
function findUnreadable(doc: Node, { background, text, link }: Surroundings): Decoration[] {
  const { textColor, highlight, link: linkMark } = doc.type.schema.marks;
  const over = (value: string | undefined, behind: RGB) => {
    const color = value ? parseColor(value) : null;
    return color ? blend(color, behind) : null;
  };
  const found: Decoration[] = [];
  const visit = (parent: Node, start: number, around: RGB) =>
    parent.forEach((node, offset) => {
      const pos = start + offset;
      if (!node.isText) return visit(node, pos + 1, over(node.attrs.background, around) ?? around);
      const behind = over(highlight.isInSet(node.marks)?.attrs.value, around) ?? around;
      const own = over(textColor.isInSet(node.marks)?.attrs.value, behind);
      // Plain text on the theme's own background is the theme's business.
      if (!own && behind === background) return;
      const color = own ?? (linkMark?.isInSet(node.marks) ? link : text);
      if (contrast(color, behind) >= 4.5) return;
      const style = `color: ${toCSS(ensureContrast(color, behind))}`;
      found.push(Decoration.inline(pos, pos + node.nodeSize, { style }));
    });
  visit(doc, 0, background);
  return found;
}

/**
 * Shows coloured text in a readable shade when the theme makes the saved colour hard to see.
 * These are decorations, so the saved HTML keeps the original colours. `get` returns null to show them as saved.
 */
export function readableColorsPlugin(get: () => Surroundings | null): Plugin {
  let last: { doc: Node; key: string; set: DecorationSet } | null = null;
  return new Plugin({
    props: {
      decorations({ doc }) {
        const surroundings = get();
        if (!surroundings) return DecorationSet.empty; // the app wants the colours as they are
        const key = Object.values(surroundings).map(toCSS).join();
        if (last?.doc !== doc || last.key !== key)
          last = { doc, key, set: DecorationSet.create(doc, findUnreadable(doc, surroundings)) };
        return last.set;
      },
    },
  });
}
