import temml from "temml";
import { banglaLabels } from "../bn";
import { comments, type CommentAuthor, type Comments, type CommentThread } from "../comments";
import { Editor, type EditorOptions } from "../core/editor";
import type { Extension } from "../core/extension";
import type { MentionItem } from "../extensions/mention";
import { codeColors } from "../highlight";
import { mathFormulas } from "../math";
import { trackChanges } from "../track";
import { forPaper } from "../ui/print";
import { toWord } from "../word";

/**
 * The page inside the WebView of the Flutter package. Dart calls `receive`, and hears back through the channel
 * that the WebView adds. Frames of embedded pages can reach that channel too, so messages carry a token that only
 * this page and Dart know.
 */
interface InitOptions extends Pick<EditorOptions,
  "toolbar" | "disable" | "placeholder" | "readOnly" | "theme" | "wordCount" | "maxLength" | "adaptColors" | "embeds" | "autoFocus" | "labels"> {
  token: string;
  html: string;
  language?: string;
  colors?: Record<string, string>;
  trackChangesAuthor?: string;
  canUploadImages?: boolean;
  canUploadFiles?: boolean;
  hasMentions?: boolean;
  commentAuthor?: CommentAuthor;
  comments?: CommentThread[];
  canDeleteAllComments?: boolean;
  canPrint?: boolean;
  /** Whether the app keeps unsaved text, and what it has kept. */
  hasDraft?: boolean;
  draft?: string;
  /** In bytes. */
  maxFileSize?: number;
}
type Uploaded = { url: string; alt?: string; name?: string };
interface Call {
  id?: number;
  method: string;
  args?: any;
}

declare global {
  interface Window {
    KolomKitChannel: { postMessage(message: string): void };
    kolomKit: { receive(call: Call): void };
  }
}

let editor: Editor | null = null;
let review: Comments | null = null;
let token: string | undefined;
let lastId = 0;
const uploads = new Map<number, { resolve(result: Uploaded): void; reject(error: Error): void }>();
const lookups = new Map<number, (items: MentionItem[]) => void>();

const send = (type: string, data: object = {}) => window.KolomKitChannel.postMessage(JSON.stringify({ token, type, ...data }));

const base64 = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).replace(/^[^,]*,/, ""));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

const uploader = (isImage: boolean, maxFileSize = Infinity) => async (file: File): Promise<Uploaded> => {
  if (file.size > maxFileSize) throw new Error(`"${file.name}" is larger than ${maxFileSize} bytes.`);
  const data = await base64(file);
  return new Promise((resolve, reject) => {
    const id = ++lastId;
    uploads.set(id, { resolve, reject });
    send("upload", { id, isImage, name: file.name, mimeType: file.type, data });
  });
};

/** So that saving does not remove what the app has not switched on. */
const keepOnly = ({ name, marks }: Extension): Extension => ({ name, marks });

/** The app keeps drafts, because the storage of a WebView can be missing or shared. */
function keepDraftsInApp(draft: string | null): void {
  const store = (value: string | null) => {
    draft = value;
    send("draft", { value });
  };
  Object.defineProperty(window, "localStorage", {
    configurable: true,
    value: { getItem: () => draft, setItem: (_key: string, value: string) => store(value), removeItem: () => store(null) },
  });
}

/** A page of its own for the print window of the device: always light, and without scripts. */
function pageToPrint(html: string, extensions: Extension[]): string {
  const content = forPaper(html, (copy) => extensions.forEach((extension) => extension.print?.(copy)));
  const policy = "default-src 'none'; style-src 'unsafe-inline'; img-src https: http: data:; font-src data:";
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${policy}"><meta name="viewport" content="width=device-width, initial-scale=1"><style>${
    document.querySelector("style")!.textContent}
