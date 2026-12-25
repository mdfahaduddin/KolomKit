import temml from "temml";
import "../../../src/styles/content.css";
import "../../../src/styles/editor.css";
import { adaptContentColors, Editor } from "../../../src";
import { comments } from "../../../src/comments";
import { codeColors, colorSavedCode } from "../../../src/highlight";
import { mathFormulas, renderSavedMath, type MathRenderer } from "../../../src/math";
import { settleChanges, trackChanges } from "../../../src/track";
import { toWord, wordExport } from "../../../src/word";

const render: MathRenderer = (latex, element, isBlock) => temml.render(latex, element, { displayMode: isBlock });
const host = document.querySelector<HTMLElement>("#host")!;

function make(content = "", options = {}, isTracking = false) {
  return new Editor({
    element: host, content, embeds: ["codepen.io"],
    extensions: [codeColors(), wordExport(), mathFormulas(render), trackChanges({ author: "a", isOn: isTracking }), comments({ user: { id: "1", name: "a" } })],
    ...options,
  });
}

/** Puts HTML in the editor in one of the ways it can get there, and gives back what would be saved. */
function through(way: string, html: string): string {
  const name = "attack";
  if (way === "draft") localStorage.setItem(`kolomkit:draft:${name}`, JSON.stringify({ html, time: Date.now() }));
  const editor = make(way === "load" ? html : way === "tracked" ? "<p>one two</p>" : "", way === "draft" ? { autosave: name } : {});
  try {
    if (way === "set") editor.setHTML(html);
    if (way === "tracked") editor.run("toggleTrackChanges");
    if (way === "paste" || way === "tracked") editor.view.pasteHTML(html, new Event("paste") as ClipboardEvent);
    if (way === "own copy") editor.view.pasteHTML(`<div data-pm-slice="0 0 []">${html}</div>`, new Event("paste") as ClipboardEvent);
    if (way === "plain text") editor.view.pasteText(html, new Event("paste") as ClipboardEvent);
    if (way === "typed") editor.run("insertText", { text: html });
    if (way === "source") {
      host.querySelector<HTMLButtonElement>('button[aria-label^="HTML source"]')!.click();
      host.querySelector<HTMLTextAreaElement>("textarea")!.value = html;
      host.querySelector<HTMLButtonElement>('button[aria-label^="HTML source"]')!.click();
    }
    if (way === "draft") host.querySelector<HTMLButtonElement>(".kolom-draft button")?.click() /* none for a draft without text */;
    return editor.getHTML();
  } finally {
    editor.destroy();
    localStorage.clear();
  }
}

/** Shows saved HTML the way an app would, with everything the package offers for that. */
async function show(html: string): Promise<void> {
  const shown = document.querySelector<HTMLElement>("#shown")!;
  shown.innerHTML = html;
  colorSavedCode(shown);
  renderSavedMath(shown, render);
  adaptContentColors(shown)();
  shown.querySelectorAll("details").forEach((section) => (section.open = true));
  shown.innerHTML = settleChanges(html, "accept");
  await toWord(html);
}

Object.assign(window, { attack: { make, through, show, settleChanges } });
