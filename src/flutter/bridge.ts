import { banglaLabels } from "../bn";
import { Editor, type EditorOptions } from "../core/editor";
import type { MentionItem } from "../extensions/mention";
import { codeColors } from "../highlight";
import { trackChanges } from "../track";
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

function matchPage({ root }: Editor): void {
  document.body.style.backgroundColor = getComputedStyle(root).backgroundColor;
}

const current = () => {
  if (!editor) throw new Error("The editor has not been started.");
  return editor;
};

const content = () => ({ html: current().getHTML(), isEmpty: current().isEmpty() });

const methods: Record<string, (args: any) => unknown> = {
  init({ token: given, html, language, colors = {}, trackChangesAuthor, canUploadImages, canUploadFiles, hasMentions, maxFileSize, labels, ...rest }: InitOptions) {
    if (editor) return;
    token = given;
    for (const [name, value] of Object.entries(colors)) document.documentElement.style.setProperty(`--kolom-${name}`, value);
    editor = new Editor({
      ...rest,
      // A WebView neither prints nor saves files, and the editor fills it already.
      disable: ["print", "fullscreen", ...(rest.disable ?? [])],
      element: document.body,
      content: html,
      minHeight: 0,
      labels: { ...(language === "bn" && banglaLabels), ...labels },
      extensions: [codeColors(), ...(trackChangesAuthor ? [trackChanges({ author: trackChangesAuthor })] : [])],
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
