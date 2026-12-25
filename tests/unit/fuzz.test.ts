import { ctrlA, make } from "./helpers";
import { TextSelection } from "prosemirror-state";

/** Repeatable pseudo-random numbers, so a failure can be run again. */
function random(seed: number) {
  return (max: number) => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return Math.floor((seed / 2147483648) * max);
  };
}
const words = [" ", "  ", "a", "b c", "\xa0", "<br>", "<strong> x</strong>", "<em>y </em>", '<a href="/l">z </a>', '<mark style="background-color: pink">m</mark>'];
const commands = ["toggleBulletList", "toggleOrderedList", "toggleChecklist", "toggleBlockquote", "toggleCodeBlock", "toggleBold", "toggleCode", "indent", "outdent", "setParagraph", "insertHorizontalRule", "clearFormatting", "setImage",
  "addRowAfter", "addColumnBefore", "mergeCells", "splitCell", "toggleHeaderRow", "toggleHeaderColumn", "toggleDetails", "setNote", "setListStyle", "setCodeLanguage"];
const values: Record<string, unknown> = { setImage: { src: "/new.png" }, setNote: "warning", setListStyle: "upper-roman", setCodeLanguage: "js" };

test("random documents survive saving, commands and replacement", () => {
  const { editor } = make();
  // jsdom has no layout, which focus and scrolling need.
  editor.view.hasFocus = () => true;
  Object.assign(Range.prototype, { getClientRects: () => [], getBoundingClientRect: () => new DOMRect() });
  for (let seed = 1; seed <= 90; seed++) {
    const next = random(seed);
    const inline = () => Array.from({ length: next(5) }, () => words[next(words.length)]).join("");
    const block = () => [`<p>${inline()}</p>`, `<h2>${inline()}</h2>`, `<ul><li><p>${inline()}</p></li><li><p>q</p></li></ul>`,
      `<pre><code>l 1\n  l2</code></pre>`, `<blockquote><p>${inline()}</p></blockquote>`, "<hr>",
      `<figure><img src="/a.png" alt="" width="50%"><figcaption>c</figcaption></figure>`,
      `<table><tbody><tr><td><p>${inline()}</p></td><td colspan="2"><ul><li><p>t</p></li></ul></td></tr><tr><th><p>u</p></th><td><p>v</p></td><td><p>w</p></td></tr></tbody></table>`,
      `<details><summary>${inline()}</summary><p>${inline()}</p><ul><li><p>s</p></li></ul></details>`, `<aside class="kolom-note" data-note="info"><p>${inline()}</p></aside>`][next(10)];
    const html = () => Array.from({ length: 1 + next(4) }, block).join("");

    editor.setHTML(html()); // replaces the last document while a selection is somewhere in it
    for (let i = 0; i < 6; i++) {
      const { state } = editor.view;
      const size = state.doc.content.size;
      if (next(4) === 0) ctrlA(editor);
      else editor.view.dispatch(state.tr.setSelection(TextSelection.between(state.doc.resolve(next(size + 1)), state.doc.resolve(next(size + 1)))));
      const text = editor.getText().replace(/\s/g, "");
      const command = commands[next(commands.length)];
      const args = values[command];
      const can = editor.can(command, args);
      expect(editor.run(command, args), `seed ${seed}: can(${command})`).toBe(can);
      editor.view.state.doc.check();
      if (command !== "insertHorizontalRule") expect(editor.getText().replace(/\s/g, ""), `seed ${seed}: ${command}`).toBe(text);
      const saved = editor.getHTML();
      const other = make({ content: saved }).editor;
      expect(other.getHTML(), `seed ${seed}: saved HTML after ${command}`).toBe(saved);
      other.destroy();
    }
  }
});
