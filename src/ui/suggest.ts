import { Plugin, PluginKey } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { el } from "./dom";

export interface SuggestItem {
  /** Tells apart items with the same label. */
  id?: string;
  label: string;
  /** SVG markup. */
  icon?: string;
}

export interface SuggestOptions<T extends SuggestItem> {
  /** The character that opens the list, such as "/" or "@". It must start a word. */
  char: string;
  /** The list's accessible name. */
  label: string;
  /** Shown when nothing matches. */
  empty: string;
  root(): HTMLElement;
  items(query: string): T[] | Promise<T[]>;
  /** Replaces the text from the character to the cursor with the item. */
  pick(view: EditorView, item: T, from: number, to: number): void;
}

let count = 0;

/** A list under the cursor that suggests things for what is typed after `char`. */
export function suggestPlugin<T extends SuggestItem>(options: SuggestOptions<T>): Plugin {
  const escaped = options.char.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
  const trigger = new RegExp(`(?:^|\\s)${escaped}([^\\s${escaped}]{0,40})$`);
  const id = `kolom-suggest-${++count}`;
  let open: { from: number; query: string; items: T[]; index: number } | null = null;
  let dismissed: number | null = null;
  let request = 0;
  /** The item chosen with the arrow keys while the answer to the last request was on its way. */
  let chosen: T | null = null;
  let list: HTMLElement | null = null;
  let editorView: EditorView;

  const close = () => {
    request++; // an answer still on its way must not open the list again
    open = null;
    list?.remove();
    list = null;
    editorView?.dom.removeAttribute("aria-activedescendant");
  };

  const choose = (item: T) => {
    if (!open) return;
    // Up to the cursor: more may have been typed since these items were asked for.
    const { from } = open;
    const to = editorView.state.selection.from;
    close();
    options.pick(editorView, item, from, to);
  };

  const render = () => {
    if (!open) return close();
    if (!list) {
      list = el("div", { class: "kolom-popup kolom-suggest", popover: "manual", role: "listbox", id, "aria-label": options.label });
      options.root().append(list);
      list.showPopover?.();
      // Clicks must not take the focus from the text.
      list.addEventListener("mousedown", (event) => event.preventDefault());
    }
    const { items, index } = open;
    list.replaceChildren(
      ...(items.length
        ? items.map((item, i) => {
            const option = el("div", { class: "kolom-option", role: "option", id: `${id}-${i}`, "aria-selected": String(i === index) });
            if (item.icon) option.insertAdjacentHTML("beforeend", item.icon);
            option.append(item.label);
            option.addEventListener("click", () => choose(item));
            return option;
          })
        : [el("div", { class: "kolom-suggest-empty" }, options.empty)]),
    );
    if (items.length) {
      editorView.dom.setAttribute("aria-activedescendant", `${id}-${index}`);
      list.children[index]?.scrollIntoView?.({ block: "nearest" });
    } else editorView.dom.removeAttribute("aria-activedescendant");
    const at = editorView.coordsAtPos(open.from);
    const { width, height } = list.getBoundingClientRect();
    const below = at.bottom + 4 + height <= window.innerHeight - 8;
    list.style.top = `${Math.max(8, below ? at.bottom + 4 : at.top - 4 - height)}px`;
    list.style.left = `${Math.max(8, Math.min(at.left, window.innerWidth - width - 8))}px`;
  };

  const update = (view: EditorView) => {
    const { selection } = view.state;
    const { $from } = selection;
    const match =
      selection.empty && view.editable && !$from.parent.type.spec.code && view.hasFocus()
        ? trigger.exec($from.parent.textBetween(0, $from.parentOffset, undefined, "\ufffc"))
        : null;
    if (!match) {
      dismissed = null;
      return close();
    }
    const query = match[1];
    const from = $from.pos - query.length - options.char.length;
    if (dismissed === from) return;
    if (open && open.from === from && open.query === query) return;
    const asked = ++request;
    chosen = null;
    const show = (items: T[]) => {
      if (asked !== request) return;
      const kept = open?.from === from ? chosen : null;
      const index = kept ? items.findIndex((item) => item.id === kept.id && item.label === kept.label) : 0;
      open = { from, query, items, index: Math.max(0, index) };
      render();
    };
    const items = options.items(query);
    if (items instanceof Promise) items.then(show, () => show([]));
    else show(items);
  };

  return new Plugin({
    key: new PluginKey(id),
    view(view) {
      editorView = view;
      const onBlur = () => setTimeout(() => !view.isDestroyed && !view.hasFocus() && close());
      view.dom.addEventListener("blur", onBlur);
      return {
        update: (view) => update(view),
        destroy() {
          view.dom.removeEventListener("blur", onBlur);
          close();
        },
      };
    },
    props: {
      handleKeyDown(view, event) {
        if (!open || event.isComposing) return false;
        const { items } = open;
        if (event.key === "Escape") {
          dismissed = open.from;
          close();
          return true;
        }
        if (!items.length) return false;
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
          const step = event.key === "ArrowDown" ? 1 : -1;
          open.index = (open.index + step + items.length) % items.length;
          chosen = items[open.index];
          render();
          return true;
        }
        if (event.key === "Enter" || event.key === "Tab") {
          choose(items[open.index]);
          return true;
        }
        return false;
      },
    },
  });
}
