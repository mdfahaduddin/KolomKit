import type { Node } from "prosemirror-model";
import { Plugin } from "prosemirror-state";
import { Decoration, DecorationSet, type EditorView, type NodeView, type ViewMutationRecord } from "prosemirror-view";
import type { Extension } from "../core/extension";
import { el } from "../ui/dom";
import { listPicker } from "../ui/pickers";
import { openPopup } from "../ui/popup";
import { languageId, languages, tokenize, type Token } from "./tokenize";

export { tokenize, type Token };

/** Longer code stays without colours, so that typing in it stays quick. */
const longest = 50_000;
const cache = new WeakMap<Node, Token[]>();

function tokensOf(node: Node): Token[] {
  let tokens = cache.get(node);
  if (!tokens) {
    const { language } = node.attrs;
    tokens = language && node.content.size <= longest ? tokenize(node.textContent, language) : [];
    cache.set(node, tokens);
  }
  return tokens;
}

function decorate(doc: Node): DecorationSet {
  const found: Decoration[] = [];
  doc.descendants((node, pos) => {
    if (node.type.name === "code_block")
      for (const { from, to, type } of tokensOf(node))
        found.push(Decoration.inline(pos + 1 + from, pos + 1 + to, { class: `kolom-code-${type}` }));
    return !node.isTextblock;
  });
  return DecorationSet.create(doc, found);
}

/** A code block with a button for its language. */
class CodeView implements NodeView {
  readonly dom = el("pre");
  readonly contentDOM = el("code");
  private readonly button = el("button", { class: "kolom-code-language", contenteditable: "false" });
  private closePopup: (() => void) | null = null;

  constructor(
    private node: Node, private readonly view: EditorView, private readonly getPos: () => number | undefined,
    private readonly label: (key: string) => string,
  ) {
    this.button.addEventListener("mousedown", (event) => event.preventDefault());
    this.button.addEventListener("click", () => this.open());
    this.dom.append(this.button, this.contentDOM);
    this.show();
  }

  update(node: Node): boolean {
    if (node.type !== this.node.type) return false;
    this.node = node;
    this.show();
    return true;
  }

  stopEvent(event: Event): boolean {
    return this.button.contains(event.target as HTMLElement);
  }

  ignoreMutation(mutation: ViewMutationRecord): boolean {
    return mutation.type !== "selection" && !this.contentDOM.contains(mutation.target);
  }

  destroy(): void {
    this.closePopup?.();
  }

  private get name(): string {
    const { language } = this.node.attrs;
    return language ? (languages[languageId(language) ?? ""]?.label ?? language) : this.label("plainText");
  }

  private show(): void {
    this.button.textContent = this.name;
    this.button.setAttribute("aria-label", `${this.label("codeLanguage")}: ${this.name}`);
    this.button.disabled = !this.view.editable;
  }

  private open(): void {
    if (this.closePopup) return this.closePopup();
    const { language } = this.node.attrs;
    this.closePopup = openPopup({
      root: this.dom.closest<HTMLElement>(".kolom")!,
      anchor: this.button,
      label: this.label("codeLanguage"),
      content: listPicker({
        label: this.label("codeLanguage"),
        items: [
          { label: this.label("plainText"), value: null },
          ...Object.entries(languages).map(([value, { label }]) => ({ label, value })),
        ],
        current: language && (languageId(language) ?? language),
        onPick: (value) => {
          this.closePopup?.();
          const pos = this.getPos();
          if (pos !== undefined && this.view.editable) this.view.dispatch(this.view.state.tr.setNodeAttribute(pos, "language", value));
          this.view.focus();
        },
      }),
      onClose: () => (this.closePopup = null),
    });
  }
}

/** Colours the code in code blocks and adds a button to choose the language. Pass it in `extensions`. */
export function codeColors(): Extension {
  return {
    name: "codeColors",
    print: colorSavedCode,
    plugins: ({ label }) => [
      new Plugin<DecorationSet>({
        state: {
          init: (_config, { doc }) => decorate(doc),
          apply: (tr, colors) => (tr.docChanged ? decorate(tr.doc) : colors),
        },
        props: {
          decorations(state) {
            return this.getState(state);
          },
          nodeViews: { code_block: (node, view, getPos) => new CodeView(node, view, getPos, label) },
        },
        // The button follows a change to read-only, which redraws no code block.
        view: () => ({
          update(view) {
            for (const button of view.dom.querySelectorAll<HTMLButtonElement>(".kolom-code-language")) button.disabled = !view.editable;
          },
        }),
      }),
    ],
  };
}

/** Colours the code in saved content that is shown on a page, outside the editor. Needs `kolomkit/content.css`. */
export function colorSavedCode(element: ParentNode): void {
  for (const code of element.querySelectorAll<HTMLElement>('pre > code[class*="language-"]')) {
    const text = code.textContent!;
    if (code.childElementCount || text.length > longest) continue; // coloured already, or by something else
    const parts: (Element | string)[] = [];
    let at = 0;
    for (const { from, to, type } of tokenize(text, /language-(\S+)/.exec(code.className)?.[1] ?? "")) {
      parts.push(text.slice(at, from), el("span", { class: `kolom-code-${type}` }, text.slice(from, to)));
      at = to;
    }
    code.replaceChildren(...parts, text.slice(at));
  }
}
