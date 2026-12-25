import { BoundEditor } from "../core/bound-editor";
import type { Editor, EditorOptions } from "../core/editor";
import type { Theme } from "../core/theme";

export type KolomKitElementOptions = Partial<Omit<EditorOptions, "element" | "content" | "onChange">>;

// On a server there are no elements, but importing this must still work.
const Base = typeof HTMLElement === "undefined" ? (class {} as typeof HTMLElement) : HTMLElement;

/**
 * `<kolom-kit>`, for Angular, plain HTML and anything else without a component of its own. Fires "input" after each
 * change and "change" when people leave it, and takes part in a form under its `name`.
 */
export class KolomKitElement extends Base {
  static readonly formAssociated = true;
  static readonly observedAttributes = ["placeholder", "readonly", "theme", "min-height", "max-height", "adapt-colors"];

  private bound: BoundEditor | null = null;
  private html: string | null = null;
  private given: KolomKitElementOptions = {};
  private isDisabled = false;
  private atFocus = "";
  private readonly internals: ElementInternals | null = null;

  constructor() {
    super();
    this.internals = this.attachInternals?.() ?? null;
    this.addEventListener("focusin", (event) => {
      if (!this.contains(event.relatedTarget as Element | null)) this.atFocus = this.value;
    });
    this.addEventListener("focusout", (event) => {
      if (!this.contains(event.relatedTarget as Element | null) && this.value !== this.atFocus) this.dispatchEvent(new Event("change", { bubbles: true }));
    });
  }

  /** The HTML. Setting it does not fire an event. */
  get value(): string {
    return this.bound?.editor.getHTML() ?? this.html ?? this.getAttribute("value") ?? "";
  }
  set value(html: string | null | undefined) {
    this.html = html ?? "";
    this.bound?.setValue(this.html);
    this.updateForm();
  }

  /** What attributes cannot say, such as `onImageUpload`, `labels` and `extensions`. Setting it makes the editor again. */
  get options(): KolomKitElementOptions {
    return this.given;
  }
  set options(options: KolomKitElementOptions | null | undefined) {
    this.given = options ?? {};
    if (this.bound) {
      this.close();
      this.open();
    }
  }

  /** The editor, for `run()`, `clearDraft()` and the rest. Null while the element is not on the page. */
  get editor(): Editor | null {
    return this.bound?.editor ?? null;
  }

  override focus(): void {
    this.bound?.editor.focus();
  }

  connectedCallback(): void {
    // Set before this script had loaded, so it hides the property of the class.
    for (const name of ["options", "value"] as const)
      if (Object.hasOwn(this, name)) {
        const own = this[name];
        delete (this as Partial<this>)[name];
        Object.assign(this, { [name]: own });
      }
    this.open();
  }

  disconnectedCallback(): void {
    this.close();
  }

  attributeChangedCallback(name: string): void {
    const { editor } = this;
    if (!editor) return;
    if (name === "placeholder") editor.setPlaceholder(this.getAttribute(name) ?? this.given.placeholder ?? "");
    else if (name === "readonly") editor.setReadOnly(this.isReadOnly);
    else if (name === "theme") editor.setTheme(this.theme);
    else if (name === "adapt-colors") editor.setAdaptColors(this.has(name) ?? this.given.adaptColors ?? false);
    else editor.setSize(this.size("min-height") ?? this.given.minHeight, this.size("max-height") ?? this.given.maxHeight);
  }

  formResetCallback(): void {
    this.value = this.getAttribute("value");
  }
  formDisabledCallback(isDisabled: boolean): void {
    this.isDisabled = isDisabled;
    this.editor?.setReadOnly(this.isReadOnly);
  }

  private open(): void {
    const list = (name: string) => this.getAttribute(name)?.split(/[\s,]+/).filter(Boolean);
    const toolbar = this.getAttribute("toolbar");
    const maxLength = Number(this.getAttribute("max-length") ?? NaN);
    const fromAttributes: KolomKitElementOptions = {
      toolbar: toolbar === "false" ? false : list("toolbar"),
      disable: list("disable"),
      embeds: list("embeds"),
      autosave: this.getAttribute("autosave") || undefined,
      placeholder: this.getAttribute("placeholder") ?? undefined,
      autoFocus: this.has("autofocus"),
      wordCount: this.has("word-count"),
      adaptColors: this.has("adapt-colors"),
      maxLength: maxLength >= 0 ? maxLength : undefined,
      minHeight: this.size("min-height"),
      maxHeight: this.size("max-height"),
    };
    const set = Object.fromEntries(Object.entries(fromAttributes).filter(([, value]) => value !== undefined));
    this.bound = new BoundEditor({
      ...this.given,
      ...set,
      readOnly: this.isReadOnly,
      theme: this.theme,
      element: this,
      content: this.html ?? this.getAttribute("value") ?? "",
      onChange: () => {
        this.updateForm();
        this.dispatchEvent(new Event("input", { bubbles: true }));
      },
    }, () => true);
    this.updateForm();
  }

  private close(): void {
    this.html = this.value;
    this.bound?.destroy();
    this.bound = null;
  }

  /** True if the attribute is there, unless it says "false". */
  private has(name: string): true | undefined {
    return (this.hasAttribute(name) && this.getAttribute(name) !== "false") || undefined;
  }
  private get isReadOnly(): boolean {
    return this.isDisabled || (this.has("readonly") ?? this.given.readOnly ?? false);
  }
  private get theme(): Theme {
    const theme = this.getAttribute("theme");
    return theme === "light" || theme === "dark" || theme === "auto" ? theme : (this.given.theme ?? "auto");
  }
  private size(name: string): string | number | undefined {
    const size = this.getAttribute(name);
    return size && /^\d+$/.test(size) ? Number(size) : (size ?? undefined);
  }
  private updateForm(): void {
    this.internals?.setFormValue?.(this.value);
  }
}

if (typeof customElements !== "undefined" && !customElements.get("kolom-kit")) customElements.define("kolom-kit", KolomKitElement);

declare global {
  interface HTMLElementTagNameMap {
    "kolom-kit": KolomKitElement;
  }
}
