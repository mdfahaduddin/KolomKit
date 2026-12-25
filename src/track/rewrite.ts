import { Fragment, Slice, type Mark, type Node, type Schema } from "prosemirror-model";
import { Selection, TextSelection, type EditorState, type Transaction } from "prosemirror-state";
import { Mapping, ReplaceStep, type StepMap } from "prosemirror-transform";

export const now = () => `${new Date().toISOString().slice(0, 16)}Z`;

const typesOf = ({ marks }: Schema) => ({ insertion: marks.insertion, deletion: marks.deletion });

/** Whether there is text, or something in a line of text, in this content. */
function hasInline(content: Fragment): boolean {
  let found = false;
  content.descendants((node) => {
    if (node.isInline) found = true;
    return !found;
  });
  return found;
}

/** The text, and for each character whether it is marked as new or deleted. Equal for changes that only look different. */
function trackedText(content: Fragment): string {
  let marks = "";
  content.descendants((node) => {
    if (node.isInline) marks += String(node.marks.filter(({ type }) => type.name === "insertion" || type.name === "deletion").length).repeat(node.nodeSize);
  });
  return `${content.textBetween(0, content.size, "\n", "\ufffc")}\n${marks}`;
}

/** The mark for new changes. Next to an own change it is the same one, so that a sentence is one change. */
function markFor(doc: Node, from: number, to: number, type: "insertion" | "deletion", author: string): Mark {
  const near = [doc.resolve(from).nodeBefore, doc.resolve(to).nodeAfter].flatMap((node) => node?.marks ?? [])
    .find((mark) => mark.type.name === type && mark.attrs.author === author);
  return near ?? doc.type.schema.marks[type].create({ author, time: now() });
}

/** Marks text as deleted. What the same person added is really deleted, and so is code, which cannot be marked. */
function markDeleted(tr: Transaction, from: number, to: number, author: string): void {
  const { insertion, deletion } = typesOf(tr.doc.type.schema);
  const mark = markFor(tr.doc, from, to, "deletion", author);
  const own: [number, number][] = [];
  const others: [number, number][] = [];
  tr.doc.nodesBetween(from, to, (node, pos, parent) => {
    if (!node.isInline) return;
    const range: [number, number] = [Math.max(from, pos), Math.min(to, pos + node.nodeSize)];
    if (!parent!.type.allowsMarkType(deletion) || node.marks.some(({ type, attrs }) => type === insertion && attrs.author === author)) own.push(range);
    else if (!deletion.isInSet(node.marks)) others.push(range);
    return false;
  });
  for (const [start, end] of others) tr.addMark(start, end, mark);
  for (const [start, end] of own.reverse()) tr.delete(start, end);
}

function markInserted(tr: Transaction, from: number, to: number, author: string): void {
  if (from >= to) return;
  const { deletion } = typesOf(tr.doc.type.schema);
  const mark = markFor(tr.doc, from, to, "insertion", author);
  tr.removeMark(from, to, deletion).addMark(from, to, mark);
}

/** Copies what else a transaction says, but not what an undo of a typing rule would need: its steps are gone. */
function copyRest(from: Transaction, to: Transaction): void {
  for (const [name, value] of Object.entries((from as unknown as { meta: Record<string, unknown> }).meta))
    if (!(value && typeof value === "object" && "transform" in value)) to.setMeta(name, value);
  if (from.storedMarksSet) to.setStoredMarks(from.storedMarks);
  if (from.scrolledIntoView) to.scrollIntoView();
}

/**
 * The same change, but with deleted text kept and marked, and new text marked. Changes of formatting, and of blocks
 * without text, happen as they are.
 */
