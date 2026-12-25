import { banglaLetters } from "../core/list-style";

/** What stands in front of a list item in Word. */
export type Marker =
  | { kind: "bullet" }
  /** The numbers it can mean: "i" is 1 in Roman numerals and 9 as a letter. */
  | { kind: "number"; values: number[]; label: string }
  /** Something a plain list cannot show, such as "Step 1:". */
  | { kind: "text" };

// One of these alone is a bullet in one of Word's symbol fonts.
const bulletLetters = /^[o§Øüvq]$/;
const digit = /\p{Nd}/u;

/** Reads the digits of any script, such as Bangla and Arabic. Each script has its ten digits in a row. */
export function readNumber(text: string): number {
  let value = 0;
  for (const char of text) {
    let zero = char.codePointAt(0)!;
    for (let i = 0; i < 9 && digit.test(String.fromCodePoint(zero - 1)); i++) zero--;
    value = value * 10 + char.codePointAt(0)! - zero;
  }
  return value;
}

const romanDigits: Record<string, number> = { i: 1, v: 5, x: 10, l: 50, c: 100, d: 500, m: 1000 };

function readRoman(text: string): number | null {
  if (!/^m*(cm|cd|d?c{0,3})(xc|xl|l?x{0,3})(ix|iv|v?i{0,3})$/.test(text)) return null;
  const values = [...text].map((char) => romanDigits[char]);
  return values.reduce((sum, value, i) => sum + (value < values[i + 1] ? -value : value), 0);
}

export function readMarker(text: string): Marker {
  if (text.length > 20) return { kind: "text" }; // no list marker is longer
  if (!/[\p{L}\p{N}]/u.test(text) || bulletLetters.test(text)) return { kind: "bullet" };
  const label = /^[([]?([\p{L}\p{N}\p{M}.]+?)[.)\]:।\-–]*$/u.exec(text)?.[1];
  const number = label && /^(?:\p{Nd}+\.)*(\p{Nd}+)$/u.exec(label)?.[1];
  if (number) return { kind: "number", values: [readNumber(number)], label: number };
  if (label?.length === 1 && banglaLetters.includes(label))
    return { kind: "number", values: [banglaLetters.indexOf(label) + 1], label };
  if (label && /^[a-z]+$/i.test(label)) {
    const lower = label.toLowerCase();
    const roman = readRoman(lower);
    const letter = lower.length === 1 ? lower.charCodeAt(0) - 96 : null;
    const values = lower === "i" || lower.length > 1 ? [roman, letter] : [letter, roman];
    const known = values.filter((value) => value !== null);
    if (known.length) return { kind: "number", values: known, label };
  }
  return { kind: "text" };
}

/** The list style that shows this number as `label`, or null for plain digits. */
export function styleOfLabel(label: string, value: number): string | null {
  if (/^[০-৯]/.test(label)) return "bengali";
  if (banglaLetters.includes(label)) return "kolom-bangla";
  if (!/^[a-z]+$/i.test(label)) return null;
  const lower = label.toLowerCase();
  return `${label === lower ? "lower" : "upper"}-${readRoman(lower) === value ? "roman" : "alpha"}`;
}
