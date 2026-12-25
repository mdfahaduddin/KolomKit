/** A small reader for code: enough to colour it, without understanding it. */

export type TokenType = "comment" | "string" | "number" | "keyword" | "name";

export interface Token {
  from: number;
  to: number;
  type: TokenType;
}

interface Language {
  label: string;
  /** Other names people write for it. */
  also?: string[];
  keywords?: string;
  /** Case does not matter in keywords. */
  anyCase?: boolean;
  comments?: string[];
  strings?: string[];
}

// Parts of patterns. Each can only match in one way, so that no text makes them slow.
const lineComment = "\\/\\/[^\\n]*";
const blockComment = "\\/\\*[\\s\\S]*?(?:\\*\\/|$)";
const hashComment = "#[^\\n]*";
const quoted = (sign: string) => `${sign}(?:[^${sign}\\\\\\n]|\\\\[\\s\\S])*${sign}?`;
const both = [quoted('"'), quoted("'")];
const template = "`(?:[^`\\\\]|\\\\[\\s\\S])*`?";
const c = [lineComment, blockComment];

const js = "as async await break case catch class const continue debugger default delete do else export extends false finally for from function get if import in instanceof let new null of return set static super switch this throw true try typeof undefined var void while with yield";

export const languages: Record<string, Language> = {
  bash: { label: "Bash", also: ["sh", "shell"], comments: [hashComment], strings: both, keywords: "case do done echo elif else esac exit export fi for function if in local return set then until while" },
  c: { label: "C", also: ["h"], comments: c, strings: both, keywords: "auto break case char const continue default do double else enum extern float for goto if int long register return short signed sizeof static struct switch typedef union unsigned void volatile while" },
  cpp: { label: "C++", also: ["c++", "cc"], comments: c, strings: both, keywords: "auto bool break case catch char class const constexpr continue default delete do double else enum explicit export extern false float for friend if inline int long namespace new nullptr operator override private protected public return short signed sizeof static struct switch template this throw true try typedef typename union unsigned using virtual void while" },
  csharp: { label: "C#", also: ["cs", "c#"], comments: c, strings: ['\\$?@\\$?"(?:[^"]|"")*"?', '\\$"(?:[^"\\\\\\n]|\\\\[\\s\\S])*"?', ...both], keywords: "abstract as async await base bool break byte case catch char class const continue decimal default delegate do double else enum event explicit extern false finally float for foreach get if implicit in init int interface internal is lock long namespace new null object operator out override params private protected public readonly record ref required return sealed set short static string struct switch this throw true try typeof uint ulong using var virtual void when where while yield" },
  css: { label: "CSS", also: ["scss", "less"] },
  go: { label: "Go", also: ["golang"], comments: c, strings: [...both, "`[^`]*`?"], keywords: "break case chan const continue default defer else error fallthrough false for func go goto if import int interface map nil package range return select string struct switch true type var" },
  html: { label: "HTML", also: ["xml", "svg"] },
  java: { label: "Java", comments: c, strings: both, keywords: "abstract boolean break byte case catch char class const continue default do double else enum extends false final finally float for if implements import instanceof int interface long native new null package private protected public record return short static super switch synchronized this throw throws transient true try var void volatile while" },
  javascript: { label: "JavaScript", also: ["js", "jsx", "mjs"], comments: c, strings: [...both, template], keywords: js },
  json: { label: "JSON", strings: [quoted('"')], comments: c, keywords: "true false null" },
  php: { label: "PHP", comments: [...c, hashComment], strings: both, keywords: "abstract array as break case catch class const continue default do echo else elseif extends false final finally fn for foreach function if implements include instanceof interface match namespace new null private protected public readonly require return static switch this throw trait true try use var while yield" },
  python: { label: "Python", also: ["py"], comments: [hashComment], strings: ['"""[\\s\\S]*?(?:"""|$)', "'''[\\s\\S]*?(?:'''|$)", ...both], keywords: "and as assert async await break class continue def del elif else except False finally for from global if import in is lambda None nonlocal not or pass raise return True try while with yield" },
  rust: { label: "Rust", also: ["rs"], comments: c, strings: [quoted('"')], keywords: "as async await break const continue crate dyn else enum extern false fn for if impl in let loop match mod move mut pub ref return self Self static struct super trait true type unsafe use where while" },
  sql: { label: "SQL", also: ["tsql", "mssql", "mysql", "postgresql"], anyCase: true, comments: ["--[^\\n]*", blockComment], strings: ["'(?:[^']|'')*'?"], keywords: "add all alter and as asc begin between by case cast column commit constraint create cross cte database declare default delete desc distinct drop else end exec exists foreign from full function go group having if in index inner insert into is join key left like limit merge not null offset on or order outer over partition primary procedure references return right rollback row_number select set table then top transaction trigger truncate union unique update values view when where while with" },
  typescript: { label: "TypeScript", also: ["ts", "tsx"], comments: c, strings: [...both, template], keywords: `${js} abstract any boolean declare enum implements interface keyof namespace never number private protected public readonly satisfies string type unknown` },
};

