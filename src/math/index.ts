import { InputRule } from "prosemirror-inputrules";
import type { Node } from "prosemirror-model";
import { Plugin, TextSelection } from "prosemirror-state";
import type { NodeView } from "prosemirror-view";
import type { Editor } from "../core/editor";
import type { Extension, ExtensionCommand } from "../core/extension";
import { insertBlock } from "../core/insert";
import { allow } from "../core/safe";
import { selectedNode } from "../core/selection";
import { el } from "../ui/dom";
import { errorMessage, field, form, textInput } from "../ui/form";
import { icons } from "../ui/icons.generated";

/** Draws a formula in `element`, for example with Temml or KaTeX. It may throw for a formula it cannot read. */
export type MathRenderer = (latex: string, element: HTMLElement, isBlock: boolean) => void;

const longest = 5000;
const clean = (latex: unknown) => {
  const text = typeof latex === "string" ? latex.replace(/\s+/g, " ").trim() : "";
  return text && text.length <= longest ? text : null;
};

/** Draws it, or shows its LaTeX if that fails. */
function draw(render: MathRenderer, latex: string, element: HTMLElement, isBlock: boolean): boolean {
  try {
    element.replaceChildren();
    render(latex, element, isBlock);
    return true;
  } catch {
    element.textContent = latex;
    return false;
  }
}

const currentMath = (editor: Editor) =>
  selectedNode(editor.view.state, "math") ?? selectedNode(editor.view.state, "math_block");

/** Changes the selected formula, or adds one at the cursor. */
const setMath: ExtensionCommand = (args) => {
  const { latex: given, block } = (args ?? {}) as { latex?: unknown; block?: unknown };
  const latex = clean(given);
  return (state, dispatch) => {
    const { tr, selection, schema } = state;
    if (!latex || selection.$from.parent.type.spec.code) return false;
    if (!dispatch) return true;
    const current = selectedNode(state, "math") ?? selectedNode(state, "math_block");
    const type = block ? schema.nodes.math_block : schema.nodes.math;
    if (current?.type === type) tr.setNodeAttribute(selection.from, "latex", latex);
    else if (block) {
      if (current) tr.deleteSelection();
      const after = insertBlock(tr, tr.selection.to, type.create({ latex }));
      if (after >= 0) tr.setSelection(TextSelection.create(tr.doc, after + 1));
    } else tr.replaceSelectionWith(type.create({ latex }), true);
    dispatch(tr.scrollIntoView());
    return true;
  };
};

/** For people who do not know LaTeX: what the button shows, and what it adds. "|" is where the cursor goes. */
const pieces: [string, string][] = [
  ["x²", "^{|}"], ["x₂", "_{|}"], ["a⁄b", "\\frac{|}{}"], ["√", "\\sqrt{|}"], ["∑", "\\sum_{|}^{} "], ["∫", "\\int_{|}^{} "],
  ["×", "\\times "], ["÷", "\\div "], ["±", "\\pm "], ["≤", "\\le "], ["≥", "\\ge "], ["≠", "\\ne "], ["π", "\\pi "], ["θ", "\\theta "], ["∞", "\\infty "],
];

function mathDialog(editor: Editor, close: () => void, render: MathRenderer): HTMLElement {
  const current = currentMath(editor);
  const input = textInput(current?.attrs.latex ?? "", { "data-autofocus": "", spellcheck: "false", placeholder: "\\frac{a}{b}" });
  const own = el("input", { type: "checkbox" });
  own.checked = current?.type.name === "math_block";
  const preview = el("div", { class: "kolom-math-preview", "aria-live": "polite" });
  const error = errorMessage();
  const show = () => {
    const latex = clean(input.value);
    if (latex) draw(render, latex, preview, own.checked);
    else preview.replaceChildren();
  };
  input.addEventListener("input", show);
  own.addEventListener("change", show);
  const buttons = el("div", { class: "kolom-math-pieces" }, ...pieces.map(([label, piece]) => {
    const button = el("button", { class: "kolom-text-button", title: piece.replace("|", "").trim() }, label);
    button.addEventListener("click", () => {
      const start = input.selectionStart ?? input.value.length;
      const chosen = input.value.slice(start, input.selectionEnd ?? start);
      const [before, after = ""] = piece.split("|");
      input.setRangeText(before + (piece.includes("|") ? chosen : "") + after, start, input.selectionEnd ?? start, "end");
      const at = start + before.length + (piece.includes("|") ? chosen.length : 0);
      input.focus();
      input.setSelectionRange(at, at);
      show();
    });
    return button;
  }));
  const submit = () => {
    const latex = clean(input.value);
    if (!latex) return error.show(input, editor.label("mathError"));
    close();
    editor.focus();
    editor.run("setMath", { latex, block: own.checked });
  };
  show();
  return form(editor, submit, [
    field(editor, "mathLatex", input), buttons, preview, el("label", { class: "kolom-check" }, own, editor.label("mathBlock")), error.box,
  ]);
}

/** Formulas in LaTeX, drawn by `render`. Pass it in `extensions`. */
export function mathFormulas(render: MathRenderer): Extension {
  const attrs = { latex: { validate: allow((v) => typeof v === "string" && clean(v) === v, "formula") } };
  const getAttrs = (dom: HTMLElement) => {
    const latex = clean(dom.textContent);
    return latex !== null && { latex };
  };
  const view = (node: Node): NodeView => {
    const isBlock = node.type.name === "math_block";
    const dom = el(isBlock ? "div" : "span", { class: "kolom-math" });
    draw(render, node.attrs.latex, dom, isBlock);
    return { dom, ignoreMutation: () => true };
  };
  return {
    name: "math",
    nodes: {
      math: {
        inline: true,
        group: "inline",
        attrs,
        leafText: (node) => node.attrs.latex,
        parseDOM: [{ tag: "span.kolom-math", getAttrs }],
        toDOM: (node) => ["span", { class: "kolom-math" }, node.attrs.latex],
      },
      math_block: {
        group: "block",
        draggable: true,
        attrs,
        leafText: (node) => node.attrs.latex,
        parseDOM: [{ tag: "p.kolom-math", priority: 60, getAttrs }],
        toDOM: (node) => ["p", { class: "kolom-math" }, node.attrs.latex],
      },
    },
    commands: () => ({ setMath }),
    inputRules: ({ schema }) => [
      new InputRule(/\$\$([^$\s](?:[^$]*[^$\s])?)\$\$$/, (state, [, latex], start, end) =>
        clean(latex) ? state.tr.replaceWith(start, end, schema.nodes.math.create({ latex: clean(latex) })) : null),
    ],
    toolbar: [{
      name: "math",
      icon: icons.math,
      after: "specialCharacters",
      isEnabled: (editor) => editor.can("setMath", { latex: "x" }),
      isActive: (editor) => !!currentMath(editor),
      popup: (editor, close) => mathDialog(editor, close, render),
    }],
    print: (content) => renderSavedMath(content, render),
    plugins: () => [new Plugin({ props: { nodeViews: { math: view, math_block: view } } })],
  };
}

const drawn = new WeakSet<Element>();

/** Draws the formulas in saved content that is shown on a page, outside the editor. */
export function renderSavedMath(element: ParentNode, render: MathRenderer): void {
  for (const place of element.querySelectorAll<HTMLElement>(".kolom-math")) {
    const latex = clean(place.textContent);
    if (!latex || drawn.has(place)) continue;
    drawn.add(place);
    draw(render, latex, place, place.tagName === "P");
  }
}
