import { el } from "./dom";

const gap = 4;
const edge = 8;

/**
 * Opens a popup next to `anchor`. It stays inside the editor root, so it keeps the theme and works in modal
 * dialogs, and uses the Popover API, so no card or z-index can hide it. Returns a function that closes it.
 */
export function openPopup(options: {
  root: HTMLElement;
  anchor: HTMLElement;
  content: HTMLElement;
  label: string;
  onClose?(): void;
}): () => void {
  const { root, anchor, content, label, onClose } = options;
  const before = document.activeElement as HTMLElement | null;
  // Safari does not focus a pressed button, but what is around it. Without a tabindex that could be outside the popup.
  const popup = el("div", { class: "kolom-popup", popover: "manual", role: "dialog", "aria-label": label, tabindex: "-1" }, content);
  root.append(popup);
  popup.showPopover?.();

  const place = () => {
    const target = anchor.getBoundingClientRect();
    popup.style.maxHeight = "";
    const { width, height } = popup.getBoundingClientRect();
    const below = window.innerHeight - target.bottom - gap - edge;
    const above = target.top - gap - edge;
    const up = height > below && above > below;
    const room = Math.max(up ? above : below, 0);
    // With little room on either side, cover the anchor rather than squeeze the popup.
    const squeezed = room < Math.min(height, 160);
    const shown = Math.min(height, squeezed ? window.innerHeight - 2 * edge : room);
    const top = squeezed ? window.innerHeight - edge - shown : up ? target.top - gap - shown : target.bottom + gap;
    popup.style.maxHeight = `${shown}px`;
    popup.style.top = `${Math.max(top, edge)}px`;
    popup.style.left = `${Math.max(edge, Math.min(target.left, window.innerWidth - width - edge))}px`;
  };

  let open = true;
  const close = () => {
    if (!open) return;
    open = false;
    window.removeEventListener("keydown", onKey, true);
    document.removeEventListener("pointerdown", onPointer, true);
    window.removeEventListener("scroll", onScroll, true);
    window.removeEventListener("resize", place);
    popup.removeEventListener("focusout", onFocusOut);
    sizes?.disconnect();
    popup.remove();
    onClose?.();
  };
  // On window and in the capture phase, so a dialog around the editor does not see this Escape.
  const onKey = (event: KeyboardEvent) => {
    // While an input method is composing, Escape cancels that word.
    if (event.key !== "Escape" || event.isComposing) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    close();
    before?.focus();
  };
  const inside = (target: EventTarget | null) => popup.contains(target as Node) || anchor.contains(target as Node);
  const onPointer = (event: PointerEvent) => {
    if (!inside(event.composedPath()[0])) close();
  };
  const onFocusOut = (event: FocusEvent) => {
    if (event.relatedTarget && !inside(event.relatedTarget)) close();
  };
  // A click between the controls would move the focus out, to the page, so that no key reaches the popup.
  const onMouseDown = (event: MouseEvent) => {
    const control = (event.target as Element).closest("button, input, select, textarea, label, a, [tabindex]");
    if (!control || control === popup) event.preventDefault();
  };
  const onScroll = (event: Event) => {
    if (!popup.contains(event.target as Node)) place();
  };
  window.addEventListener("keydown", onKey, true);
  document.addEventListener("pointerdown", onPointer, true);
  window.addEventListener("scroll", onScroll, true);
  window.addEventListener("resize", place);
  popup.addEventListener("focusout", onFocusOut);
  popup.addEventListener("mousedown", onMouseDown);
  // Some content changes while it is open, for example from a menu to a colour picker.
  const sizes = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(place);
  sizes?.observe(content);

  place();
  content.querySelector<HTMLElement>("[data-autofocus]")?.focus({ preventScroll: true });
  return close;
}
