import { AllSelection, TextSelection } from "prosemirror-state";
import type { Editor } from "../core/editor";
import { Toolbar, type ToolbarItem } from "./toolbar";

export const defaultSelectionToolbar = "bold italic underline | link textColor highlight".split(" ");

const gap = 8;
const edge = 8;
/** How long a selection must stay the same, in ms. Phones and Shift with the arrows change it step by step. */
const settle = 150;

/** A small toolbar next to the selected text. Returns a function that removes it. */
export function selectionToolbar(editor: Editor, items: ToolbarItem[], names: string[]): () => void {
  const { root, view } = editor;
  let bar: Toolbar | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let mouseDown = false;
  /** The selection it was closed for with Escape. */
  let closedFor: unknown = null;

  const hide = () => {
    clearTimeout(timer);
    const old = bar;
    bar = null;
    old?.destroy();
    old?.dom.remove();
  };

  const isWanted = () => {
    const { selection, doc } = view.state;
    return (
      !editor.isReadOnly && !editor.isSourceOpen && !view.composing && !selection.empty &&
      (selection instanceof TextSelection || selection instanceof AllSelection) &&
      !closedFor && !!doc.textBetween(selection.from, selection.to).trim() &&
      (view.hasFocus() || !!bar?.isInUse)
    );
  };

  const place = () => {
    if (!bar) return;
    const { from, to } = view.state.selection;
    const [first, last] = [view.coordsAtPos(from, 1), view.coordsAtPos(to, -1)];
    const text = view.dom.getBoundingClientRect();
    const top = Math.max(text.top, 0);
    const bottom = Math.min(text.bottom, window.innerHeight);
    bar.dom.style.visibility = last.bottom < top || first.top > bottom ? "hidden" : "";

    const { width, height } = bar.dom.getBoundingClientRect();
    const above = first.top - gap - height;
    // Phones show their own menu above the text, and handles below it.
    const touch = window.matchMedia?.("(pointer: coarse)").matches;
    const below = last.bottom + (touch ? 28 : gap);
    const fitsBelow = below + height <= window.innerHeight - edge;
    // Not over the main toolbar, which ends where the text begins.
    const y = above >= Math.max(top, edge) && !(touch && fitsBelow) ? above : fitsBelow ? below : window.innerHeight - edge - height;
    const middle = first.top === last.top ? (first.left + last.right) / 2 : first.left + width / 2;
    bar.dom.style.top = `${y}px`;
    bar.dom.style.left = `${Math.max(edge, Math.min(middle - width / 2, window.innerWidth - width - edge))}px`;
  };

  const show = () => {
    // Without layout, as in tests with jsdom, there is no place to show it.
    if (mouseDown || !isWanted() || !Range.prototype.getClientRects) return;
    if (!bar) {
      bar = new Toolbar(editor, items, names, "kolom-selection-toolbar", editor.label("selectionToolbar"));
      if (!bar.canUse) return hide(); // for example in code
      bar.dom.setAttribute("popover", "manual"); // above everything, also in dialogs
      root.append(bar.dom);
      bar.dom.showPopover?.();
    }
    place();
  };

  let last = view.state.selection;
  const update = () => {
    const { selection } = view.state;
    if (!selection.eq(last)) closedFor = null;
    last = selection;
    if (!isWanted()) return hide();
    if (bar) return place();
    clearTimeout(timer);
    timer = setTimeout(show, settle);
  };

  const onPointer = (event: PointerEvent) => {
    if (event.pointerType !== "mouse") return;
    mouseDown = event.type === "pointerdown" && root.contains(event.target as Node) && !bar?.dom.contains(event.target as Node);
    if (mouseDown && view.dom.contains(event.target as Node)) hide();
    else update();
  };
  // In the capture phase, because in the text Escape also selects the block around the cursor.
  const onKey = (event: KeyboardEvent) => {
    if (event.key !== "Escape" || !bar || event.isComposing) return;
    event.preventDefault();
    event.stopPropagation(); // full screen and dialogs stay open
    const inBar = bar.dom.contains(document.activeElement);
    closedFor = view.state.selection;
    hide();
    if (inBar) editor.focus();
  };
  // After the focus has arrived where it goes.
  const onFocus = () => setTimeout(update);

  const stop = editor.onTransaction(update);
  document.addEventListener("pointerdown", onPointer, true);
  document.addEventListener("pointerup", onPointer, true);
  root.addEventListener("keydown", onKey, true);
  root.addEventListener("focusin", onFocus);
  root.addEventListener("focusout", onFocus);
  window.addEventListener("scroll", place, true);
  window.addEventListener("resize", place);
  return () => {
    hide();
    stop();
    document.removeEventListener("pointerdown", onPointer, true);
    document.removeEventListener("pointerup", onPointer, true);
    root.removeEventListener("keydown", onKey, true);
    root.removeEventListener("focusin", onFocus);
    root.removeEventListener("focusout", onFocus);
    window.removeEventListener("scroll", place, true);
    window.removeEventListener("resize", place);
  };
}
