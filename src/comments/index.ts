import type { Node } from "prosemirror-model";
import { Plugin, PluginKey, TextSelection } from "prosemirror-state";
import { Decoration, DecorationSet, type EditorView } from "prosemirror-view";
import type { Editor } from "../core/editor";
import type { Extension, ExtensionCommand } from "../core/extension";
import { allow } from "../core/safe";
import { el } from "../ui/dom";
import { icons } from "../ui/icons.generated";
import { openPopup } from "../ui/popup";

export interface CommentAuthor {
  id: string;
  name: string;
}
export interface CommentMessage {
  id: string;
  author: CommentAuthor;
  text: string;
  /** ISO 8601. */
  time: string;
}
/** One comment on a piece of text, with its replies. */
export interface CommentThread {
  id: string;
  isResolved: boolean;
  messages: CommentMessage[];
}
export interface CommentChange {
  type: "add" | "reply" | "resolve" | "reopen" | "delete";
  thread: CommentThread;
  /** The new message, for "add" and "reply". */
  message?: CommentMessage;
}
export interface CommentOptions {
  /** Who is writing. */
  user: CommentAuthor;
  /** The comments the app has stored for this document. */
  threads?: CommentThread[];
  /** Called with all comments, and with what has changed. Store them: the HTML only has their places. */
  onChange?(threads: CommentThread[], change: CommentChange): void;
  /** Who can delete a comment. Without it, only the person who started it. */
  canDelete?(thread: CommentThread): boolean;
}
export interface Comments extends Extension {
  readonly threads: readonly CommentThread[];
  /** Shows these comments, for example after someone else has replied. Does not call `onChange`. */
  setThreads(threads: CommentThread[]): void;
}

const longest = 5000;
const isId = (id: unknown): id is string => typeof id === "string" && /^[\w-]{1,64}$/.test(id);
const newId = () => [...crypto.getRandomValues(new Uint8Array(12))].map((byte) => byte.toString(16).padStart(2, "0")).join("");
const key = new PluginKey<{ colors: DecorationSet; active: string | null }>("kolom-comments");

const idsOf = (node: Node): string[] => node.marks.filter(({ type }) => type.name === "comment").map(({ attrs }) => attrs.id);

/** Where each comment is, in the order of the text. */
function placesOf(doc: Node): Map<string, { from: number; to: number }> {
  const places = new Map<string, { from: number; to: number }>();
  doc.descendants((node, pos) => {
    if (!node.isInline) return;
    for (const id of idsOf(node)) places.set(id, { from: places.get(id)?.from ?? pos, to: pos + node.nodeSize });
  });
  return places;
}

/**
 * Comments on the text. The app stores them, and the HTML only marks their places. Make one for each document, and
 * pass it in `extensions`.
 */
