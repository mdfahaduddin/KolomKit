import type { Node } from "prosemirror-model";
import { Plugin, PluginKey, TextSelection, type Command, type EditorState, type Transaction } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import type { Editor } from "../core/editor";
import type { Extension } from "../core/extension";
import { inertDocument } from "../core/inert";
import { allow } from "../core/safe";
import { anyLength } from "../core/stats";
import { el } from "../ui/dom";
import { icons } from "../ui/icons.generated";
import { markComposed, rewrite } from "./rewrite";

export interface TrackChangesOptions {
  /** The name shown with each change. */
  author: string;
  /** Whether changes are tracked from the start. True by default. */
  isOn?: boolean;
}

interface Change {
  from: number;
  to: number;
  kind: "insertion" | "deletion";
  author: string;
  time: string;
}

const key = new PluginKey<boolean>("kolom-track");
const untracked = "kolom-untracked";
const cleanAuthor = (name: unknown) => String(name ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 100);
const cleanTime = (time: unknown) => (typeof time === "string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?Z$/.test(time) ? time : "");

/** The changes in the order of the text. Text next to each other by the same person is one change. */
function changesIn(doc: Node): Change[] {
  const changes: Change[] = [];
  doc.descendants((node, pos) => {
    if (!node.isInline) return;
    for (const { type, attrs } of node.marks) {
      if (type.name !== "insertion" && type.name !== "deletion") continue;
      const last = changes.filter((change) => change.kind === type.name).at(-1);
      if (last?.to === pos && last.author === attrs.author) last.to = pos + node.nodeSize;
      else changes.push({ from: pos, to: pos + node.nodeSize, kind: type.name, author: attrs.author, time: attrs.time });
    }
  });
  return changes;
}

const changesAt = ({ doc, selection: { from, to } }: Pick<EditorState, "doc" | "selection">) =>
  changesIn(doc).filter((change) => change.from <= to && change.to >= from);

/** Accepts or rejects changes. */
function settle(tr: Transaction, changes: Change[], isAccepted: boolean): Transaction {
  for (const { from, to, kind } of changes) {
    const [start, end] = [tr.mapping.map(from, 1), tr.mapping.map(to, -1)];
    if (start >= end) continue; // went with another change
    if ((kind === "insertion") === isAccepted) tr.removeMark(start, end, tr.doc.type.schema.marks[kind]);
    else tr.deleteRange(start, end); // with its paragraph, if that has nothing else
  }
  return tr.setMeta(untracked, true);
}

const settleCommand = (pick: (state: EditorState) => Change[], isAccepted: boolean) => (): Command => (state, dispatch) => {
  const changes = pick(state);
  if (!changes.length) return false;
  dispatch?.(settle(state.tr, changes, isAccepted).scrollIntoView());
  return true;
};

const go = (step: 1 | -1) => (): Command => (state, dispatch) => {
  const changes = changesIn(state.doc);
  if (!changes.length) return false;
  const { from, to } = state.selection;
  const next = step > 0
    ? (changes.find((change) => change.from >= to && !(change.from === from && change.to === to)) ?? changes[0])
    : (changes.filter((change) => change.to <= from).at(-1) ?? changes[changes.length - 1]);
  dispatch?.(state.tr.setSelection(TextSelection.create(state.doc, next.from, next.to)).scrollIntoView());
  return true;
};

function reviewPanel(editor: Editor): HTMLElement {
  const about = el("div", { role: "status" });
  const button = (name: string, command: string, primary = "") => {
    const made = el("button", { class: `kolom-text-button${primary}` }, editor.label(name));
    made.addEventListener("click", () => editor.run(command));
    return { made, command };
  };
  const arrow = (name: "previousChange" | "nextChange", icon: string) => {
    const made = el("button", { class: "kolom-button", "aria-label": editor.label(name), title: editor.label(name) });
    made.innerHTML = icon;
    made.addEventListener("click", () => editor.run(name));
    return { made, command: name as string };
  };
  const buttons = [
    arrow("previousChange", icons.findPrevious), arrow("nextChange", icons.findNext),
    button("acceptChange", "acceptChange"), button("rejectChange", "rejectChange"),
    button("acceptAllChanges", "acceptAllChanges"), button("rejectAllChanges", "rejectAllChanges"),
  ];
  const show = () => {
    const { state } = editor.view;
    const all = changesIn(state.doc);
    const [current] = changesAt(state);
    const time = current?.time ? new Date(current.time).toLocaleString() : "";
    about.textContent = !all.length ? editor.label("changesNone")
      : current ? `${editor.label(current.kind)}: ${[current.author, time].filter(Boolean).join(", ")}` : editor.label("changesCount").replace("{total}", String(all.length));
    for (const { made, command } of buttons) made.disabled = !editor.can(command);
  };
  const [previous, next, ...rest] = buttons.map(({ made }) => made);
  const panel = el("div", { class: "kolom-dialog" },
    el("div", { class: "kolom-find" }, about, previous, next), el("div", { class: "kolom-row" }, rest[0], rest[1]), el("div", { class: "kolom-row" }, rest[2], rest[3]));
  const stop = editor.onTransaction(show);
  new MutationObserver((_, observer) => {
    if (panel.isConnected) return;
    observer.disconnect();
    stop();
  }).observe(editor.root, { childList: true });
  show();
  return panel;
}

/** Marks what people add and delete, so that someone can accept or reject it. Pass it in `extensions`. */
export function trackChanges({ author: given, isOn = true }: TrackChangesOptions): Extension {
  const author = cleanAuthor(given);
  const attrs = {
    author: { default: "", validate: allow((v) => typeof v === "string" && cleanAuthor(v) === v, "author") },
    time: { default: "", validate: allow((v) => v === "" || (!!v && cleanTime(v) === v), "time") },
  };
  const mark = (tag: "ins" | "del") => ({
    attrs,
    inclusive: false,
    keep: true,
    parseDOM: [{
      tag: `${tag}.kolom-${tag}`,
      priority: 60, // before struck text, which is <del> in other editors
      getAttrs: (dom: HTMLElement) => ({ author: cleanAuthor(dom.dataset.author), time: cleanTime(dom.dataset.time) }),
    }],
    toDOM: ({ attrs: { author, time } }: { attrs: Record<string, string> }) =>
      [tag, { class: `kolom-${tag}`, ...(author && { "data-author": author }), ...(time && { "data-time": time }) }, 0] as const,
  });

  /** What an input method started from, for each editor where one is at work. */
  const composing = new WeakMap<EditorView, { before: Node; last: Transaction; timer?: ReturnType<typeof setTimeout> }>();
  const finish = (view: EditorView) => {
    const work = composing.get(view);
    if (!work || view.isDestroyed || view.composing) return;
    composing.delete(view);
    const tr = markComposed(work.before, view.state, author);
    // One undo step with what was typed.
    if (tr) view.dispatch(tr.setMeta(untracked, true).setMeta("appendedTransaction", work.last));
  };

  return {
    name: "trackChanges",
    marks: { insertion: mark("ins"), deletion: mark("del") },
    commands: () => ({
      toggleTrackChanges: () => (state, dispatch) => {
        dispatch?.(state.tr.setMeta(key, !key.getState(state)));
        return true;
      },
      acceptChange: settleCommand(changesAt, true),
      rejectChange: settleCommand(changesAt, false),
      acceptAllChanges: settleCommand(({ doc }) => changesIn(doc), true),
      rejectAllChanges: settleCommand(({ doc }) => changesIn(doc), false),
      nextChange: go(1),
      previousChange: go(-1),
    }),
    toolbar: [
      {
        name: "trackChanges", icon: icons.trackChanges, after: "findReplace",
        isActive: (editor) => !!key.getState(editor.view.state),
        run: (editor) => void editor.run("toggleTrackChanges"),
      },
      { name: "reviewChanges", icon: icons.reviewChanges, after: "trackChanges", popup: reviewPanel },
    ],
    rewrite(tr, view) {
      const { state } = view;
      if (!tr.docChanged || !key.getState(state) || tr.getMeta(untracked) || tr.getMeta(anyLength) || tr.getMeta("history$")) return tr;
      const work = composing.get(view);
      if (view.composing || work) {
        if (work) work.last = tr;
        else composing.set(view, { before: state.doc, last: tr });
        return tr;
      }
      return rewrite(tr, state, author);
    },
    plugins: ({ isDisabled }) => [
      new Plugin<boolean>({
        key,
        state: { init: () => isOn && !isDisabled("trackChanges"), apply: (tr, value) => (tr.getMeta(key) as boolean | undefined) ?? value },
        props: {
          handleDOMEvents: {
            compositionend(view) {
              const work = composing.get(view);
              // ProseMirror reads the last of it a moment later.
              setTimeout(() => finish(view), 80);
              clearTimeout(work?.timer);
              return false;
            },
          },
        },
      }),
    ],
  };
}

/** Saved HTML with all changes accepted or rejected, for example to publish it. */
export function settleChanges(html: string, how: "accept" | "reject"): string {
  const { body } = inertDocument(html);
  const [keep, drop] = how === "accept" ? ["ins.kolom-ins", "del.kolom-del"] : ["del.kolom-del", "ins.kolom-ins"];
  for (const element of body.querySelectorAll(drop)) {
    let place: Element | null = element.parentElement;
    element.remove();
    // Lines that are empty now were part of the change.
    while (place && place !== body && place.matches("p, h1, h2, h3, h4, h5, h6, li, ul, ol, blockquote, ins, del, strong, em, u, s, span, a, mark") && !place.textContent && !place.querySelector("img, iframe, table, hr, br")) {
      const parent: Element | null = place.parentElement;
      place.remove();
      place = parent;
    }
  }
  for (const element of body.querySelectorAll(keep)) element.replaceWith(...element.childNodes);
  body.normalize();
  return body.innerHTML;
}
