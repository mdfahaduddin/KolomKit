import type { Editor } from "../core/editor";
import { oneLine, type MentionItem } from "../extensions/mention";
import { icons } from "./icons.generated";
import { suggestPlugin, type SuggestItem } from "./suggest";

interface SlashItem extends SuggestItem {
  name: string;
  args?: unknown;
  run(): boolean;
}

/** Typing "/" at the start of a word lists blocks to add. */
export function slashMenu(editor: Editor) {
  const command = (label: string, icon: string | undefined, name: string, args?: unknown): SlashItem =>
    ({ label, icon, name, args, run: () => editor.run(name, args) });
  const all = () => [
    command(editor.label("paragraph"), undefined, "setParagraph"),
    ...[1, 2, 3].map((level) => command(`${editor.label("heading")} ${level}`, undefined, "setHeading", level)),
    command(editor.label("bulletList"), icons.bulletList, "toggleBulletList"),
    command(editor.label("orderedList"), icons.orderedList, "toggleOrderedList"),
    command(editor.label("checklist"), icons.checklist, "toggleChecklist"),
    command(editor.label("blockquote"), icons.blockquote, "toggleBlockquote"),
    command(editor.label("codeBlock"), icons.codeBlock, "toggleCodeBlock"),
    command(editor.label("table"), icons.table, "insertTable", { rows: 3, cols: 3, header: true }),
    command(editor.label("horizontalRule"), icons.horizontalRule, "insertHorizontalRule"),
    ...(["image", "video"] as const).map((name): SlashItem =>
      ({ label: editor.label(name), icon: icons[name], name, run: () => editor.openToolbarItem(name) })),
  ];
  return suggestPlugin<SlashItem>({
    char: "/",
    label: editor.label("insert"),
    empty: editor.label("findNone"),
    root: () => editor.root,
    items: (query) => {
      const q = query.toLowerCase();
      return all().filter((item) =>
        item.label.toLowerCase().includes(q) &&
        (item.name === "image" || item.name === "video" ? editor.hasToolbarItem(item.name) : editor.can(item.name, item.args)));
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