export function comments({ user, threads: given = [], onChange, canDelete = (thread) => thread.messages[0]?.author.id === user.id }: CommentOptions): Comments {
  let threads = [...given];
  const views = new Set<EditorView>();
  const refresh = () => {
    for (const view of views) view.dispatch(view.state.tr.setMeta(key, {}));
  };
  const find = (id: string) => threads.find((thread) => thread.id === id);
  const message = (text: string): CommentMessage => ({ id: newId(), author: { ...user }, text: text.trim().slice(0, longest), time: new Date().toISOString() });
  const update = (id: string, type: CommentChange["type"], change: Partial<CommentThread>, added?: CommentMessage) => {
    const old = find(id);
    if (!old) return;
    const thread = { ...old, ...change };
    threads = threads.map((t) => (t === old ? thread : t));
    refresh();
    onChange?.(threads, { type, thread, ...(added && { message: added }) });
  };

  const addComment: ExtensionCommand = (args) => (state, dispatch) => {
    const { selection, schema, tr } = state;
    const text = (args as { text?: unknown } | undefined)?.text;
    if (typeof text !== "string" || !text.trim()) return false;
    const type = schema.marks.comment;
    let applies = false;
    for (const { $from, $to } of selection.ranges)
      state.doc.nodesBetween($from.pos, $to.pos, (node, _pos, parent) => {
        if (node.isInline && parent?.type.allowsMarkType(type)) applies = true;
      });
    if (!applies) return false;
    if (!dispatch) return true;
    const first = message(text);
    const thread: CommentThread = { id: newId(), isResolved: false, messages: [first] };
    for (const { $from, $to } of selection.ranges) tr.addMark($from.pos, $to.pos, type.create({ id: thread.id }));
    threads = [...threads, thread];
    dispatch(tr);
    onChange?.(threads, { type: "add", thread, message: first });
    return true;
  };

  const deleteComment: ExtensionCommand = (id) => (state, dispatch) => {
    const thread = isId(id) ? find(id) : undefined;
    if (!thread || !canDelete(thread)) return false;
    if (!dispatch) return true;
    threads = threads.filter((t) => t !== thread);
    dispatch(state.tr.removeMark(0, state.doc.content.size, state.schema.marks.comment.create({ id })).setMeta(key, {}));
    onChange?.(threads, { type: "delete", thread });
    return true;
  };

  /** A field for a new comment or reply, with its button. */
  const composer = (label: (key: string) => string, action: string, send: (text: string) => void, autofocus = false) => {
    const input = el("textarea", { rows: "3", maxlength: String(longest), "aria-label": label(action), placeholder: label(action), ...(autofocus && { "data-autofocus": "" }) });
    const button = el("button", { class: "kolom-text-button kolom-primary" }, label("commentSend"));
    const submit = () => {
      if (input.value.trim()) send(input.value);
      else input.focus();
    };
    button.addEventListener("click", submit);
    input.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" || !(event.ctrlKey || event.metaKey) || event.isComposing) return;
      event.preventDefault();
      submit();
    });
    return [input, el("div", { class: "kolom-row" }, button)];
  };

  const messages = (thread: CommentThread) => thread.messages.map(({ author, text, time }) => {
    const date = new Date(time);
    return el("div", { class: "kolom-comment-message" },
      el("div", { class: "kolom-comment-about" }, el("strong", {}, String(author.name)), ` ${Number.isNaN(date.getTime()) ? "" : date.toLocaleString()}`),
      el("div", { class: "kolom-comment-text" }, String(text)));
  });

  /** One comment with its replies and buttons. Draws itself again after each change. */
  const card = (view: EditorView, id: string, label: (key: string) => string, close: () => void): HTMLElement => {
    const box = el("div", { class: "kolom-dialog kolom-comment-card" });
    const draw = () => {
      const thread = find(id);
      if (!thread) return close();
      const resolve = el("button", { class: "kolom-text-button" }, label(thread.isResolved ? "commentReopen" : "commentResolve"));
      resolve.addEventListener("click", () => {
        update(id, thread.isResolved ? "reopen" : "resolve", { isResolved: !thread.isResolved });
        close();
      });
      const actions = [resolve];
      if (view.editable && canDelete(thread)) {
        const remove = el("button", { class: "kolom-text-button" }, label("commentDelete"));
        remove.addEventListener("click", () => {
          close();
          deleteComment(id)(view.state, view.dispatch);
        });
        actions.push(remove);
      }
      box.replaceChildren(
        el("div", { class: "kolom-comment-list" }, ...messages(thread)),
        ...composer(label, "commentReply", (text) => {
          const added = message(text);
          update(id, "reply", { messages: [...thread.messages, added] }, added);
          draw();
        }),
        el("div", { class: "kolom-row" }, ...actions),
      );
    };
    draw();
    return box;
  };

  const select = (view: EditorView, id: string) => {
    const place = placesOf(view.state.doc).get(id);
    if (place) view.dispatch(view.state.tr.setSelection(TextSelection.near(view.state.doc.resolve(place.from), 1)).setMeta(key, { active: id }).scrollIntoView());
  };

  const panel = (editor: Editor, close: () => void): HTMLElement => {
    const { view } = editor;
    const label = (name: string) => editor.label(name);
    if (!view.state.selection.empty && editor.can("addComment", { text: "x" }))
      return el("div", { class: "kolom-dialog" }, ...composer(label, "commentNew", (text) => {
        close();
        editor.focus();
        editor.run("addComment", { text });
      }, true));
    const places = placesOf(view.state.doc);
    const order = (thread: CommentThread) => places.get(thread.id)?.from ?? Infinity;
    const sorted = [...threads].sort((a, b) => Number(a.isResolved) - Number(b.isResolved) || order(a) - order(b) || 0);
    if (!sorted.length) return el("div", { class: "kolom-dialog" }, label("commentNone"));
    const box = el("div", { class: "kolom-comment-list" }, ...sorted.map((thread) => {
      const place = places.get(thread.id);
      const quote = place ? view.state.doc.textBetween(place.from, place.to, " ").slice(0, 80) : label("commentLost");
      const first = thread.messages[0];
      const item = el("button", { class: "kolom-comment-item" },
        el("span", { class: "kolom-comment-quote" }, quote),
        el("span", {}, `${first?.author.name ?? ""}: ${String(first?.text ?? "").slice(0, 120)}`),
        ...(thread.isResolved ? [el("span", { class: "kolom-comment-about" }, label("commentResolved"))] : []));
      item.addEventListener("click", () => {
        select(view, thread.id);
        box.replaceWith(card(view, thread.id, label, close));
      });
      return item;
    }));
    return el("div", {}, box);
  };

  return {
    name: "comments",
    get threads() {
      return threads;
    },
    setThreads(next) {
      threads = [...next];
      refresh();
    },
    marks: {
      comment: {
        attrs: { id: { validate: allow(isId, "comment") } },
        inclusive: false,
        excludes: "",
        keep: true,
        parseDOM: [{ tag: "span.kolom-comment", getAttrs: (dom) => isId(dom.dataset.comment) && { id: dom.dataset.comment } }],
        toDOM: ({ attrs }) => ["span", { class: "kolom-comment", "data-comment": attrs.id }, 0],
      },
    },
    commands: () => ({ addComment, deleteComment }),
    toolbar: [{
      name: "comment",
      icon: icons.comment,
      after: "findReplace",
      inSelection: true,
      readOnly: true,
      popup: panel,
    }],
    plugins: ({ label }) => {
      const colorsFor = (doc: Node, active: string | null) => {
        const found: Decoration[] = [];
        doc.descendants((node, pos) => {
          if (!node.isInline) return;
          const open = idsOf(node).filter((id) => find(id)?.isResolved === false);
          if (open.length || (active && idsOf(node).includes(active)))
            found.push(Decoration.inline(pos, pos + node.nodeSize, { class: `kolom-comment-open${active && idsOf(node).includes(active) ? " kolom-comment-active" : ""}` }));
        });
        return DecorationSet.create(doc, found);
      };
      let closePopup: (() => void) | null = null;
      return [
        new Plugin({
          key,
          state: {
            init: (_config, { doc }) => ({ colors: colorsFor(doc, null), active: null as string | null }),
            apply(tr, value) {
              const meta = tr.getMeta(key) as { active?: string | null } | undefined;
              if (!meta && !tr.docChanged) return value;
              const active = meta?.active !== undefined ? meta.active : value.active;
              return { active, colors: colorsFor(tr.doc, active) };
            },
          },
          props: {
            decorations: (state) => key.getState(state)!.colors,
            handleClick(view, _pos, event) {
              // The innermost open comment.
              let element = (event.target as Element).closest<HTMLElement>("[data-comment]");
              while (element && find(element.dataset.comment!)?.isResolved !== false) element = element.parentElement?.closest<HTMLElement>("[data-comment]") ?? null;
              if (!element) return false;
              const id = element.dataset.comment!;
              closePopup?.();
              view.dispatch(view.state.tr.setMeta(key, { active: id }));
              // The text keeps the focus, so people can also just go on typing here.
              closePopup = openPopup({
                root: view.dom.closest<HTMLElement>(".kolom")!,
                anchor: view.dom.querySelector<HTMLElement>(`[data-comment="${id}"]`) ?? element,
                label: label("comment"),
                content: card(view, id, label, () => closePopup?.()),
                onClose: () => {
                  closePopup = null;
                  if (!view.isDestroyed) view.dispatch(view.state.tr.setMeta(key, { active: null }));
                },
              });
              return false;
            },
          },
          view(view) {
            views.add(view);
            return {
              update(_view, before) {
                if (!before.doc.eq(view.state.doc)) closePopup?.();
              },
              destroy() {
                views.delete(view);
                closePopup?.();
              },
            };
          },
        }),
      ];
    },
  };
}
