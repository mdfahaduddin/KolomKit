import { AllSelection, TextSelection } from "prosemirror-state";
import { Editor, type EditorOptions } from "../../src/core/editor";

const made: Editor[] = [];
// An editor left open can still have a timer that runs after the page of the test file is gone, which fails the run.
afterAll(() => made.splice(0).forEach((editor) => editor.destroy()));

export function make(options: Partial<EditorOptions> = {}) {
  const element = document.createElement("div");
  document.body.append(element);
  const calls: string[] = [];
  const editor = new Editor({ element, onChange: (html) => calls.push(html), ...options });
  made.push(editor);
  return { editor, element, calls };
}

export const type = (editor: Editor, text: string) =>
  editor.view.dispatch(editor.view.state.tr.insertText(text));

/** Selects the first occurrence of `text`, or puts the cursor after it. */
export function select(editor: Editor, text: string, cursor = false) {
  const { state } = editor.view;
  let from = -1;
  state.doc.descendants((node, pos) => {
    if (from < 0 && node.isText && node.text!.includes(text)) from = pos + node.text!.indexOf(text);
  });
  if (from < 0) throw new Error(`"${text}" not found`);
  const to = from + text.length;
  editor.view.dispatch(state.tr.setSelection(TextSelection.create(state.doc, cursor ? to : from, to)));
}

export function selectAll(editor: Editor) {
  const { state } = editor.view;
  editor.view.dispatch(
    state.tr.setSelection(TextSelection.between(state.doc.resolve(0), state.doc.resolve(state.doc.content.size))),
  );
}

/** Sends text through the typing handlers, so input rules run. */
export function typeKeys(editor: Editor, text: string) {
  for (const char of text) {
    const { from, to } = editor.view.state.selection;
    const deflt = () => editor.view.state.tr.insertText(char, from, to);
    if (!editor.view.someProp("handleTextInput", (f) => f(editor.view, from, to, char, deflt)))
      editor.view.dispatch(deflt());
  }
}

/** What Ctrl+A does: an AllSelection, not a TextSelection. */
export const ctrlA = (editor: Editor) =>
  editor.view.dispatch(editor.view.state.tr.setSelection(new AllSelection(editor.view.state.doc)));
