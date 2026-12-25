import { baseKeymap } from "prosemirror-commands";
import { dropCursor } from "prosemirror-dropcursor";
import { gapCursor } from "prosemirror-gapcursor";
import { keymap } from "prosemirror-keymap";
import type { Mark, Node, Schema } from "prosemirror-model";
import { EditorState, NodeSelection, Selection, TextSelection, type Plugin, type Transaction } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { defaultExtensions } from "../extensions";
import { placeholderPlugin } from "../extensions/placeholder";
import { readableColorsPlugin } from "../extensions/readable-colors";
import { defaultLabels } from "../ui/labels";
import { Autosave } from "../ui/autosave";
import { dragHandle } from "../ui/drag-handle";
import { linkDialog } from "../ui/link-dialog";
import { openPopup } from "../ui/popup";
import { icons } from "../ui/icons.generated";
import { printHTML } from "../ui/print";
import { shortcutsPanel } from "../ui/shortcuts";
import { defaultToolbar, Toolbar, type ToolbarItem } from "../ui/toolbar";
import { blend, ensureContrast, isDark, parseColor, toCSS, type RGB } from "./color";
import { combineExtensions, type Extension, type ExtensionCommand } from "./extension";
import { isEmptyDocument, modelParser, parseHTML, serializeHTML } from "./html";
import { startCursor, textSelection } from "./selection";
import {
  currentUploads, uploadFiles, uploadsKey, uploadsPlugin, type FileUpload, type ImageUpload, type UploadOptions,
} from "./uploads";
import { anyLength, countText, maxLengthPlugin, type TextStats } from "./stats";
import { statusBar } from "../ui/status-bar";
import type { MentionItem } from "../extensions/mention";
import { defaultSelectionToolbar, selectionToolbar } from "../ui/selection-toolbar";
import { mentionMenu, slashMenu } from "../ui/slash-menu";
import { keepSearch } from "../extensions/search";
import { measureBackground, watchTheme, type Theme } from "./theme";

export interface EditorOptions {
  /** The editor adds one child, `div.kolom`, to this element. */
  element: HTMLElement;
  content?: string;
  /** Added after the built-in features. */
  extensions?: Extension[];
  placeholder?: string;
  readOnly?: boolean;
  autoFocus?: boolean;
  /** A number means px. */
  minHeight?: number | string;
  /** Content scrolls past this height. A number means px. */
  maxHeight?: number | string;
  /** Button names in order, with "|" between groups, or false for no toolbar. */
  toolbar?: string[] | false;
  /**
   * A small toolbar next to selected text. On by default if there is a toolbar. False for none, or button names in
   * order, with "|" between groups.
   */
  selectionToolbar?: boolean | string[];
  /**
   * Features to switch off, by their toolbar names, such as `["table", "video"]`. They lose their button, shortcut,
   * commands and place in the "/" menu, and pasting leaves them out. Saved content that has them is kept, so the HTML source view can still add them.
   */
  disable?: string[];
  /**
   * A handle beside each block to drag it to another place, and Alt+Shift with the up and down arrows to move it. On
   * by default.
   */
  dragBlocks?: boolean;
  /**
   * Keeps unsaved text in this browser under this name, and offers it when an editor with the same name opens again.
   * Use a name of its own for each document and user, and call `clearDraft()` once the content is saved.
   */
  autosave?: string;
  /** Replaces interface text. The keys are in `defaultLabels`. */
  labels?: Record<string, string>;
  /** "auto", the default, follows the host app. */
  theme?: Theme;
  /**
   * Also shows chosen text colours that are hard to read on the background, such as black text from Word in dark
   * mode, in a readable shade. Off by default, so chosen colours show exactly as chosen. Text without its own
   * colour stays readable on highlights and cell colours either way, and the saved HTML never changes.
   */
  adaptColors?: boolean;
  /** Turns **bold**, *italic*, `code`, ~~strike~~, ... and (c) into formatting and symbols as you type, and typed web addresses into links. On by default. */
  autoFormat?: boolean;
  /** Typing "/" at the start of a word lists blocks to add. On by default. */
  slashMenu?: boolean;
  /** Typing "@" lists what this finds for the text after it, and inserts the chosen item as a mention. */
  mentions?(query: string): MentionItem[] | Promise<MentionItem[]>;
  /** Shows the number of words and characters below the text. */
  wordCount?: boolean;
  /** The most characters people can type or paste. Longer content you load is kept. */
  maxLength?: number;
  /** Called after user changes and `run()`, never on mount or from `setHTML()`. */
  onChange?(html: string): void;
  /** Stores an image file and returns its address. Without it, images can only be added by URL. */
  onImageUpload?: ImageUpload;
  /** Stores any other file, such as a PDF, and returns its address. Without it, only images can be uploaded. */
  onFileUpload?: FileUpload;
  /** Sites whose pages can be embedded, as host names such as "codepen.io". None by default. */
  embeds?: readonly string[];
  /** Failed uploads, and drafts that could not be stored. */
  onError?(error: Error): void;
}

