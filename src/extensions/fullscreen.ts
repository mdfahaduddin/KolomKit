import { Plugin } from "prosemirror-state";
import type { Editor } from "../core/editor";
import type { Extension } from "../core/extension";
import { icons } from "../ui/icons.generated";

const className = "kolom-fullscreen";
const isFull = (editor: Editor) => editor.root.classList.contains(className);

function setFull(root: HTMLElement, on: boolean) {
  root.classList.toggle(className, on);
  // The page behind should not scroll.
  root.ownerDocument.documentElement.classList.toggle("kolom-fullscreen-page", on);
}

/** Escape anywhere in the editor leaves full screen. Popups handle their own Escape first. */
const escapePlugin = () =>
  new Plugin({
    view(view) {
      const root = view.dom.parentElement?.closest<HTMLElement>(".kolom") ?? view.dom.parentElement!;
      const onKey = (event: KeyboardEvent) => {
        if (event.key !== "Escape" || event.isComposing || !root.classList.contains(className)) return;
        event.preventDefault();
        setFull(root, false);
        view.dispatch(view.state.tr); // updates the button
      };
      root.addEventListener("keydown", onKey);
      return { destroy: () => root.removeEventListener("keydown", onKey) };
    },
  });

export function fullscreen(): Extension {
  return {
    name: "fullscreen",
    plugins: () => [escapePlugin()],
    toolbar: [
      {
        name: "fullscreen",
        icon: icons.fullscreen,
        readOnly: true,
        inSourceView: true,
        isActive: isFull,
        run(editor) {
          setFull(editor.root, !isFull(editor));
          editor.view.dispatch(editor.view.state.tr);
        },
      },
    ],
  };
}
