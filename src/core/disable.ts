import { InputRule } from "prosemirror-inputrules";
import type { Node, ParseRule } from "prosemirror-model";

type RuleHandler = Exclude<ConstructorParameters<typeof InputRule>[1], string>;

interface Feature {
  /** Commands that add it. Commands that change or remove what is already there stay. */
  commands: string[];
  nodes?: string[];
  marks?: string[];
  keys?: RegExp;
  /** Takes it out of pasted HTML, where leaving out the schema's rules is not enough. */
  clean?(dom: ParentNode): void;
}

/** Makes each of these elements a plain block. */
const flatten = (selector: string) => (dom: ParentNode) => {
  for (const element of [...dom.querySelectorAll(selector)].reverse()) {
    const block = element.ownerDocument.createElement("div");
    block.append(...element.childNodes);
    element.replaceWith(block);
  }
};
const unstyle = (property: string, attribute?: string) => (dom: ParentNode) => {
  for (const element of dom.querySelectorAll<HTMLElement>(attribute ? `[style], [${attribute}]` : "[style]")) {
    element.style.removeProperty(property);
    if (attribute) element.removeAttribute(attribute);
  }
};
const unstyleLists = (dom: ParentNode) => {
  unstyle("list-style-type")(dom);
  for (const list of dom.querySelectorAll("ol[type]")) list.removeAttribute("type");
};
const mark = (name: string, command: string): Feature => ({ commands: [command], marks: [name] });

/** What the built-in toolbar names stand for. Names that are not here only have a button. */
const features: Record<string, Feature> = {
  bold: mark("bold", "toggleBold"),
  italic: mark("italic", "toggleItalic"),
  underline: mark("underline", "toggleUnderline"),
  strike: mark("strike", "toggleStrike"),
  code: mark("code", "toggleCode"),
  subscript: mark("subscript", "toggleSubscript"),
  superscript: mark("superscript", "toggleSuperscript"),
  textColor: mark("textColor", "setTextColor"),
  highlight: mark("highlight", "setHighlight"),
  fontFamily: mark("fontFamily", "setFontFamily"),
  fontSize: mark("fontSize", "setFontSize"),
  link: mark("link", "setLink"),
  blockType: { commands: ["setHeading"], nodes: ["heading"], keys: /^Mod-Alt-[1-6]$/ },
  align: { commands: ["setAlign"], clean: unstyle("text-align", "align") },
  lineHeight: { commands: ["setLineHeight"], clean: unstyle("line-height") },
  direction: { commands: ["setDirection"], clean: unstyle("direction", "dir") },
  indent: { commands: ["indent"], clean: unstyle("margin-left") },
  bulletList: { commands: ["toggleBulletList"], nodes: ["bullet_list"], clean: flatten("ul:not(.kolom-checklist) > li") },
  orderedList: { commands: ["toggleOrderedList"], nodes: ["ordered_list"], clean: flatten("ol > li") },
  listStyle: { commands: ["setListStyle"], clean: unstyleLists },
  checklist: { commands: ["toggleChecklist"], nodes: ["check_list", "check_item"], clean: flatten("ul.kolom-checklist > li") },
  blockquote: { commands: ["toggleBlockquote"], nodes: ["blockquote"] },
  codeBlock: { commands: ["toggleCodeBlock", "setCodeLanguage"], nodes: ["code_block"] },
  details: { commands: ["toggleDetails"], nodes: ["details", "summary"], clean: flatten("details, summary") },
  note: { commands: ["setNote"], nodes: ["note"], clean: flatten("aside") },
  horizontalRule: { commands: ["insertHorizontalRule"], nodes: ["horizontal_rule"] },
  image: { commands: ["setImage"], nodes: ["image"] },
  video: { commands: ["insertVideo"], nodes: ["video"] },
  file: { commands: ["setFile"], nodes: ["file"] },
  embed: { commands: ["insertEmbed"], nodes: ["embed"] },
  math: { commands: ["setMath"], nodes: ["math", "math_block"] },
  comment: { commands: ["addComment"], marks: ["comment"] },
  trackChanges: { commands: ["toggleTrackChanges"], marks: ["insertion", "deletion"] },
  tableOfContents: {
    commands: ["insertTableOfContents"],
    nodes: ["toc"],
    clean: (dom) => dom.querySelectorAll("nav.kolom-toc").forEach((nav) => nav.remove()),
  },
  table: {
    commands: ["insertTable"],
    nodes: ["table", "table_row", "table_cell", "table_header"],
    clean: flatten("table, caption, thead, tbody, tfoot, tr, td, th"),
  },
};

/**
 * Features the app has switched off. Buttons, keys, typing and pasting cannot add them. Loaded HTML keeps them, so
 * switching something off never damages saved text.
 */
export class Disabled {
  readonly commands = new Set<string>();
  private readonly nodes = new Set<string>();
  private readonly marks = new Set<string>();
  private readonly cleaners: ((dom: ParentNode) => void)[] = [];
  private readonly keys: (string | RegExp)[] = [];

  /** `shortcuts` has the keys of each toolbar item that has them. */
  constructor(readonly names: ReadonlySet<string>, shortcuts: Map<string, string | undefined>) {
    for (const name of names) {
      if (!shortcuts.has(name)) throw new Error(`Unknown feature "${name}" in \`disable\``);
      const shortcut = shortcuts.get(name);
      if (shortcut) this.keys.push(shortcut.toLowerCase());
      const feature = Object.hasOwn(features, name) ? features[name] : null;
      if (!feature) continue;
      feature.commands.forEach((command) => this.commands.add(command));
      feature.nodes?.forEach((node) => this.nodes.add(node));
      feature.marks?.forEach((mark) => this.marks.add(mark));
      if (feature.clean) this.cleaners.push(feature.clean);
      if (feature.keys) this.keys.push(feature.keys);
    }
  }

  hasKey(key: string): boolean {
    return this.keys.some((k) => (typeof k === "string" ? k === key.toLowerCase() : k.test(key)));
  }

  /** The parse rules for pasted content. */
  rules(rules: readonly ParseRule[]): ParseRule[] {
    return (rules as readonly { node?: string; mark?: string }[]).filter(({ node, mark }) =>
      !(node && this.nodes.has(node)) && !(mark && this.marks.has(mark))) as ParseRule[];
  }

  /** Takes out of pasted HTML what the rules alone would not. */
  clean(dom: ParentNode): void {
    for (const clean of this.cleaners) clean(dom);
  }

  /** How much of the document uses these features. */
  private amount(doc: Node): number {
    let found = 0;
    doc.descendants((node) => {
      if (this.nodes.has(node.type.name)) found++;
      if (node.marks.some((mark) => this.marks.has(mark.type.name))) found += node.nodeSize;
    });
    return found;
  }

  /** The same typing rule, but what was typed stays plain text if the rule would add a disabled feature. */
  rule(rule: InputRule): InputRule {
    const { match, handler, undoable, inCode, inCodeMark } = rule as unknown as {
      match: RegExp; handler: RuleHandler; undoable: boolean; inCode: boolean | "only"; inCodeMark: boolean;
    };
    return new InputRule(match, (state, found, start, end, text) => {
      const tr = handler(state, found, start, end, text);
      return tr && this.amount(tr.doc) > this.amount(state.doc) ? null : tr;
    }, { undoable, inCode, inCodeMark });
  }
}
