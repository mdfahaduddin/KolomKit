import type { Node } from "prosemirror-model";
import { Plugin, PluginKey, TextSelection, type EditorState, type Transaction } from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";
import type { Extension } from "../core/extension";
import { findPanel } from "../ui/find-panel";
import { icons } from "../ui/icons.generated";

export interface SearchQuery {
  query: string;
  matchCase?: boolean;
  wholeWord?: boolean;
}

export interface SearchState extends Required<SearchQuery> {
  matches: { from: number; to: number }[];
  /** Index of the current match, or -1. */
  current: number;
}

/** More matches than this are not marked, so a search for "a" in a long text stays fast. */
const mostMatches = 10000;
const empty: SearchState = { query: "", matchCase: false, wholeWord: false, matches: [], current: -1 };
/** Drawn once for each search, not again whenever the cursor moves. */
const drawn = new WeakMap<SearchState, DecorationSet>();
const searchKey = new PluginKey<SearchState>("search");

export const searchState = (state: EditorState): SearchState => searchKey.getState(state) ?? empty;

// Letters, marks (as in Bangla vowel signs), digits and "_" are part of a word.
const word = "[\\p{L}\\p{M}\\p{N}_]";

function findMatches(doc: Node, { query, matchCase, wholeWord }: Required<SearchQuery>): SearchState["matches"] {
  if (!query) return [];
  const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(wholeWord ? `(?<!${word})${escaped}(?!${word})` : escaped, matchCase ? "gu" : "giu");
  const matches: SearchState["matches"] = [];
  doc.descendants((node, pos) => {
    if (matches.length >= mostMatches) return false;
    if (!node.isTextblock) return true;
    // One character for each inline node that is not text, so offsets in the text are positions in the block.
    const text = node.textBetween(0, node.content.size, undefined, "\ufffc");
    for (const match of text.matchAll(pattern)) {
      matches.push({ from: pos + 1 + match.index, to: pos + 1 + match.index + match[0].length });
      if (matches.length >= mostMatches) break;
    }
    return false;
  });
  return matches;
}

/** The first match at or after `pos`. */
const after = (matches: SearchState["matches"], pos: number) => {
  const index = matches.findIndex((m) => m.from >= pos);
  return matches.length ? Math.max(index, 0) : -1;
};

type Meta = { search: Required<SearchQuery> } | { move: 1 | -1 };

function select(tr: Transaction, { from, to }: { from: number; to: number }) {
  return tr.setSelection(TextSelection.create(tr.doc, from, to)).scrollIntoView();
}

/** Sets what to find. The current match is the first one after the cursor. */
export function setSearch(state: EditorState, dispatch: (tr: Transaction) => void, query: SearchQuery): void {
  const search = { query: query.query, matchCase: !!query.matchCase, wholeWord: !!query.wholeWord };
  dispatch(state.tr.setMeta(searchKey, { search } satisfies Meta));
}

/** Moves to the next (1) or previous (-1) match and selects it. False without matches. */
export function moveSearch(state: EditorState, dispatch: ((tr: Transaction) => void) | undefined, step: 1 | -1): boolean {
  const { matches, current } = searchState(state);
  if (!matches.length) return false;
  if (dispatch) {
    const next = (current + step + matches.length) % matches.length;
    dispatch(select(state.tr.setMeta(searchKey, { move: step } satisfies Meta), matches[next]));
  }
  return true;
}

const replacement = (args: unknown) =>
  typeof args === "object" && args !== null && typeof (args as { text?: unknown }).text === "string"
    ? (args as { text: string }).text
    : null;

export function search(): Extension {
  return {
    name: "search",
    toolbar: [{ name: "findReplace", icon: icons.findReplace, shortcut: "Mod-F", readOnly: true, popup: findPanel }],
    commands: () => ({
      find: (args) => (state, dispatch) => {
        const query = args as SearchQuery | undefined;
        if (typeof query?.query !== "string") return false;
        if (dispatch) setSearch(state, dispatch, query);
        return true;
      },
      findNext: () => (state, dispatch) => moveSearch(state, dispatch, 1),
      findPrevious: () => (state, dispatch) => moveSearch(state, dispatch, -1),
      clearSearch: () => (state, dispatch) => {
        if (dispatch) setSearch(state, dispatch, { query: "" });
        return true;
      },
      replace: (args) => (state, dispatch) => {
        const text = replacement(args);
        const { matches, current } = searchState(state);
        if (text === null || current < 0) return false;
        if (dispatch) {
          const { from, to } = matches[current];
          // insertText keeps the formatting of the replaced text. Empty text deletes it.
          const tr = text ? state.tr.insertText(text, from, to) : state.tr.delete(from, to);
          // The next match is the first one after the new text.
          dispatch(tr.setSelection(TextSelection.create(tr.doc, from + text.length)));
        }
        return true;
      },
      replaceAll: (args) => (state, dispatch) => {
        const text = replacement(args);
        const { matches } = searchState(state);
        if (text === null || !matches.length) return false;
        if (dispatch) {
          const tr = state.tr;
          for (const { from, to } of [...matches].reverse()) {
            if (text) tr.insertText(text, from, to);
            else tr.delete(from, to);
          }
          dispatch(tr);
        }
        return true;
      },
    }),
    plugins: () => [
      new Plugin<SearchState>({
        key: searchKey,
        state: {
          init: () => empty,
          apply(tr, value, _old, state) {
            const meta = tr.getMeta(searchKey) as Meta | undefined;
            if (meta && "move" in meta) {
              const { length } = value.matches;
              return { ...value, current: (value.current + meta.move + length) % length };
            }
            if (!meta && !tr.docChanged) return value;
            const query = meta?.search ?? value;
            if (!query.query) return empty;
            const matches = findMatches(state.doc, query);
            return { ...query, matches, current: after(matches, state.selection.from) };
          },
        },
        props: {
          decorations(state) {
            const found = searchState(state);
            const { matches, current } = found;
            if (!matches.length) return null;
            const known = drawn.get(found);
            if (known) return known;
            const set = DecorationSet.create(
              state.doc,
              matches.map((m, i) =>
                Decoration.inline(m.from, m.to, { class: i === current ? "kolom-match kolom-match-current" : "kolom-match" }),
              ),
            );
            drawn.set(found, set);
            return set;
          },
        },
      }),
    ],
  };
}

/** `state` with the search of `old`, for when the editor gets new content. */
export function keepSearch(old: EditorState, state: EditorState): EditorState {
  const { query, matchCase, wholeWord } = searchState(old);
  return query ? state.apply(state.tr.setMeta(searchKey, { search: { query, matchCase, wholeWord } } satisfies Meta)) : state;
}
