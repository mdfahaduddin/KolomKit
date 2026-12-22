import type { Editor } from "../core/editor";
import { safeLinkUrl } from "../core/safe";
import { textSelection } from "../core/selection";
import { getLink } from "../extensions/link";
import { el } from "./dom";
import { errorMessage, field, form, textInput } from "./form";

/** Adds the scheme people leave out. */
function complete(url: string): string {
  if (/^[^\s@/:]+@[^\s@/:]+\.[^\s@/:]+$/.test(url)) return `mailto:${url}`;
  return /^[\p{L}\p{M}\p{N}-]+(\.[\p{L}\p{M}\p{N}-]+)+(:\d+)?([/?#].*)?$/u.test(url) ? `https://${url}` : url;
}

export function linkDialog(editor: Editor, close: () => void): HTMLElement {
  const { state } = editor.view;
  const { from, to, empty, $from, $to } = textSelection(state);
  const link = getLink(state);
  const oneBlock = $from.sameParent($to);

  const url = textInput(link?.href ?? "", { inputmode: "url", "data-autofocus": "" });
  const text = textInput(link && empty ? link.text : state.doc.textBetween(from, to));
  // The field drops line breaks, so only text the user changed replaces the selection.
  const shown = text.value;
  const newTab = el("input", { type: "checkbox" });
  newTab.checked = !!link?.newTab;
  const error = errorMessage();
  const remove = el("button", { class: "kolom-text-button" }, editor.label("linkRemove"));

  const finish = (command: string, args?: unknown) => {
    close();
    editor.focus();
    editor.run(command, args);
  };
  remove.addEventListener("click", () => finish("removeLink"));
  const submit = () => {
    const href = complete(url.value.trim());
    if (safeLinkUrl(href) === null) return error.show(url, editor.label("linkError"));
    finish("setLink", { href, newTab: newTab.checked, ...(text.value !== shown && { text: text.value }) });
  };

  const parts = [
    field(editor, "linkUrl", url),
    error.box,
    ...(oneBlock ? [field(editor, "linkText", text)] : []),
    el("label", { class: "kolom-check" }, newTab, editor.label("linkNewTab")),
  ];
  return form(editor, submit, parts, link ? [remove] : []);
}
