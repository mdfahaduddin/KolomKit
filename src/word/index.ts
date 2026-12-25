import type { Extension } from "../core/extension";
import { fileName as cleanName } from "../core/safe";
import { icons } from "../ui/icons.generated";
import { toWord } from "./docx";

export { toWord };

/** Adds a button that saves the text as a Word document. Pass it in `extensions`. */
export function wordExport({ fileName = () => document.title }: { fileName?: () => string } = {}): Extension {
  return {
    name: "wordExport",
    toolbar: [{
      name: "saveAsWord",
      icon: icons.saveAsWord,
      after: "sourceView",
      readOnly: true,
      inSourceView: true,
      run(editor) {
        void toWord(editor.getHTML()).then((blob) => {
          const link = document.createElement("a");
          const url = URL.createObjectURL(blob);
          link.href = url;
          link.download = `${cleanName(fileName()).replace(/[\\/:*?"<>|]+/g, " ").replace(/ +/g, " ").replace(/\.docx$/i, "").trim() || "document"}.docx`;
          link.click();
          setTimeout(() => URL.revokeObjectURL(url), 60_000);
        });
      },
    }],
  };
}
