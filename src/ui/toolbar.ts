import type { Editor } from "../core/editor";
import { el } from "./dom";
import { icons } from "./icons.generated";
import { openPopup } from "./popup";

export interface ToolbarItem {
  /** Used in the `toolbar` option and as the key for its label. */
  name: string;
  /** SVG markup. Without it, the button shows `text` or its label. */
  icon?: string;
  /** For the tooltip, for example "Mod-B". */
  shortcut?: string;
  isActive?(editor: Editor): boolean;
  isEnabled?(editor: Editor): boolean;
  /** What a plain button does. */
  run?(editor: Editor): void;
  /** Makes the button open a popup with this content instead. */
  popup?(editor: Editor, close: () => void): HTMLElement;
  /** Also works in a read-only editor. */
  readOnly?: boolean;
  /** Also works while the HTML source view is open. */
  inSourceView?: boolean;
  /** Also shows it in the default toolbar, behind this button. Otherwise it only shows where `toolbar` names it. */
  after?: string;
  /** Also shows it in the default toolbar next to selected text. */
  inSelection?: boolean;
  /** The current value, for example "Heading 2". */
  text?(editor: Editor): string;
  /** The current colour, shown as a bar under the icon. Null for none. */
  color?(editor: Editor): string | null;
}

/** "|" starts a new group. */
export const defaultToolbar =
  ("undo redo | blockType | fontFamily fontSize | bold italic underline strike textColor highlight clearFormatting | " +
    "align lineHeight direction | bulletList orderedList checklist listStyle outdent indent | link image video embed file table specialCharacters blockquote details note codeBlock horizontalRule tableOfContents | " +
    "code subscript superscript | findReplace sourceView print fullscreen shortcuts").split(" ");

/** A toolbar button for a command that takes no arguments. */
export const commandItem = (
  name: keyof typeof icons,
  command: string,
  rest: Partial<ToolbarItem> = {},
): ToolbarItem => ({
  name,
  icon: icons[name],
  isEnabled: (editor) => editor.can(command),
  run: (editor) => void editor.run(command),
  ...rest,
});

export function showShortcut(shortcut: string): string {
  if (!/Mac|iP(hone|ad)/.test(navigator.platform)) return shortcut.replace("Mod", "Ctrl").replaceAll("-", "+");
  const [, keys, key] = /^((?:(?:Mod|Alt|Shift)-)*)(.*)$/.exec(shortcut)!;
  return `${keys.includes("Alt") ? "⌥" : ""}${keys.includes("Shift") ? "⇧" : ""}${keys.includes("Mod") ? "⌘" : ""}${key}`;
}

export class Toolbar {
  readonly dom: HTMLElement;
  private readonly buttons: { item: ToolbarItem; button: HTMLButtonElement; value: HTMLElement | null; bar: HTMLElement | null }[] = [];
  private closePopup: (() => void) | null = null;
  private openItem: string | null = null;
  private readonly stop: () => void;

  constructor(
    private readonly editor: Editor, items: ToolbarItem[], names: string[],
    className = "kolom-toolbar", label = editor.label("toolbar"),
  ) {
    this.dom = el("div", { class: className, role: "toolbar", "aria-label": label });
    const addGroup = () => this.dom.appendChild(el("div", { class: "kolom-group", role: "group" }));
    let group = addGroup();
    for (const name of names) {
      if (name === "|") {
        if (group.childElementCount) group = addGroup();
        continue;
      }
      const item = items.find((i) => i.name === name);
      if (!item) throw new Error(`Unknown toolbar item "${name}"`);
      group.append(this.createButton(item));
    }
    // Keeps the text selected when a button is pressed with a mouse or finger.
    this.dom.addEventListener("mousedown", (event) => event.preventDefault());
    this.dom.addEventListener("keydown", (event) => this.onKey(event));
    this.dom.addEventListener("focusin", (event) => {
      const button = (event.target as HTMLElement).closest("button");
      if (button) this.setTabStop(button);
    });
    this.refresh();
    this.stop = editor.onTransaction(() => this.refresh());
  }

  /** Moves focus to the toolbar's current button. */
  focus(): void {
    this.dom.querySelector<HTMLElement>('button[tabindex="0"]')?.focus();
  }

