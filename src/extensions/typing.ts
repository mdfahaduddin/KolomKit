import { InputRule } from "prosemirror-inputrules";
import type { MarkType } from "prosemirror-model";
import type { Extension } from "../core/extension";
import { safeLinkUrl } from "../core/safe";

/** Turns `**text**` and the like into formatting when the closing sign is typed. */
function markRule(open: string, mark: MarkType): InputRule {
  const sign = open[0] === "*" ? "\\*" : open[0];
  const d = open.length;
  const signs = `${sign}{${d}}`;
  // Not after a letter or digit, so 2*3*4 and snake_case_names stay as they are.
  const pattern = new RegExp(`(?:^|[^\\p{L}\\p{N}${sign}])(${signs}([^${sign}\\s](?:[^${sign}]*[^${sign}\\s])?)${signs})$`, "u");
  return new InputRule(
    pattern,
    (state, match, start, end) => {
      const inner = match[2];
      const from = end - (match[1].length - 1);
      const tr = state.tr.delete(end - (d - 1), end).delete(from, from + d);
      return tr.addMark(from, from + inner.length, mark.create()).removeStoredMark(mark);
    },
    { inCodeMark: false },
  );
}

const replace = (pattern: RegExp, text: string) =>
  new InputRule(pattern, (state, _match, start, end) => state.tr.insertText(text, start, end), { inCodeMark: false });

export function typing(): Extension {
  return {
    name: "typing",
    inputRules: ({ schema: { marks } }) => [
      markRule("**", marks.bold),
      markRule("__", marks.bold),
      markRule("*", marks.italic),
      markRule("_", marks.italic),
      markRule("`", marks.code),
      markRule("~~", marks.strike),
      replace(/\.\.\.$/, "…"),
      replace(/ --\s$/, " — "),
      replace(/\(c\)$/i, "©"),
      replace(/\(r\)$/i, "®"),
      replace(/\(tm\)$/i, "™"),
      replace(/->$/, "→"),
      replace(/<-$/, "←"),
      // A web address becomes a link when a space follows it.
      new InputRule(/(?:^|\s)((?:https?:\/\/|www\.)\S+)\s$/i, (state, match, _start, end) => {
        const typed = match[0].slice(-1);
        const url = match[1].replace(/[.,;:!?'")\]]+$/, "");
        const href = /^www\./i.test(url) ? `https://${url}` : url;
        const from = end - match[1].length;
        if (safeLinkUrl(href) === null || state.doc.rangeHasMark(from, end, marks.link)) return null;
        return state.tr.addMark(from, from + url.length, marks.link.create({ href })).insertText(typed, end);
      }),
    ],
  };
}
