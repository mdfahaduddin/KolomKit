import type { Node } from "prosemirror-model";
import { Plugin } from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";
import { blend, contrast, ensureContrast, parseColor, toCSS, type RGB } from "../core/color";

export interface Surroundings {
  background: RGB;
  text: RGB;
  link: RGB;
  /** Also adjusts colours someone chose. Otherwise those show exactly as chosen. */
  chosen: boolean;
}

/** Colours for text that is hard to read on its highlight, its table cell or the theme. */
function findUnreadable(doc: Node, { background, text, link, chosen }: Surroundings): Decoration[] {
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
      if (own && !chosen) return;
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
 * These are decorations, so the saved HTML keeps the original colours.
 */
export function readableColorsPlugin(get: () => Surroundings): Plugin {
  let last: { doc: Node; key: string; set: DecorationSet } | null = null;
  return new Plugin({
    props: {
      decorations({ doc }) {
        const surroundings = get();
        const { chosen, ...colors } = surroundings;
        const key = Object.values(colors).map(toCSS).join() + chosen;
        if (last?.doc !== doc || last.key !== key)
          last = { doc, key, set: DecorationSet.create(doc, findUnreadable(doc, surroundings)) };
        return last.set;
      },
    },
  });
}