  /** Whether any button works here. */
  get canUse(): boolean {
    return this.enabled().length > 0;
  }

  /** Whether one of its buttons has the focus or an open popup. */
  get isInUse(): boolean {
    return this.openItem !== null || this.dom.contains(document.activeElement);
  }

  has(name: string): boolean {
    return this.buttons.some((b) => b.item.name === name && !b.button.disabled);
  }

  /** Opens the popup of an item. False if the toolbar does not show it. */
  open(name: string): boolean {
    const found = this.buttons.find((b) => b.item.name === name);
    if (!found || found.button.disabled) return false;
    if (this.openItem !== name) this.toggle(found.item, found.button);
    return true;
  }

  destroy(): void {
    this.stop();
    this.closePopup?.();
  }

  private createButton(item: ToolbarItem): HTMLButtonElement {
    const label = this.editor.label(item.name);
    const button = el("button", {
      class: "kolom-button",
      "aria-label": label,
      title: item.shortcut ? `${label} (${showShortcut(item.shortcut)})` : label,
      tabindex: "-1",
    });
    if (item.icon) button.innerHTML = item.icon;
    const value = item.text ? button.appendChild(el("span", { class: "kolom-value" })) : null;
    if (!item.icon && !value) button.append(label);
    const bar = item.color ? button.appendChild(el("span", { class: "kolom-color" })) : null;
    if (item.popup) {
      button.setAttribute("aria-haspopup", "dialog");
      button.setAttribute("aria-expanded", "false");
      button.insertAdjacentHTML("beforeend", icons.chevron);
      button.lastElementChild!.classList.add("kolom-chevron");
    }
    button.addEventListener("click", () => {
      if (item.popup) return this.toggle(item, button);
      this.closePopup?.();
      this.editor.focus();
      item.run?.(this.editor);
    });
    this.buttons.push({ item, button, value, bar });
    return button;
  }

  private toggle(item: ToolbarItem, button: HTMLButtonElement): void {
    const wasOpen = this.openItem === item.name;
    this.closePopup?.();
    if (wasOpen) return this.editor.focus();
    this.openItem = item.name;
    button.setAttribute("aria-expanded", "true");
    this.closePopup = openPopup({
      root: this.editor.root,
      anchor: button,
      content: item.popup!(this.editor, () => this.closePopup?.()),
      label: this.editor.label(item.name),
      onClose: () => {
        this.closePopup = null;
        this.openItem = null;
        button.setAttribute("aria-expanded", "false");
      },
    });
  }

  private refresh(): void {
    const { editor } = this;
    for (const { item, button, value, bar } of this.buttons) {
      button.disabled =
        (editor.isReadOnly && !item.readOnly) || (editor.isSourceOpen && !item.inSourceView) || item.isEnabled?.(editor) === false;
      if (item.isActive) button.setAttribute("aria-pressed", String(item.isActive(editor)));
      if (bar) {
        const color = item.color!(editor);
        bar.hidden = color === null;
        bar.style.backgroundColor = color ?? "";
      }
      if (value) {
        value.textContent = item.text!(editor);
        button.setAttribute("aria-label", `${editor.label(item.name)}: ${value.textContent}`);
      }
    }
    const current = this.dom.querySelector<HTMLButtonElement>('button[tabindex="0"]');
    if (!current || current.disabled) this.setTabStop(this.enabled()[0] ?? null);
  }

  private enabled(): HTMLButtonElement[] {
    return this.buttons.map((b) => b.button).filter((b) => !b.disabled);
  }

  /** One button is reachable with Tab; arrow keys reach the rest. */
  private setTabStop(target: HTMLButtonElement | null): void {
    for (const { button } of this.buttons) button.tabIndex = button === target ? 0 : -1;
  }

  private onKey(event: KeyboardEvent): void {
    const buttons = this.enabled();
    const index = buttons.indexOf(event.target as HTMLButtonElement);
    if (index < 0) return;
    const next = {
      ArrowRight: (index + 1) % buttons.length,
      ArrowLeft: (index - 1 + buttons.length) % buttons.length,
      Home: 0,
      End: buttons.length - 1,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    buttons[next].focus();
  }
}
