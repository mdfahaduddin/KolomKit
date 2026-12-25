import type { Editor } from "../core/editor";
import { parseHTML, serializeHTML } from "../core/html";
import { el } from "./dom";

interface Draft {
  html: string;
  /** When it was written, in ms. */
  time: number;
}

const delay = 1000;
const maxAge = 30 * 24 * 60 * 60 * 1000;

/** Keeps unsaved text in the browser's storage, and offers it when the editor opens again. */
export class Autosave {
  private readonly key: string;
  private readonly initial: string;
  /** The draft someone still has to restore or discard. */
  private offered: Draft | null = null;
  private bar: HTMLElement | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private seen: unknown;
  private failed = false;
  private readonly stop: () => void;

  constructor(
    private readonly editor: Editor, name: string,
    private readonly restore: (html: string) => void,
    private readonly onError?: (error: Error) => void,
  ) {
    this.key = `kolomkit:draft:${name}`;
    this.initial = editor.getHTML();
    const draft = this.read();
    if (draft) this.offer(draft);
    this.stop = editor.onTransaction(() => this.update());
    this.update();
    window.addEventListener("pagehide", this.flush);
    // Phones may close a page in the background without telling it.
    document.addEventListener("visibilitychange", this.onVisibility);
  }

  /** Call after every change by the user. */
  changed(): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(this.flush, delay);
  }

  clear(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.close();
    this.write(null);
  }

  destroy(): void {
    this.flush();
    this.stop();
    this.close();
    window.removeEventListener("pagehide", this.flush);
    document.removeEventListener("visibilitychange", this.onVisibility);
  }

  private readonly flush = () => {
    if (this.timer === undefined) return;
    clearTimeout(this.timer);
    this.timer = undefined;
    const html = this.editor.getHTML();
    // Back at the start there is nothing to save, but an older draft may still wait for an answer.
    this.write(html === this.initial ? this.offered : { html, time: Date.now() });
  };

  private readonly onVisibility = () => {
    if (document.visibilityState === "hidden") this.flush();
  };

  private read(): Draft | null {
    try {
      const { html, time } = JSON.parse(localStorage.getItem(this.key)!) as Draft;
      if (typeof html !== "string" || typeof time !== "number" || Date.now() - time > maxAge) return null;
      return { html: serializeHTML(parseHTML(html, this.editor.schema)), time };
    } catch {
      return null; // none, broken, or storage is blocked
    }
  }

  private write(draft: Draft | null): void {
    try {
      if (draft) localStorage.setItem(this.key, JSON.stringify(draft));
      else localStorage.removeItem(this.key);
    } catch (error) {
      if (!this.failed) this.onError?.(error as Error);
      this.failed = true;
    }
  }

  private offer(draft: Draft): void {
    const { editor } = this;
    const time = new Date(draft.time).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
    const button = (label: string, className: string, run: () => void) => {
      const made = el("button", { class: `kolom-text-button ${className}` }, editor.label(label));
      made.addEventListener("click", () => {
        run();
        editor.focus();
      });
      return made;
    };
    this.offered = draft;
    this.bar = el("div", { class: "kolom-draft", role: "status" },
      el("span", {}, editor.label("draftFound").replace("{time}", time)),
      button("draftRestore", "kolom-primary", () => {
        this.close();
        this.restore(draft.html);
      }),
      button("draftDiscard", "", () => {
        this.close();
        if (this.timer === undefined && editor.getHTML() === this.initial) this.write(null);
        else {
          this.changed();
          this.flush();
        }
      }));
    editor.view.dom.before(this.bar);
  }

  private close(): void {
    this.bar?.remove();
    this.bar = null;
    this.offered = null;
  }

  private update(): void {
    if (!this.bar) return;
    this.bar.hidden = this.editor.isReadOnly || this.editor.isSourceOpen;
    const { doc } = this.editor.view.state;
    if (doc === this.seen) return;
    this.seen = doc;
    // The app may load the saved content later.
    if (this.editor.getHTML() !== this.offered!.html) return;
    this.close();
    this.write(null);
  }
}