const accent: RGB = [15, 118, 110];
const fixedThemes: Record<"light" | "dark", { surface: RGB; text: RGB }> = {
  light: { surface: [255, 255, 255], text: [24, 24, 27] },
  dark: { surface: [24, 24, 27], text: [228, 228, 231] },
};

/** The value all items share, or null. */
const same = <T>(values: T[]): T | null => (new Set(values).size === 1 ? values[0] : null);

/** HTML with each top-level block on a line of its own. */
function sourceLines(html: string): string {
  const template = document.createElement("template");
  template.innerHTML = html;
  return [...template.content.children].map((child) => child.outerHTML).join("\n");
}

const cssSize = (value: number | string | undefined) =>
  value === undefined ? "" : typeof value === "number" ? `${value}px` : value;

export class Editor {
  readonly root: HTMLElement;
  readonly view: EditorView;
  readonly schema: Schema;
  private readonly commands: Record<string, ExtensionCommand>;
  private readonly plugins: Plugin[];
  private readonly rewriters: ((tr: Transaction, view: EditorView) => Transaction)[];
  private readonly listeners = new Set<() => void>();
  private readonly themeListeners = new Set<() => void>();
  private readonly stopWatching: () => void;
  private theme: Theme;
  private adaptColors: boolean;
  private currentBackground: RGB = [255, 255, 255];
  private currentText: RGB = [0, 0, 0];
  private currentLink: RGB = accent;
  private readonly toolbar: Toolbar | null = null;
  private readonly stopSelectionToolbar: (() => void) | null = null;
  private readonly drafts: Autosave | null = null;
  private readonly stopDragHandle: (() => void) | null = null;
  private closeLinkPopup: (() => void) | null = null;
  private readonly uploads: UploadOptions;
  private placeholder: string;
  private readOnly: boolean;
  private source: HTMLTextAreaElement | null = null;

