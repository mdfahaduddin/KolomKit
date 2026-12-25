import { oneOf } from "./safe";

/** The CSS names of the signs in front of list items. The Bangla letters are defined in content.css. */
export const bulletStyles = ["disc", "circle", "square"];
export const numberStyles = ["lower-alpha", "upper-alpha", "lower-roman", "upper-roman", "bengali", "kolom-bangla"];

/** The Bangla letters in the order lists use, which is the one in content.css too. */
export const banglaLetters = "কখগঘঙচছজঝঞটঠডঢণতথদধনপফবভমযরলশষসহ";

const byType: Record<string, string> = { a: "lower-alpha", A: "upper-alpha", i: "lower-roman", I: "upper-roman" };

/** Null for plain numbers, for bullets that change with the depth, and for styles this editor does not have. */
export function readListStyle(list: HTMLElement, styles: string[]): string | null {
  const own = list.style.listStyleType;
  // Google Docs writes it on the items.
  const item = list.tagName === "OL" ? (list.firstElementChild as HTMLElement | null)?.style?.listStyleType : "";
  const style = (own || item || byType[list.getAttribute("type") ?? ""] || "").replace("latin", "alpha");
  return styles.includes(style) ? style : null;
}

export const listStyleAttr = (styles: string[]) => ({ default: null, validate: oneOf(styles, "list style") });

/** The attributes of the saved list. */
export const writeListStyle = (style: unknown, styles: string[]): { style?: string } =>
  styles.includes(style as string) ? { style: `list-style-type: ${style};` } : {};
