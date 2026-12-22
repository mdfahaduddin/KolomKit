import type { Node } from "prosemirror-model";
import { Plugin } from "prosemirror-state";

export interface TextStats {
  words: number;
  /** Characters as people see them, so "কি" or "👍🏽" count once. */
  characters: number;
}

// Older browsers without Intl.Segmenter count code points and spaces instead.
const segmenter = (granularity: "grapheme" | "word") =>
  typeof Intl !== "undefined" && "Segmenter" in Intl ? new Intl.Segmenter(undefined, { granularity }) : null;
const graphemes = segmenter("grapheme");
const words = segmenter("word");

const countCharacters = (text: string) => {
  if (!graphemes) return [...text].length;
  let count = 0;
  for (const _ of graphemes.segment(text)) count++;
  return count;
};

const counted = new WeakMap<Node, TextStats>();

export function countText(doc: Node): TextStats {
  const known = counted.get(doc); // moving the cursor does not change the document
  if (known) return known;
  const characters = countCharacters(doc.textBetween(0, doc.content.size, ""));
  const text = doc.textBetween(0, doc.content.size, " ", " ");
  let count = 0;
  if (words) for (const segment of words.segment(text)) count += segment.isWordLike ? 1 : 0;
  else count = text.split(/\s+/).filter(Boolean).length;
  const stats = { words: count, characters };
  counted.set(doc, stats);
  return stats;
}

/** Set on a transaction that brings content back from the source view, so that nobody loses their work. */
export const anyLength = "kolom-any-length";

/** Stops changes that would make the text longer than `max` characters. Content loaded with `setHTML` is kept. */
export function maxLengthPlugin(max: number): Plugin {
  return new Plugin({
    filterTransaction(tr, state) {
      if (!tr.docChanged || tr.getMeta(anyLength)) return true;
      const after = countText(tr.doc).characters;
      return after <= max || after <= countText(state.doc).characters;
    },
  });
}