export function rewrite(tr: Transaction, state: EditorState, author: string): Transaction {
  if (!tr.steps.some((step) => step instanceof ReplaceStep)) return tr;
  const next = state.tr;
  /** From the document after the original steps so far to the one in `next`. */
  let maps: StepMap[] = [];
  let mirrors: number[] = [];

  tr.steps.forEach((step, i) => {
    const doc = tr.docs[i];
    const mapping = new Mapping(maps, mirrors);
    const first = next.steps.length;
    let twin = -1; // the new step that adds what the original one added
    const asIs = () => {
      const mapped = step.map(mapping);
      if (mapped && !next.maybeStep(mapped).failed) twin = next.steps.length - 1;
    };

    if (!(step instanceof ReplaceStep)) asIs();
    else {
      const { from, to, slice } = step;
      const removed = doc.slice(from, to);
      const hasRemoved = hasInline(removed.content);
      const hasAdded = hasInline(slice.content);
      if (!hasRemoved && !hasAdded) asIs();
      else if (hasRemoved && hasAdded && trackedText(removed.content) === trackedText(slice.content)) asIs(); // only looks different
      else if (!hasRemoved) {
        asIs();
        if (twin >= 0) {
          const step = next.steps[twin];
          step.getMap().forEach((_from, _to, start, end) => markInserted(next, start, end, author));
        }
      } else {
        const start = mapping.map(from, 1);
        const end = Math.max(start, mapping.map(to, -1));
        markDeleted(next, start, end, author);
        if (hasAdded) {
          const at = next.mapping.slice(first).map(end, 1);
          const before = next.steps.length;
          next.replace(at, at, slice);
          if (next.steps.length > before) {
            twin = before;
            next.steps[before].getMap().forEach((_from, _to, start, end) => markInserted(next, start, end, author));
          }
        }
      }
    }

    const added = next.steps.slice(first).map((s) => s.getMap());
    mirrors = mirrors.map((index) => index + 1);
    if (twin >= 0) mirrors.push(0, 1 + maps.length + (twin - first));
    maps = [step.getMap().invert(), ...maps, ...added];
  });

  const mapping = new Mapping(maps, mirrors);
  const [only] = tr.steps;
  const { selection } = tr;
  const place = (pos: number) => Math.min(Math.max(mapping.map(pos, -1), 0), next.doc.content.size);
  if (selection instanceof TextSelection) {
    // The Delete key goes forward over the text, which is still there.
    const isForward = tr.steps.length === 1 && only instanceof ReplaceStep && !only.slice.size && state.selection.empty && only.from === state.selection.head;
    const head = isForward ? next.mapping.map(only.to, 1) : place(selection.head);
    const anchor = selection.empty ? head : place(selection.anchor);
    next.setSelection(TextSelection.between(next.doc.resolve(anchor), next.doc.resolve(head)));
  } else next.setSelection(Selection.near(next.doc.resolve(place(selection.from))));
  copyRest(tr, next);
  return next;
}

/** Whether a line can end between these two characters, and not inside a letter such as "কি" or "ক্ষ". */
const canSplit = (before: string, after: string) => !/^[\p{M}\u200c\u200d]/u.test(after) && !/[\u09cd\u094d\u200d\ud800-\udbff]$/.test(before);

/**
 * Marks what an input method has changed since `before`, once it is done. Changing the text while it is composing
 * would break the word. Null if there is nothing to mark.
 */
export function markComposed(before: Node, state: EditorState, author: string): Transaction | null {
  const { doc, tr } = state;
  if (state.selection.$from.parent.type.spec.code) return null; // code cannot be marked
  let start = before.content.findDiffStart(doc.content);
  if (start === null) return null;
  let { a: endBefore, b: endAfter } = before.content.findDiffEnd(doc.content)!;
  const overlap = start - Math.min(endBefore, endAfter);
  if (overlap > 0) (endBefore += overlap), (endAfter += overlap);
  const $start = doc.resolve(start);
  const $old = before.resolve(start);
  const isOneLine = $start.parent.isTextblock && $start.sameParent(doc.resolve(endAfter)) && $old.sameParent(before.resolve(endBefore));
  if (!isOneLine) {
    markInserted(tr, start, endAfter, author);
    return tr.docChanged ? tr : null;
  }
  const char = (node: Node, pos: number) => (pos < 0 || pos > node.content.size ? "" : node.textBetween(Math.max(0, pos), Math.min(pos + 1, node.content.size), "", "\ufffc"));
  while (start > $start.start() && !(canSplit(char(doc, start - 1), char(doc, start)) && canSplit(char(before, start - 1), char(before, start)))) start--;
  while (endAfter < $start.end() && !(canSplit(char(doc, endAfter - 1), char(doc, endAfter)) && canSplit(char(before, endBefore - 1), char(before, endBefore)))) endAfter++, endBefore++;

  const { insertion, deletion } = typesOf(state.schema);
  const kept: Node[] = [];
  const mark = markFor(doc, start, endAfter, "deletion", author);
  before.slice(start, endBefore).content.forEach((node) => {
    if (node.marks.some(({ type, attrs }) => type === insertion && attrs.author === author)) return;
    kept.push(deletion.isInSet(node.marks) ? node : node.mark(mark.addToSet(node.marks)));
  });
  const { head } = state.selection;
  const removed = Fragment.from(kept);
  if (removed.size) tr.replace(start, start, new Slice(removed, 0, 0));
  markInserted(tr, start + removed.size, endAfter + removed.size, author);
  if (!tr.docChanged) return null;
  if (state.selection.empty) tr.setSelection(TextSelection.create(tr.doc, tr.mapping.map(head, endAfter > start ? 1 : -1)));
  return tr;
}
