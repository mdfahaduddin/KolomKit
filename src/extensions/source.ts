import type { Extension } from "../core/extension";
import { icons } from "../ui/icons.generated";

/** A button that shows the HTML. See `Editor.toggleSource`. */
export function source(): Extension {
  return {
    name: "source",
    toolbar: [
      {
        name: "sourceView",
        icon: icons.sourceView,
        readOnly: true,
        inSourceView: true,
        isActive: (editor) => editor.isSourceOpen,
        run: (editor) => editor.toggleSource(),
      },
    ],
  };
}
