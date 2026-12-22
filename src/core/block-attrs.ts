import type { Attrs, Node } from "prosemirror-model";
import { allow, oneOf } from "./safe";

export const alignments = ["left", "center", "right", "justify"];
export const lineHeights = ["1", "1.15", "1.5", "2", "2.5"];
export const maxIndent = 8;
const indentStep = 24;

const pick = (allowed: string[], value: string | null) => (value && allowed.includes(value) ? value : null);

/** Settings shared by paragraphs and headings. */
export const blockAttrs = {
  attrs: {
    align: { default: null, validate: oneOf(alignments, "alignment") },
    lineHeight: { default: null, validate: oneOf(lineHeights, "line height") },
    indent: { default: 0, validate: allow((v) => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= maxIndent, "indent") },
    dir: { default: null, validate: oneOf(["ltr", "rtl"], "direction") },
  },

  parse(dom: HTMLElement): Attrs {
    const margin = /^(\d+(?:\.\d+)?)px$/.exec(dom.style.marginLeft)?.[1];
    return {
      align: pick(alignments, dom.style.textAlign || dom.getAttribute("align")),
      lineHeight: pick(lineHeights, dom.style.lineHeight),
      indent: margin ? Math.min(maxIndent, Math.round(Number(margin) / indentStep)) : 0,
      dir: pick(["ltr", "rtl"], dom.getAttribute("dir")?.toLowerCase() ?? null),
    };
  },

  /** HTML attributes for a node. Defaults are not written. */
  render({ attrs }: Node): Record<string, string> {
    // Checked again, so that nothing else can ever reach the style.
    const align = pick(alignments, attrs.align);
    const lineHeight = pick(lineHeights, attrs.lineHeight);
    const indent = Math.min(maxIndent, Math.max(0, Math.trunc(Number(attrs.indent)) || 0));
    const dir = pick(["ltr", "rtl"], attrs.dir);
    const styles = [
      align && `text-align: ${align}`,
      lineHeight && `line-height: ${lineHeight}`,
      indent && `margin-left: ${indent * indentStep}px`,
    ].filter(Boolean);
    return { ...(styles.length && { style: styles.join("; ") }), ...(dir && { dir }) };
  },

  /** The shared settings of a node, for carrying over to another block type. */
  keep: ({ attrs }: Node): Attrs =>
    Object.fromEntries(Object.keys(blockAttrs.attrs).filter((k) => k in attrs).map((k) => [k, attrs[k]])),
};
