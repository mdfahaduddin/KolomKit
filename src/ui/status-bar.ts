import type { Editor } from "../core/editor";
import { el } from "./dom";

/** The number of words and characters, below the text. */
export function statusBar(editor: Editor, max?: number): HTMLElement {
  const bar = el("div", { class: "kolom-status" });
  const count = (key: string, n: number) => editor.label(n === 1 ? key : `${key}s`).replace("{count}", String(n));
  let last = "";
  const show = () => {
    const { words, characters } = editor.getStats();
    const text = `${count("word", words)}, ${
      max === undefined ? count("character", characters) : editor.label("charactersOf").replace("{count}", String(characters)).replace("{max}", String(max))
    }`;
    if (text !== last) bar.textContent = last = text;
  };
  editor.onTransaction(show);
  show();
  return bar;
}
