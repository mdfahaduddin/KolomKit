import type { Editor } from "../core/editor";
import { el } from "./dom";

/** A labelled field. */
export const field = (editor: Editor, key: string, input: HTMLElement) =>
  el("label", { class: "kolom-field" }, editor.label(key), input);

export function textInput(value: string, attributes: Record<string, string> = {}): HTMLInputElement {
  const input = el("input", { type: "text", autocomplete: "off", ...attributes });
  input.value = value;
  return input;
}

let count = 0;

/** A message that says what is wrong with one of the fields. */
export function errorMessage(): { box: HTMLElement; show(input: HTMLInputElement, message: string): void } {
  const id = `kolom-error-${++count}`;
  const box = el("div", { class: "kolom-error", id, role: "alert" });
  let last: HTMLInputElement | null = null;
  return {
    box,
    show(input, message) {
      last?.removeAttribute("aria-invalid");
      last = input;
      box.textContent = message;
      input.setAttribute("aria-invalid", "true");
      input.setAttribute("aria-describedby", id);
      input.focus();
    },
  };
}

/** The content of a popup with fields. Enter in a field and the Save button both call `submit`. */
export function form(editor: Editor, submit: () => void, parts: HTMLElement[], actions: HTMLElement[] = []): HTMLElement {
  const save = el("button", { class: "kolom-text-button kolom-primary" }, editor.label("linkSave"));
  save.addEventListener("click", submit);
  const box = el("div", { class: "kolom-dialog" }, ...parts, el("div", { class: "kolom-row" }, ...actions, save));
  box.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" || event.isComposing || !(event.target instanceof HTMLInputElement)) return;
    event.preventDefault();
    submit();
  });
  return box;
}
