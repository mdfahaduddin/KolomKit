import { closeHistory } from "prosemirror-history";
import type { Node } from "prosemirror-model";
import { NodeSelection, Selection } from "prosemirror-state";
import type { Editor } from "../core/editor";
import { moveNode } from "../extensions/move";
import { el } from "./dom";
import { icons } from "./icons.generated";
import { showShortcut } from "./toolbar";

interface Block {
  pos: number;
  node: Node;
  dom: HTMLElement;
}

/** How close to an edge dragging scrolls, and how far each time, in px. */
const edge = 36;
const step = 10;

/** The nearest box around the text that can scroll, or the page. */
function scroller(from: HTMLElement): Element {
  for (let at: HTMLElement | null = from; at; at = at.parentElement)
    if (at.scrollHeight > at.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(at).overflowY)) return at;
  return document.scrollingElement ?? document.documentElement;
}

/**
 * A handle beside the block under the mouse, or the one with the cursor on a touch screen, that moves the block.
 * It uses pointer events, because the browser's own dragging does not work by touch. Returns a function that removes it.
 */
export function dragHandle(editor: Editor): () => void {
  const { root, view } = editor;
  const text = view.dom;
  const label = editor.label("moveBlock");
  const handle = el("button", {
    class: "kolom-drag", tabindex: "-1", "aria-label": label, title: `${label} (${showShortcut("Alt-Shift-↑ ↓")})`,
  });
  handle.innerHTML = icons.moveBlock;
  handle.hidden = true;
  root.append(handle);

  let current: Block | null = null;
  let touch = false;
  let stopDrag: (() => void) | null = null;

  const blocks = (): Block[] => {
    const found: Block[] = [];
    view.state.doc.forEach((node, pos) => {
      const dom = view.nodeDOM(pos);
      if (dom instanceof HTMLElement) found.push({ pos, node, dom });
    });
    return found;
  };

  /** The block a child of the text shows. Null for what is not part of the document, such as a running upload. */
  const blockOf = (dom: HTMLElement): Block | null => {
    const $pos = view.state.doc.resolve(view.posAtDOM(dom, 0));
    const pos = $pos.depth ? $pos.before(1) : $pos.pos;
    const node = view.state.doc.nodeAt(pos);
    return node && view.nodeDOM(pos) === dom ? { pos, node, dom } : null;
  };

  const show = (block: Block | null) => {
    current = editor.isReadOnly || editor.isSourceOpen || view.state.doc.childCount < 2 ? null : block;
    if (!current) return void (handle.hidden = true);
    const [box, area, outer] = [current.dom, text, root].map((e) => e.getBoundingClientRect());
    const style = getComputedStyle(current.dom);
    const line = parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.2;
    // Next to the first line, or in the middle of something lower than a line.
    const middle = box.top + Math.min(line, box.height) / 2;
    handle.hidden = middle < area.top || middle > area.bottom;
    const rtl = getComputedStyle(text).direction === "rtl";
    handle.style.top = `${middle - outer.top - root.clientTop - handle.offsetHeight / 2}px`;
    handle.style.left = `${(rtl ? area.right - handle.offsetWidth : area.left) - outer.left - root.clientLeft}px`;
  };

  const childAt = (target: EventTarget | null, y: number): HTMLElement | null => {
    let at = target as HTMLElement | null;
    if (at === text) {
      // Beside a block or between two.
      const { left, width } = text.getBoundingClientRect();
      at = document.elementFromPoint?.(left + width / 2, y) as HTMLElement | null;
    }
    while (at && at.parentElement !== text) at = at.parentElement;
    return at;
  };

  const onMove = (event: PointerEvent) => {
    touch = event.pointerType !== "mouse";
    if (touch || stopDrag || event.buttons || !text.contains(event.target as HTMLElement)) return;
    const child = childAt(event.target, event.clientY);
    if (child && child !== current?.dom) show(blockOf(child));
  };
  const hide = () => {
    if (!stopDrag) show(null);
  };
  const onLeave = () => {
    if (!touch) hide();
  };
  const onDown = (event: PointerEvent) => void (touch = event.pointerType !== "mouse");

  /** After a change, the handle may stand next to something else. */
  const update = () => {
    if (stopDrag) return;
    if (!touch || !view.hasFocus()) return hide();
    const { $from } = view.state.selection;
    const pos = $from.depth ? $from.before(1) : $from.pos;
    const [node, dom] = [view.state.doc.nodeAt(pos), view.nodeDOM(pos)];
    show(node && dom instanceof HTMLElement ? { pos, node, dom } : null);
  };

  const startDrag = (event: PointerEvent) => {
    if (!current || event.button !== 0) return;
    const dragged = current;
    const { doc } = view.state;
    const all = blocks();
    const box = scroller(text);
    const line = el("div", { class: "kolom-drop-line" });
    // Over the block, because the text itself belongs to ProseMirror.
    const shade = el("div", { class: "kolom-dragged" });
    let y = event.clientY;
    let moved = false;
    let target: number | null = null;
    let frame = 0;

    const aim = () => {
      const after = all.findIndex(({ dom }) => {
        const { top, height } = dom.getBoundingClientRect();
        return y < top + height / 2;
      });
      const next = after < 0 ? null : all[after];
      const last = all[all.length - 1];
      const before = after < 0 ? last : all[after - 1];
      target = next ? next.pos : last.pos + last.node.nodeSize;
      const [area, outer] = [text, root].map((e) => e.getBoundingClientRect());
      const below = next?.dom.getBoundingClientRect().top;
      const above = before?.dom.getBoundingClientRect().bottom;
      const at = below === undefined ? above! + 2 : above === undefined ? below - 2 : (above + below) / 2;
      const own = dragged.dom.getBoundingClientRect();
      const from = Math.max(own.top, area.top);
      shade.style.top = `${from - outer.top - root.clientTop}px`;
      shade.style.height = `${Math.max(0, Math.min(own.bottom, area.bottom) - from)}px`;
      line.style.top = `${Math.max(area.top, Math.min(at, area.bottom)) - outer.top - root.clientTop - 1}px`;
    };
    const scroll = () => {
      const rect = box === document.scrollingElement ? { top: 0, bottom: window.innerHeight } : box.getBoundingClientRect();
      const by = y < rect.top + edge ? -step : y > rect.bottom - edge ? step : 0;
      if (moved && by) {
        box.scrollTop += by;
        aim();
      }
      frame = requestAnimationFrame(scroll);
    };
    const onDrag = (move: PointerEvent) => {
      if (!moved && Math.abs(move.clientY - event.clientY) < 4) return;
      y = move.clientY;
      if (!moved) {
        moved = true;
        root.append(shade, line);
      }
      aim();
    };
    const end = () => {
      stopDrag = null;
      cancelAnimationFrame(frame);
      line.remove();
      shade.remove();
      handle.removeEventListener("pointermove", onDrag);
      handle.removeEventListener("pointerup", drop);
      handle.removeEventListener("pointercancel", end);
      window.removeEventListener("keydown", onKey, true);
      update();
    };
    const drop = () => {
      end();
      // The app may have put in other content meanwhile.
      if (view.state.doc !== doc || editor.isReadOnly || editor.isSourceOpen) return;
      const { pos, node } = dragged;
      const { tr } = view.state;
      if (!moved) view.dispatch(tr.setSelection(NodeSelection.isSelectable(node) ? NodeSelection.create(doc, pos) : Selection.near(doc.resolve(pos))));
      else if (target !== null && (target < pos || target > pos + node.nodeSize)) view.dispatch(closeHistory(moveNode(tr, pos, node, target))); // an undo step of its own
      editor.focus();
    };
    const onKey = (key: KeyboardEvent) => {
      if (key.key !== "Escape") return;
      key.preventDefault();
      key.stopImmediatePropagation();
      end();
    };
    stopDrag = end;
    handle.setPointerCapture(event.pointerId);
    handle.addEventListener("pointermove", onDrag);
    handle.addEventListener("pointerup", drop);
    handle.addEventListener("pointercancel", end);
    window.addEventListener("keydown", onKey, true);
    frame = requestAnimationFrame(scroll);
  };

  const stop = editor.onTransaction(update);
  root.addEventListener("pointermove", onMove);
  root.addEventListener("pointerdown", onDown, true);
  root.addEventListener("pointerleave", onLeave);
  text.addEventListener("scroll", hide);
  handle.addEventListener("pointerdown", startDrag);
  handle.addEventListener("mousedown", (event) => event.preventDefault()); // keeps the focus in the text
  return () => {
    stopDrag?.();
    stop();
    root.removeEventListener("pointermove", onMove);
    root.removeEventListener("pointerdown", onDown, true);
    root.removeEventListener("pointerleave", onLeave);
    text.removeEventListener("scroll", hide);
    handle.remove();
  };
}
