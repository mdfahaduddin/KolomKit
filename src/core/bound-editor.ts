import { Editor, type EditorOptions } from "./editor";
import { parseHTML, serializeHTML } from "./html";
import { ValueSync } from "./value-sync";

/**
 * An editor whose content an app keeps in its own state and passes back. Used by the React and Vue components and
 * the `<kolom-kit>` element.
 */
export class BoundEditor {
  readonly editor: Editor;
  private readonly sync = new ValueSync();
  /** A value from the app that arrived while an input method was composing. */
  private waiting: string | null = null;
  private timer: ReturnType<typeof setInterval> | undefined;

  /** `isControlled` tells whether the app passes back what `onChange` gives it. */
  constructor(options: EditorOptions, isControlled: () => boolean) {
    this.editor = new Editor({
      ...options,
      onChange: (html) => {
        // The app has already replaced this content, so reporting it would undo the app's change.
        if (this.waiting !== null) return;
        if (isControlled()) this.sync.sent(html);
        options.onChange?.(html);
      },
    });
  }

  /** Takes a value from the app, unless it is only what the editor sent before. */
  setValue(value: string): void {
    const { editor } = this;
    this.stopWaiting();
    const normalise = (html: string) => serializeHTML(parseHTML(html, editor.schema));
    if (!this.sync.shouldReplace(value, normalise) || normalise(value) === editor.getHTML()) return;
    if (!editor.view.composing) return editor.setHTML(value);
    this.waiting = value;
    this.timer = setInterval(() => {
      if (!editor.view.isDestroyed && editor.view.composing) return;
      this.stopWaiting();
      if (!editor.view.isDestroyed) editor.setHTML(value);
    }, 30);
  }

  private stopWaiting(): void {
    clearInterval(this.timer);
    this.waiting = null;
  }

  destroy(): void {
    this.stopWaiting();
    this.editor.destroy();
  }
}
