import type { Editor } from "../core/editor";
import { oneLine, type MentionItem } from "../extensions/mention";
import { icons } from "./icons.generated";
import { defaultLabels } from "./labels";
import { suggestPlugin, type SuggestItem } from "./suggest";

/** Blocks that ask for something first, in the popup of their button. */
const popups = ["image", "video", "file", "embed"] as const;

interface SlashItem extends SuggestItem {
  name: string;
  /** Found by its English name too, which is often quicker to type than the translation. */
  english: string;
  args?: unknown;
  run(): boolean;
}

/** Typing "/" at the start of a word lists blocks to add. */
export function slashMenu(editor: Editor) {
  const command = (key: string, name: string, args?: unknown, end = ""): SlashItem =>
    ({ label: editor.label(key) + end, english: defaultLabels[key] + end, icon: icons[key as keyof typeof icons], name, args, run: () => editor.run(name, args) });
  const all = () => [
    command("paragraph", "setParagraph"),
    ...[1, 2, 3].map((level) => command("heading", "setHeading", level, ` ${level}`)),
    command("bulletList", "toggleBulletList"),
    command("orderedList", "toggleOrderedList"),
    command("checklist", "toggleChecklist"),
    command("blockquote", "toggleBlockquote"),
    command("details", "toggleDetails"),
    command("note", "setNote", "info"),
    command("codeBlock", "toggleCodeBlock"),
    command("table", "insertTable", { rows: 3, cols: 3, header: true }),
    command("horizontalRule", "insertHorizontalRule"),
    command("tableOfContents", "insertTableOfContents"),
    ...(popups).map((name): SlashItem =>
      ({ label: editor.label(name), english: defaultLabels[name], icon: icons[name], name, run: () => editor.openToolbarItem(name) })),
  ];
  return suggestPlugin<SlashItem>({
    char: "/",
    label: editor.label("insert"),
    empty: editor.label("findNone"),
    root: () => editor.root,
    items: (query) => {
      const q = query.toLowerCase();
      return all().filter((item) =>
        (item.label.toLowerCase().includes(q) || item.english.toLowerCase().includes(q)) &&
        (popups.includes(item.name as (typeof popups)[number]) ? editor.hasToolbarItem(item.name) : editor.can(item.name, item.args)));
    },
    pick(view, item, from, to) {
      view.dispatch(view.state.tr.delete(from, to));
      item.run();
    },
  });
}

/** Typing "@" lists what `search` finds, and inserts the chosen one as a mention. */
export function mentionMenu(editor: Editor, search: (query: string) => MentionItem[] | Promise<MentionItem[]>) {
  return suggestPlugin<MentionItem>({
    char: "@",
    label: editor.label("mention"),
    empty: editor.label("findNone"),
    root: () => editor.root,
    items: async (query) => {
      const found = await search(query);
      // Only strings reach the document, whatever the app returns.
      return (Array.isArray(found) ? found : [])
        .filter((item) => typeof item?.id === "string" && typeof item.label === "string")
        .slice(0, 50)
        .map(({ id, label }) => ({ id, label: oneLine(label) }));
    },
    pick(view, item, from, to) {
      const { schema } = view.state;
      const node = schema.nodes.mention.create({ id: item.id, label: item.label });
      view.dispatch(view.state.tr.replaceWith(from, to, [node, schema.text(" ")]).scrollIntoView());
    },
  });
}
