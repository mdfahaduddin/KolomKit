import type { Editor } from "../core/editor";
import { moveSearch, searchState, setSearch } from "../extensions/search";
import { el } from "./dom";
import { field, textInput } from "./form";
import { icons } from "./icons.generated";

const iconButton = (editor: Editor, name: "findNext" | "findPrevious") => {
  const button = el("button", { class: "kolom-button", "aria-label": editor.label(name), title: editor.label(name) });
  button.innerHTML = icons[name];
  return button;
};

/** The find and replace panel. The search ends when the panel closes. */
export function findPanel(editor: Editor): HTMLElement {
  const { state } = editor.view;
  const { from, to, $from } = state.selection;
  // A selection within one line is what people want to find.
  const selected = from < to && $from.sameParent(state.selection.$to) ? state.doc.textBetween(from, to) : "";
  const find = textInput(selected.length <= 200 ? selected : "", { "data-autofocus": "", spellcheck: "false" });
  const matchCase = el("input", { type: "checkbox" });
  const wholeWord = el("input", { type: "checkbox" });
  const status = el("div", { class: "kolom-find-status", role: "status" });
  const previous = iconButton(editor, "findPrevious");
  const next = iconButton(editor, "findNext");

  const view = editor.view;
  const search = () =>
    setSearch(view.state, view.dispatch, { query: find.value, matchCase: matchCase.checked, wholeWord: wholeWord.checked });
  const move = (step: 1 | -1) => moveSearch(view.state, view.dispatch, step);
  const show = () => {
    const { matches, current } = searchState(view.state);
    status.textContent = !find.value
      ? ""
      : matches.length
        ? editor.label("findCount").replace("{current}", String(current + 1)).replace("{total}", String(matches.length))
        : editor.label("findNone");
    previous.disabled = next.disabled = !matches.length;
    for (const button of replaceButtons) button.disabled = !matches.length;
  };

  find.addEventListener("input", search);
  for (const box of [matchCase, wholeWord]) box.addEventListener("change", search);
  previous.addEventListener("click", () => move(-1));
  next.addEventListener("click", () => move(1));
  find.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" || event.isComposing) return;
    event.preventDefault();
    move(event.shiftKey ? -1 : 1);
  });

  const parts: HTMLElement[] = [
    el("div", { class: "kolom-find" }, field(editor, "find", find), previous, next),
    el("div", { class: "kolom-row" }, el("label", { class: "kolom-check" }, matchCase, editor.label("matchCase")),
      el("label", { class: "kolom-check" }, wholeWord, editor.label("wholeWord"))),
    status,
  ];
  const replaceButtons: HTMLButtonElement[] = [];
  if (!editor.isReadOnly) {
    const replaceWith = textInput("", { spellcheck: "false" });
    const replace = el("button", { class: "kolom-text-button" }, editor.label("replace"));
    const replaceAll = el("button", { class: "kolom-text-button kolom-primary" }, editor.label("replaceAll"));
    replaceButtons.push(replace, replaceAll);
    replace.addEventListener("click", () => editor.run("replace", { text: replaceWith.value }));
    replaceAll.addEventListener("click", () => editor.run("replaceAll", { text: replaceWith.value }));
    replaceWith.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" || event.isComposing) return;
      event.preventDefault();
      editor.run("replace", { text: replaceWith.value });
    });
    parts.push(field(editor, "replaceWith", replaceWith), el("div", { class: "kolom-row" }, replace, replaceAll));
  }

  const panel = el("div", { class: "kolom-dialog kolom-find-panel" }, ...parts);
  const stop = editor.onTransaction(show);
  // Runs when the panel leaves the page, however the popup closed.
  new MutationObserver((_, observer) => {
    if (panel.isConnected) return;
    observer.disconnect();
    stop();
    if (!view.isDestroyed) setSearch(view.state, view.dispatch, { query: "" });
  }).observe(editor.root, { childList: true });
  if (find.value) search();
  show();
  return panel;
}
