import type { Command } from "prosemirror-state";
import type { Editor } from "../core/editor";
import type { Extension } from "../core/extension";
import { icons } from "../ui/icons.generated";

const className = "kf-fullscreen";
const isFull = (editor: Editor) => editor.root.classList.contains(className);

function setFull(root: HTMLElement, on: boolean) {
  root.classList.toggle(className, on);
  // The page behind should not scroll.
  root.ownerDocument.documentElement.classList.toggle("kf-fullscreen-page", on);
}

/** Escape leaves full screen. */
const leave: Command = (_state, dispatch, view) => {
  const root = view?.dom.closest<HTMLElement>(".kf");
  if (!root?.classList.contains(className)) return false;
  if (dispatch) {
    setFull(root, false);
    view!.dispatch(view!.state.tr); // updates the button
  }
  return true;
};

export function fullscreen(): Extension {
  return {
    name: "fullscreen",
    keys: () => ({ Escape: leave }),
    toolbar: [
      {
        name: "fullscreen",
        icon: icons.fullscreen,
        readOnly: true,
        isActive: isFull,
        run(editor) {
          setFull(editor.root, !isFull(editor));
          editor.view.dispatch(editor.view.state.tr);
        },
      },
    ],
  };
}