body { margin: 0; }
.kolom.kolom { border: 0; }
.kolom.kolom > .kolom-content { padding: 0; }</style></head><body><div class="kolom" data-kolom-scheme="light"><div class="kolom-content">${content}</div></div></body></html>`;
}

function matchPage({ root }: Editor): void {
  document.body.style.backgroundColor = getComputedStyle(root).backgroundColor;
}

const current = () => {
  if (!editor) throw new Error("The editor has not been started.");
  return editor;
};

const content = () => ({ html: current().getHTML(), isEmpty: current().isEmpty() });

const methods: Record<string, (args: any) => unknown> = {
  init({ token: given, html, language, colors = {}, trackChangesAuthor, canUploadImages, canUploadFiles, hasMentions, maxFileSize, labels,
    commentAuthor, comments: threads = [], canDeleteAllComments, canPrint, hasDraft, draft, ...rest }: InitOptions) {
    if (editor) return;
    token = given;
    for (const [name, value] of Object.entries(colors)) document.documentElement.style.setProperty(`--kolom-${name}`, value);
    review = comments({
      user: commentAuthor ?? { id: "", name: "" },
      threads,
      onChange: (all, change) => send("comments", { threads: all, change }),
      ...(canDeleteAllComments && { canDelete: () => true }),
    });
    const changes = trackChanges({ author: trackChangesAuthor ?? "" });
    const extensions = [
      codeColors(),
      mathFormulas((latex, element, displayMode) => temml.render(latex, element, { displayMode })),
      commentAuthor ? review : keepOnly(review),
      trackChangesAuthor ? changes : keepOnly(changes),
    ];
    if (hasDraft) keepDraftsInApp(draft ?? null);
    editor = new Editor({
      ...rest,
      autosave: hasDraft ? "app" : undefined,
      // The editor fills the WebView already.
      disable: ["fullscreen", ...(canPrint ? [] : ["print"]), ...(rest.disable ?? [])],
      element: document.body,
      content: html,
      minHeight: 0,
      labels: { ...(language === "bn" && banglaLabels), ...labels },
      extensions,
      onImageUpload: canUploadImages ? uploader(true, maxFileSize) : undefined,
      onFileUpload: canUploadFiles ? uploader(false, maxFileSize) : undefined,
      mentions: hasMentions
        ? (query) => new Promise((resolve) => {
            const id = ++lastId;
            lookups.set(id, resolve);
            send("mentions", { id, query });
          })
        : undefined,
      onChange: () => send("change", content()),
      onError: (error) => send("error", { message: error.message }),
    });
    editor.print = () => send("print", { html: pageToPrint(current().getHTML(), extensions) });
    editor.root.classList.toggle("kolom-usual", !rest.toolbar);
    matchPage(editor);
    send("started", content());
  },
  uploaded({ id, error, ...result }: { id: number; error?: string } & Uploaded) {
    if (error === undefined) uploads.get(id)?.resolve(result);
    else uploads.get(id)?.reject(new Error(error));
    uploads.delete(id);
  },
  mentioned({ id, items }: { id: number; items: MentionItem[] }) {
    lookups.get(id)?.(items);
    lookups.delete(id);
  },
  getHtml: () => current().getHTML(),
  getText: () => current().getText(),
  getWord: async () => base64(await toWord(current().getHTML())),
  /** Returns the HTML as the editor has cleaned it. */
  setHtml({ html }) {
    current().setHTML(html);
    return content();
  },
  setComments({ comments }: { comments: CommentThread[] }) {
    review?.setThreads(comments);
  },
  clearDraft: () => current().clearDraft(),
  print: () => current().print(),
  run: ({ name, args }) => current().run(name, args),
  focus: () => current().focus(),
  blur: () => (document.activeElement as HTMLElement | null)?.blur(),
  setReadOnly: ({ readOnly }) => current().setReadOnly(readOnly),
  setPlaceholder: ({ placeholder }) => current().setPlaceholder(placeholder),
  setTheme({ theme }) {
    current().setTheme(theme);
    matchPage(current());
  },
};

window.kolomKit = {
  receive({ id, method, args = {} }) {
    void (async () => {
      try {
        if (!Object.hasOwn(methods, method)) throw new Error(`There is no "${method}".`);
        const value = (await methods[method](args)) ?? null;
        if (id !== undefined) send("result", { id, value });
      } catch (error) {
        const { message } = error as Error;
        send(id === undefined ? "error" : "result", id === undefined ? { message } : { id, error: message });
      }
    })();
  },
};

// The page has nowhere to go: the app opens links.
document.addEventListener("click", (event) => {
  const link = (event.target as Element).closest?.<HTMLAnchorElement>("a[href]");
  if (!link || link.isContentEditable) return;
  event.preventDefault();
  send("link", { url: link.href });
}, true);

send("ready");