const names = new Map<string, string>();
for (const [id, { also }] of Object.entries(languages)) for (const name of [id, ...(also ?? [])]) names.set(name, id);

/** The id of a language, for example "javascript" for "JS". Undefined if it is not known. */
export const languageId = (name: string): string | undefined => names.get(name.toLowerCase());

const patterns = new Map<string, RegExp>();
const word = "[\\p{L}_$][\\p{L}\\p{N}_$]*";
const number = "\\d[\\w.]*";

function pattern(id: string): RegExp {
  const known = patterns.get(id);
  if (known) return known;
  const group = (name: string, options: string[] | undefined) => (options?.length ? `(?<${name}>${options.join("|")})|` : "");
  const { comments, strings } = languages[id];
  const made = new RegExp(`${group("comment", comments)}${group("string", strings)}(?<word>${word})|(?<number>${number})`, "gu");
  patterns.set(id, made);
  return made;
}

/** The first character at or after `at` that is not a space. */
function nextSign(code: string, at: number): string {
  while (code[at] === " " || code[at] === "\t") at++;
  return code[at] ?? "";
}

function general(code: string, id: string): Token[] {
  const { keywords = "", anyCase } = languages[id];
  const known = new Set(keywords.split(" "));
  const tokens: Token[] = [];
  for (const { index: from, 0: text, groups } of code.matchAll(pattern(id))) {
    const to = from + text.length;
    let type: TokenType | null = null;
    if (groups!.comment !== undefined) type = "comment";
    else if (groups!.string !== undefined) type = id === "json" && nextSign(code, to) === ":" ? "name" : "string";
    else if (groups!.number !== undefined) type = "number";
    else if (known.has(anyCase ? text.toLowerCase() : text)) type = "keyword";
    else if (code[to] === "(") type = "name";
    if (type) tokens.push({ from, to, type });
  }
  return tokens;
}

function html(code: string): Token[] {
  const tokens: Token[] = [];
  let inTag = false;
  for (const match of code.matchAll(/<!--[\s\S]*?(?:-->|$)|<\/?[\w:!-]+|\/?>|"[^"]*"?|'[^']*'?|[\w:@.-]+/g)) {
    const text = match[0];
    const [from, to] = [match.index, match.index + text.length];
    if (text.startsWith("<!--")) tokens.push({ from, to, type: "comment" });
    else if (text[0] === "<") {
      inTag = true;
      tokens.push({ from, to, type: "name" });
    } else if (inTag) {
      const end = text.endsWith(">") && /^\/?>$/.test(text);
      tokens.push({ from, to, type: end ? "name" : /^["']/.test(text) ? "string" : "keyword" });
      if (end) inTag = false;
    }
  }
  return tokens;
}

function css(code: string): Token[] {
  const tokens: Token[] = [];
  let depth = 0;
  for (const match of code.matchAll(/\/\*[\s\S]*?(?:\*\/|$)|"(?:[^"\\\n]|\\[\s\S])*"?|'(?:[^'\\\n]|\\[\s\S])*'?|[{}]|#[\w-]+|\d[\w.%]*|@?[\w-]+/g)) {
    const text = match[0];
    const [from, to] = [match.index, match.index + text.length];
    let type: TokenType | null = null;
    if (text === "{") depth++;
    else if (text === "}") depth = Math.max(0, depth - 1);
    else if (text.startsWith("/*")) type = "comment";
    else if (/^["']/.test(text)) type = "string";
    else if (text[0] === "@") type = "keyword";
    else if (/^\d/.test(text) || (text[0] === "#" && depth)) type = "number";
    else if (depth && nextSign(code, to) === ":") type = "keyword";
    if (type) tokens.push({ from, to, type });
  }
  return tokens;
}

/** The coloured pieces of `code`, in order. None for a language that is not known. */
export function tokenize(code: string, language: string): Token[] {
  const id = languageId(language);
  if (!id) return [];
  return id === "html" ? html(code) : id === "css" ? css(code) : general(code, id);
}
