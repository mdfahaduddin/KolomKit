import { DOMParser as ModelParser, DOMSerializer, Fragment, Slice, type Node, type Schema } from "prosemirror-model";
import { EditorState } from "prosemirror-state";
import { fixTables } from "prosemirror-tables";
import type { Disabled } from "./disable";
import { inertDocument } from "./inert";
import { doubleLastBreaks, tidy } from "./tidy";
import { writeToc } from "./toc";

const ignored = ["script", "style", "title", "meta", "template", "noscript", "textarea", "select", "svg"];

export function isEmptyDocument(doc: Node): boolean {
  const first = doc.firstChild;
  return doc.childCount === 1 && first!.type.name === "paragraph" && first!.content.size === 0;
}

class TidyParser extends ModelParser {
  disabled: Disabled | null = null;

  parse(...[dom, options]: Parameters<ModelParser["parse"]>) {
    tidy(dom);
    return super.parse(dom, options);
  }
  parseSlice(...[dom, options]: Parameters<ModelParser["parseSlice"]>) {
    if (this.disabled) this.disabled.clean(dom as ParentNode & typeof dom);
    tidy(dom);
    return super.parseSlice(dom, options);
  }
}

/**
 * The parser for a schema, with rules that drop elements whose text must never show. For pasted content, leaves out
 * the features in `disabled`.
 */
export function modelParser(schema: Schema, disabled: Disabled | null = null): ModelParser {
  const { rules } = ModelParser.fromSchema(schema);
  const parser = new TidyParser(schema, [
    ...ignored.map((tag) => ({ tag, ignore: true })),
    ...(disabled ? disabled.rules(rules) : rules),
  ]);
  parser.disabled = disabled;
  return parser;
}

/**
 * Rewrites each run of spaces in normal text. HTML drops spaces at the edge of a line and merges repeated ones,
 * so those are saved with non-breaking spaces and read back as normal ones. A single non-breaking space between
 * words, as in "10 kg", was put there on purpose and stays.
 */
function mapSpaces(node: Node, write: (length: number, atStart: boolean, atEnd: boolean) => string): Node {
  if (node.isText || node.isLeaf || node.type.spec.code) return node;
  const children: Node[] = [];
  if (!node.inlineContent) {
    node.forEach((child) => children.push(mapSpaces(child, write)));
    return children.every((child, i) => child === node.child(i)) ? node : node.copy(Fragment.from(children));
  }

  let text = "";
  node.forEach((child) => {
    text += child.isText ? child.text : (child.type.name === "hard_break" ? "\n" : "￼").repeat(child.nodeSize);
  });
  const mapped = text.replace(/[  ]+/g, (run, at: number) => {
    const atStart = at === 0 || text[at - 1] === "\n";
    const end = at + run.length;
    const atEnd = end === text.length || text[end] === "\n";
    return run === " " && !atStart && !atEnd ? run : write(run.length, atStart, atEnd);
  });
  if (mapped === text) return node;
  node.forEach((child, offset) =>
    children.push(
      child.isText ? child.type.schema.text(mapped.slice(offset, offset + child.nodeSize), child.marks) : child,
    ),
  );
  return node.copy(Fragment.from(children));
}

const readSpaces = (doc: Node) => mapSpaces(doc, (length) => " ".repeat(length));
/** The same for pasted content. */
export function readSpacesIn({ content, openStart, openEnd }: Slice): Slice {
  const nodes: Node[] = [];
  content.forEach((node) => nodes.push(readSpaces(node)));
  return new Slice(Fragment.from(nodes), openStart, openEnd);
}
const writeSpaces = (doc: Node) =>
  mapSpaces(doc, (length, atStart, atEnd) =>
    Array.from({ length }, (_, i) =>
      i % 2 === (atStart ? 0 : 1) || (atEnd && i === length - 1) ? " " : " ").join(""));

/** Parses in an inert document, so scripts and event attributes never run. */
export function parseHTML(html: string, schema: Schema): Node {
  const doc = readSpaces(modelParser(schema).parse(inertDocument(html).body));
  // Repairs what is left to repair in tables now, not with the first edit, as if the user had done it.
  return fixTables(EditorState.create({ doc }))?.doc ?? doc;
}

/** Code that was joined to a paragraph brings its line ends along. They show here, but not in HTML. */
function writeLineEnds(dom: Element): void {
  for (const element of [...dom.querySelectorAll("*")].filter((element) => !element.closest("pre")))
    for (const text of [...element.childNodes])
      if (text.nodeType === 3 && text.textContent!.includes("\n"))
        (text as Text).replaceWith(
          ...text.textContent!.split("\n").flatMap((line, i) => (i ? [element.ownerDocument.createElement("br"), line] : [line])));
}

/** Returns "" for an empty document, so required-field checks work. */
export function serializeHTML(doc: Node): string {
  if (isEmptyDocument(doc)) return "";
  const target = document.implementation.createHTMLDocument("");
  const container = target.createElement("div");
  const { content } = writeSpaces(doc);
  container.append(DOMSerializer.fromSchema(doc.type.schema).serializeFragment(content, { document: target }));
  writeLineEnds(container);
  doubleLastBreaks(container);
  writeToc(container);
  return container.innerHTML;
}