  constructor(private readonly options: EditorOptions) {
    const builtIn = defaultExtensions(options.embeds).filter((e) => options.autoFormat !== false || e.name !== "typing");
    const combined = combineExtensions([...builtIn, ...(options.extensions ?? [])], options.disable, (key) => this.label(key));
    const isOn = (name: string) => !options.disable?.includes(name);
    this.schema = combined.schema;
    this.commands = combined.commands;
    this.placeholder = options.placeholder ?? "";
    this.readOnly = options.readOnly ?? false;
    this.uploads = {
      upload: isOn("image") ? options.onImageUpload : undefined,
      onError: options.onError,
      uploadFile: isOn("file") ? options.onFileUpload : undefined,
      label: this.label("imageUploading"),
      fileLabel: this.label("fileUploading"),
    };
    this.rewriters = (options.extensions ?? []).flatMap((e) => (e.rewrite ? [(tr, view) => e.rewrite!(tr, view)] : []));
    this.plugins = [
      // Before the other keys, so that Enter and the arrows work in the lists.
      ...(options.slashMenu !== false ? [slashMenu(this)] : []),
      ...(options.mentions ? [mentionMenu(this, (query) => this.options.mentions!(query))] : []),
      uploadsPlugin(this.uploads),
      ...combined.plugins,
      keymap({
        "Mod-k": () => this.openLinkDialog(),
        // Without the button, the browser's own find runs.
        "Mod-f": () => this.toolbar?.open("findReplace") ?? false,
        "Mod-/": () => this.toolbar?.open("shortcuts") ?? false,
        "Alt-F10": () => {
          this.toolbar?.focus();
          return !!this.toolbar;
        },
      }),
      ...(options.dragBlocks !== false ? [keymap({
        "Alt-Shift-ArrowUp": () => this.run("moveBlockUp"), "Alt-Shift-ArrowDown": () => this.run("moveBlockDown"),
      })] : []),
      keymap(baseKeymap),
      dropCursor({ color: false, class: "kolom-dropcursor" }),
      gapCursor(),
      placeholderPlugin(() => this.placeholder),
      ...(options.maxLength !== undefined ? [maxLengthPlugin(options.maxLength)] : []),
      readableColorsPlugin(() => ({
        background: this.currentBackground, text: this.currentText, link: this.currentLink, chosen: this.adaptColors,
      })),
    ];

    this.root = document.createElement("div");
    this.root.className = "kolom";
    this.view = new EditorView(
      { mount: this.root.appendChild(document.createElement("div")) },
      {
        state: this.createState(options.content ?? ""),
        editable: () => !this.readOnly,
        attributes: () => ({
          class: "kolom-content",
          role: "textbox",
          "aria-multiline": "true",
          "aria-label": this.placeholder || this.label("editor"),
          "aria-readonly": String(this.readOnly),
        }),
        clipboardParser: modelParser(this.schema, combined.disabled),
        handleDoubleClickOn: (view, _pos, node, at) => {
          const name = node.type.name.replace("_block", "");
          if (!["image", "video", "file", "embed", "math"].includes(name) || !this.hasToolbarItem(name)) return false;
          // The browser may have selected a word in it, or put the cursor beside it.
          view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, at)));
          return !!this.toolbar?.open(name);
        },
        dispatchTransaction: (tr) => this.dispatch(tr),
      },
    );
    this.setSize(options.minHeight, options.maxHeight);
    if (options.wordCount) this.root.append(statusBar(this, options.maxLength));
    if (options.toolbar !== false) {
      const shortcuts: ToolbarItem = {
        name: "shortcuts",
        icon: icons.shortcuts,
        shortcut: "Mod-/",
        readOnly: true,
        inSourceView: true,
        popup: (editor) => shortcutsPanel(editor, combined.toolbar, (name) => (name === "slashMenu" || name === "dragBlocks" ? options[name] !== false : isOn(name))),
      };
      // These two do nothing until the app sets them up.
      const usual = defaultToolbar.filter((name) => (name !== "file" || options.onFileUpload) && (name !== "embed" || options.embeds?.length));
      for (const { name, after } of combined.toolbar) if (after) usual.splice(usual.indexOf(after) + 1 || usual.length, 0, name);
      this.toolbar = new Toolbar(this, [...combined.toolbar, shortcuts], (options.toolbar ?? usual).filter(isOn));
      this.root.prepend(this.toolbar.dom);
    }
    const { selectionToolbar: chosen = options.toolbar !== false } = options;
    const names = (Array.isArray(chosen) ? chosen : chosen ? [...defaultSelectionToolbar, ...combined.toolbar.filter((item) => item.inSelection).map(({ name }) => name)] : []).filter(isOn);
    if (names.some((name) => name !== "|")) this.stopSelectionToolbar = selectionToolbar(this, combined.toolbar, names);
    if (options.autosave) this.drafts = new Autosave(this, options.autosave, (html) => this.replaceContent(html), options.onError);
    if (options.dragBlocks !== false) this.stopDragHandle = dragHandle(this);
    // Changes to our own fields must not look like changes to a form around the editor.
    for (const type of ["input", "change"]) this.root.addEventListener(type, (event) => event.stopPropagation());
    // Safari types into the still-selected text when a button has focus.
    this.root.addEventListener("keydown", (event) => {
      const onButton = event.target instanceof HTMLElement && event.target.matches("button, input[type=checkbox]");
      if (onButton && event.key.length === 1 && event.key !== " " && !event.ctrlKey && !event.metaKey && !event.altKey)
        event.preventDefault();
    });
    // Without this, the browser leaves the page to show a file dropped here, and unsaved work is gone.
    for (const type of ["dragover", "drop"] as const)
      this.root.addEventListener(type, (event) => {
        if (event.defaultPrevented || !event.dataTransfer?.types.includes("Files")) return;
        event.preventDefault();
        // Dropped next to the text, for example on the toolbar.
        if (type === "drop") this.uploadFiles(event.dataTransfer.files);
      });
    options.element.append(this.root);
    this.theme = options.theme ?? "auto";
    this.adaptColors = options.adaptColors ?? false;
    this.updateTheme();
    this.stopWatching = watchTheme(this.root, () => this.updateTheme());
    if (options.autoFocus) this.focus();
  }

  getHTML(): string {
    // In the source view, the HTML being typed, cleaned as it will be when it goes back to the text.
    return serializeHTML(this.doc);
  }

  /** The document, or what the HTML in the open source view stands for. */
  private get doc(): Node {
    return this.source ? parseHTML(this.source.value, this.schema) : this.view.state.doc;
  }

  /** Whether the HTML source view is open. */
  get isSourceOpen(): boolean {
    return !!this.source;
  }

  /**
   * Shows the HTML in a text area in place of the text, or goes back. The HTML goes back through the same
   * cleaning as loaded HTML, as one undo step.
   */
  toggleSource(): void {
    const { source } = this;
    if (!source) {
      const area = document.createElement("textarea");
      area.className = "kolom-source";
      area.spellcheck = false;
      area.readOnly = this.readOnly;
      area.setAttribute("aria-label", this.label("sourceView"));
      area.value = sourceLines(this.getHTML());
      area.addEventListener("input", () => {
        this.notify(); // for the word count
        this.changed();
      });
      this.source = area;
      this.view.dom.hidden = true;
      this.view.dom.after(area);
      area.focus();
    } else {
      const html = this.getHTML();
      this.source = null;
      source.remove();
      this.view.dom.hidden = false;
      if (html !== this.getHTML()) this.replaceContent(html);
      this.view.focus();
    }
    this.notify();
  }

  /** Replaces the document as one undo step. */
  private replaceContent(html: string): void {
    const doc = parseHTML(html, this.schema);
    const tr = this.view.state.tr.replaceWith(0, this.view.state.doc.content.size, doc.content);
    this.view.dispatch(tr.setSelection(Selection.atStart(tr.doc)).setMeta(anyLength, true));
  }

  /** Forgets the draft that `autosave` keeps. Call it once the content is saved. */
  clearDraft(): void {
    this.drafts?.clear();
  }

  /** Replaces the document and clears undo history. Does not call `onChange`. */
  setHTML(html: string): void {
    const { doc, selection } = this.view.state;
    let state = this.createState(html);
    const start = state.doc.content.findDiffStart(doc.content);
    const uploads = currentUploads(this.view.state);
    const focused = this.view.hasFocus();
    if (focused || uploads.length) {
      const { size } = state.doc.content;
      const end = start === null ? null : doc.content.findDiffEnd(state.doc.content);
      const shift = size - doc.content.size;
      /** The place in the new document for a place in the old one. */
      const move = (pos: number) => {
        if (start === null || pos <= start) return Math.min(pos, size);
        return Math.min(pos >= end!.a ? Math.max(pos + shift, start) : Math.min(pos, Math.max(end!.b, start)), size);
      };
      const tr = state.tr.setMeta(uploadsKey, uploads.map((upload) => ({ ...upload, pos: move(upload.pos) })));
      const at = (pos: number) => state.doc.resolve(move(pos));
      // Someone is typing here, so keep the cursor at the same text.
      const cursor = TextSelection.between(at(selection.anchor), at(selection.head));
      if (focused && cursor instanceof TextSelection) tr.setSelection(cursor);
      state = state.apply(tr);
    }
    this.view.updateState(keepSearch(this.view.state, state));
    if (this.source) this.source.value = sourceLines(serializeHTML(state.doc));
    this.notify();
  }

  /** Whether image files can be added. */
  get canUpload(): boolean {
    return !!this.uploads.upload;
  }

  /** Uploads image files and inserts them after the selection. False if there are none or uploads are off. */
  uploadImages(files: Iterable<File>): boolean {
    return this.canUpload && this.uploadFiles([...files].filter((file) => file.type.startsWith("image/")));
  }

  /** Whether files other than images can be added. */
  get canUploadFiles(): boolean {
    return !!this.uploads.uploadFile;
  }

  /** Uploads images and other files and inserts them after the selection. False if none of them can be uploaded. */
  uploadFiles(files: Iterable<File>): boolean {
    return uploadFiles(this.view, files, this.view.state.selection.to, this.uploads);
  }

  getText(): string {
    const { doc } = this;
    return doc.textBetween(0, doc.content.size, "\n");
  }

  isEmpty(): boolean {
    return isEmptyDocument(this.doc);
  }

  focus(): void {
    this.view.focus();
  }

  /** Runs a command. Returns false if it does not apply here, and in the source view, where the text is hidden. */
  run(name: string, args?: unknown): boolean {
    const command = this.command(name)(args);
    return !this.readOnly && !this.source && command(this.view.state, this.view.dispatch, this.view);
  }

  /** Whether a command would apply, without changing anything. */
  can(name: string, args?: unknown): boolean {
    const command = this.command(name)(args);
    return !this.readOnly && !this.source && command(this.view.state);
  }

  /** Whether all selected text has a mark, or the next typed text will have it. */
  isActive(mark: string): boolean {
    return this.selectedMarks(mark).every(Boolean);
  }

  /** The value of a mark such as "fontSize" if it is the same for all selected text, otherwise null. */
  markValue(mark: string): string | null {
    return same(this.selectedMarks(mark).map((m) => (m ? String(m.attrs.value) : null)));
  }

  /** "paragraph", "heading1" to "heading6", "code_block", or null for a mixed selection. */
  blockType(): string | null {
    return same(this.selectedBlocks((n) => n.isTextblock).map((n) => n.type.name + (n.type.name === "heading" ? n.attrs.level : "")));
  }

  /** A setting such as "align" if it is the same for all selected blocks, otherwise null. */
  blockValue(name: string): unknown {
    return same(this.selectedBlocks((n) => name in n.attrs).map((n) => n.attrs[name]));
  }

  /** Whether the selection starts inside a node such as "blockquote" or "bullet_list". */
  isInside(node: string): boolean {
    const { $from } = textSelection(this.view.state);
    for (let depth = $from.depth; depth > 0; depth--) if ($from.node(depth).type.name === node) return true;
    return false;
  }

  get isReadOnly(): boolean {
    return this.readOnly;
  }

  /** Interface text for a key of `defaultLabels`, or for the name of a custom toolbar item. */
  label(key: string): string {
    return this.options.labels?.[key] ?? defaultLabels[key] ?? key;
  }

  /** Opens the link dialog at its toolbar button, or at the cursor if there is none. */
  openLinkDialog(): boolean {
    if (!this.can("setLink", { href: "#" })) return false;
    if (this.toolbar?.open("link")) return true;
    this.closeLinkPopup?.();
    const { node } = this.view.domAtPos(this.view.state.selection.from);
    this.closeLinkPopup = openPopup({
      root: this.root,
      anchor: node instanceof HTMLElement ? node : (node.parentElement ?? this.view.dom),
      content: linkDialog(this, () => this.closeLinkPopup?.()),
      label: this.label("link"),
      onClose: () => (this.closeLinkPopup = null),
    });
    return true;
  }

  setReadOnly(value: boolean): void {
    this.readOnly = value;
    if (this.source) this.source.readOnly = value;
    this.refresh();
  }

  setPlaceholder(value: string): void {
    this.placeholder = value;
    this.refresh();
  }

  /** The colour behind the text. */
  get background(): RGB {
    return this.currentBackground;
  }

  setTheme(theme: Theme): void {
    this.theme = theme;
    this.updateTheme();
  }

  /** See `adaptColors` in the options. */
  setAdaptColors(on: boolean): void {
    if (on === this.adaptColors) return;
    this.adaptColors = on;
    this.view.setProps({}); // draws the colours again
  }

  /** Calls `listener` when the colours around the text change. Returns an unsubscribe function. */
  onThemeChange(listener: () => void): () => void {
    this.themeListeners.add(listener);
    return () => this.themeListeners.delete(listener);
  }

  setSize(minHeight?: number | string, maxHeight?: number | string): void {
    this.view.dom.style.minHeight = cssSize(minHeight);
    this.view.dom.style.maxHeight = cssSize(maxHeight);
  }

  /** Opens the popup of a toolbar button, such as "image". False if the toolbar does not show it. */
  openToolbarItem(name: string): boolean {
    return !!this.toolbar?.open(name);
  }

  /** Whether the toolbar shows this button. */
  hasToolbarItem(name: string): boolean {
    return !!this.toolbar?.has(name);
  }

  /** Opens the browser's print window with only the content. People can save it as a PDF there. */
  print(): void {
    printHTML(this.getHTML(), document.title, (content) => this.options.extensions?.forEach((extension) => extension.print?.(content)));
  }

  /** The number of words and characters. */
  getStats(): TextStats {
    return countText(this.doc);
  }

  /** Calls `listener` after every change of content, selection or mode. Returns an unsubscribe function. */
  onTransaction(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  destroy(): void {
    if (this.view.isDestroyed) return;
    if (this.root.classList.contains("kolom-fullscreen")) document.documentElement.classList.remove("kolom-fullscreen-page");
    this.drafts?.destroy();
    this.stopWatching();
    this.toolbar?.destroy();
    this.stopSelectionToolbar?.();
    this.stopDragHandle?.();
    this.closeLinkPopup?.();
    this.listeners.clear();
    this.themeListeners.clear();
    this.view.destroy();
    this.root.remove();
  }

  private selectedBlocks(filter: (node: Node) => boolean): Node[] {
    const { doc, selection } = this.view.state;
    const found: Node[] = [];
    for (const { $from, $to } of selection.ranges)
      doc.nodesBetween($from.pos, $to.pos, (node) => {
        if (filter(node)) found.push(node);
      });
    return found;
  }

  /** The mark, or undefined, for each selected piece of text. Never empty. */
  private selectedMarks(name: string): (Mark | undefined)[] {
    const type = this.schema.marks[name];
    if (!type) throw new Error(`Unknown mark "${name}"`);
    const { doc, selection, storedMarks } = this.view.state;
    const found: (Mark | undefined)[] = [];
    const spaces: (Mark | undefined)[] = [];
    if (!selection.empty)
      for (const { $from, $to } of selection.ranges)
        doc.nodesBetween($from.pos, $to.pos, (node, pos, parent) => {
          if (!node.isText || !parent?.type.allowsMarkType(type)) return;
          const text = node.text!.slice(Math.max($from.pos - pos, 0), $to.pos - pos);
          // Commands skip spaces at the edge of a selection, so spaces must not decide.
          (text.trim() ? found : spaces).push(type.isInSet(node.marks));
        });
    if (!found.length) found.push(...spaces);
    return found.length ? found : [type.isInSet(storedMarks ?? selection.$from.marks())];
  }

  private updateTheme(): void {
    const { root, theme } = this;
    const fixed = theme === "auto" ? null : fixedThemes[theme];
    root.dataset.kolomTheme = theme;
    const chosen = parseColor(getComputedStyle(root).getPropertyValue("--kolom-surface"));
    const background = chosen
      ? (chosen.slice(0, 3) as RGB)
      : (fixed?.surface ?? measureBackground(root.parentElement ?? root));
    const color = parseColor(getComputedStyle(root).color);
    const text = fixed?.text ?? (color ? blend(color, background) : this.currentText);
    const ownAccent = parseColor(getComputedStyle(root).getPropertyValue("--kolom-accent"));
    const autoAccent = ensureContrast(accent, background);
    const link = ownAccent ? blend(ownAccent, background) : autoAccent;
    const look = (...colors: RGB[]) => colors.map(toCSS).join();
    const changed = look(background, text, link) !== look(this.currentBackground, this.currentText, this.currentLink);
    this.currentLink = link;
    this.currentBackground = background;
    this.currentText = text;
    root.dataset.kolomScheme = isDark(background) ? "dark" : "light";
    root.style.setProperty("--kolom-auto-surface", toCSS(background));
    root.style.setProperty("--kolom-auto-accent", toCSS(autoAccent));
    if (fixed) root.style.setProperty("--kolom-auto-text", toCSS(fixed.text));
    else root.style.removeProperty("--kolom-auto-text");
    if (!changed) return;
    this.view.setProps({}); // redraws colours adjusted for the background
    for (const listener of [...this.themeListeners]) listener();
  }

  private createState(html: string): EditorState {
    const doc = parseHTML(html, this.schema);
    return EditorState.create({ doc, selection: startCursor(doc), plugins: this.plugins });
  }

  private command(name: string): ExtensionCommand {
    if (!Object.hasOwn(this.commands, name)) throw new Error(`Unknown command "${name}"`);
    return this.commands[name];
  }

  private dispatch(tr: Transaction): void {
    for (const rewrite of this.rewriters) tr = rewrite(tr, this.view);
    const { state, transactions } = this.view.state.applyTransaction(tr);
    this.view.updateState(state);
    this.notify();
    if (transactions.some((t) => t.docChanged)) this.changed();
  }

  private changed(): void {
    this.drafts?.changed();
    this.options.onChange?.(this.getHTML());
  }

  /** Re-reads props such as `editable` and `attributes`, which depend on this object's fields. */
  private refresh(): void {
    this.view.setProps({});
    this.notify();
  }

  private notify(): void {
    for (const listener of [...this.listeners]) listener();
  }
}
