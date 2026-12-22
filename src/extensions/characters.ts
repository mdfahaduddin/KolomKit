import type { Extension } from "../core/extension";
import type { Editor } from "../core/editor";
import { el, moveFocus } from "../ui/dom";
import { icons } from "../ui/icons.generated";
import { printHTML } from "../ui/print";

/** Characters by group. The keys are label keys. */
export const characterGroups: Record<string, string> = {
  charCommon: "©®™§¶†‡•…–—‰°±×÷≠≤≥∞½¼¾¹²³‘’“”«»¿¡",
  charCurrency: "৳$€£¥₹₽₩₺₦₱₫₴₪¢₿",
  charArrows: "←→↑↓↔↕⇐⇒⇑⇓⇔↩↪↺↻➜",
  charMath: "∑∏√∛∫∂∆∇πµαβγδεθλσφωΩ≈≡∝∈∉∩∪⊂⊃∀∃∅∧∨¬",
  charBangla: "০১২৩৪৫৬৭৮৯৳।॥ঃংঁ্‌‍",
  charEmoji: "😀😂😊😍🤔😢😡😎🥳😴👍👎👏🙏💪👀❤️🔥✅❌⭐💡📌⚠️🚀✨💯🎉📅📎",
};

const segments = (text: string) =>
  "Segmenter" in Intl
    ? [...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(text)].map((s) => s.segment)
    : [...text];

// Joiners and the virama are invisible on their own, so their buttons say what they are.
const names: Record<string, string> = { "\u200c": "ZWNJ", "\u200d": "ZWJ", "্": "◌্" };

function charactersPanel(editor: Editor, close: () => void): HTMLElement {
  const groups = Object.keys(characterGroups);
  const select = el("select", { "aria-label": editor.label("specialCharacters") },
    ...groups.map((key) => el("option", { value: key }, editor.label(key))));
  const grid = el("div", { class: "kolom-characters", role: "group" });
  let buttons: HTMLButtonElement[] = [];
  const show = () => {
    buttons = segments(characterGroups[select.value]).map((char) => {
      const button = el("button", { class: "kolom-character", "aria-label": char, title: char, tabindex: "-1" }, names[char] ?? char);
      button.addEventListener("click", () => {
        close();
        editor.focus();
        editor.run("insertText", { text: char });
      });
      return button;
    });
    buttons[0].tabIndex = 0;
    grid.replaceChildren(...buttons);
    grid.setAttribute("aria-label", editor.label(select.value));
  };
  select.addEventListener("change", show);
  grid.addEventListener("keydown", (event) => {
    if (!moveFocus(event, buttons, 8)) return;
    for (const button of buttons) button.tabIndex = button === document.activeElement ? 0 : -1;
  });
  show();
  select.dataset.autofocus = "";
  return el("div", { class: "kolom-dialog kolom-characters-panel" }, select, grid);
}

export function characters(): Extension {
  return {
    name: "characters",
    commands: () => ({
      insertText: (args) => (state, dispatch) => {
        const text = (args as { text?: unknown } | undefined)?.text;
        if (typeof text !== "string" || !text) return false;
        if (dispatch) dispatch(state.tr.insertText(text).scrollIntoView());
        return true;
      },
    }),
    toolbar: [
      {
        name: "print",
        icon: icons.print,
        readOnly: true,
        inSourceView: true,
        run: (editor) => printHTML(editor.getHTML(), document.title),
      },
      {
        name: "specialCharacters",
        icon: icons.specialCharacters,
        isEnabled: (editor) => editor.can("insertText", { text: "x" }),
        popup: charactersPanel,
      },
    ],
  };
}
