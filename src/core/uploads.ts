import type { Node } from "prosemirror-model";
import { Plugin, PluginKey, TextSelection, type EditorState } from "prosemirror-state";
import { Decoration, DecorationSet, type EditorView } from "prosemirror-view";
import { inertDocument } from "./inert";
import { insertBlock } from "./insert";
import { fileName, safeImageUrl } from "./safe";

export type ImageUpload = (file: File) => Promise<{ url: string; alt?: string }>;
export type FileUpload = (file: File) => Promise<{ url: string; name?: string }>;

export interface UploadOptions {
  /** Without it, only images with a web address can be added. */
  upload?: ImageUpload;
  /** Stores other files. Without it, they are left out. */
  uploadFile?: FileUpload;
  onError?(error: Error): void;
  /** Text of the placeholder. */
  label: string;
  fileLabel: string;
}

/** An unfinished upload and the place for its image. It is only in the editor, never in the HTML. */
export interface Upload {
  id: number;
  pos: number;
  isImage: boolean;
}

export const uploadsKey = new PluginKey<Upload[]>("kolom-uploads");
export const currentUploads = (state: EditorState): Upload[] => uploadsKey.getState(state) ?? [];
let lastId = 0;

/** Uploads the files and puts each image or attachment at `pos`, or where that place has moved to. */
export function uploadFiles(view: EditorView, files: Iterable<File>, pos: number, options: UploadOptions): boolean {
  const { upload, uploadFile, onError = (error: Error) => console.error(error) } = options;
  const isImage = (file: File) => !!upload && file.type.startsWith("image/");
  const chosen = [...files].filter((file) => isImage(file) || uploadFile);
  if (!view.editable || !chosen.length) return false;

  const { nodes } = view.state.schema;
  const added = chosen.map((file) => ({ id: ++lastId, pos, isImage: isImage(file) }));
  view.dispatch(view.state.tr.setMeta(uploadsKey, [...currentUploads(view.state), ...added]));
  const send = async (file: File): Promise<Node | null> => {
    const image = isImage(file) ? await upload!(file) : null;
    const other = image ? null : await uploadFile!(file);
    const url = (image ?? other)?.url;
    const src = typeof url === "string" ? safeImageUrl(url) : null;
    if (src === null) throw new Error(`The ${image ? "image" : "file"} upload returned no valid web address.`);
    return image
      ? nodes.image.create({ src, alt: String(image.alt ?? "") })
      : nodes.file.create({ href: src, name: fileName(String(other!.name ?? file.name)) || "file", size: file.size });
  };
  const results = chosen.map((file) =>
    send(file).then((node) => ({ node, error: undefined }), (error: unknown) => ({ node: null, error })));

  void (async () => {
    // One after another, so the images keep the order of the files.
    for (const [i, { id }] of added.entries()) {
      const { node, error } = await results[i];
      // Changing the document would break a word an input method is still composing.
      while (!view.isDestroyed && view.composing) await new Promise((done) => setTimeout(done, 50));
      if (view.isDestroyed) return;
      try {
        finish(view, id, node);
        if (!node) onError(error instanceof Error ? error : new Error(String(error)));
      } catch (thrown) {
        reportError(thrown); // from the app's onChange or onError. The other images must still arrive.
      }
    }
  })();
  return true;
}

/** Removes the placeholder and, if the upload worked, inserts the image or attachment there. */
function finish(view: EditorView, id: number, node: Node | null): void {
  const { state } = view;
  const uploads = currentUploads(state);
  const done = uploads.find((upload) => upload.id === id);
  if (!done) return;
  const rest = uploads.filter((upload) => upload !== done);
  if (!node) return view.dispatch(state.tr.setMeta(uploadsKey, rest));

  const { tr, selection } = state;
  const after = insertBlock(tr, done.pos, node);
  // The cursor was in the empty paragraph the image replaced. It must not end up on the image, or typing replaces it.
  if (after >= 0 && selection instanceof TextSelection && tr.mapping.mapResult(selection.head).deleted)
    tr.setSelection(TextSelection.create(tr.doc, after + 1));
  // Images meant for the same place follow this one.
  const next = rest.map((u) => ({ ...u, pos: u.pos === done.pos && after >= 0 ? after : tr.mapping.map(u.pos) }));
  view.dispatch(tr.setMeta(uploadsKey, next));
}

const hasText = (html: string) =>
  !!inertDocument(html).body.textContent!.trim();

export function uploadsPlugin(options: UploadOptions): Plugin<Upload[]> {
  return new Plugin<Upload[]>({
    key: uploadsKey,
    state: {
      init: () => [],
      apply(tr, uploads) {
        const changed = tr.getMeta(uploadsKey) as Upload[] | undefined;
        if (changed) return changed;
        return tr.docChanged && uploads.length
          ? uploads.map((upload) => ({ ...upload, pos: tr.mapping.map(upload.pos) }))
          : uploads;
      },
    },
    props: {
      decorations(state) {
        const place = ({ id, pos, isImage }: Upload) => {
          const $pos = state.doc.resolve(pos);
          return Decoration.widget(
            $pos.parent.isTextblock ? $pos.after() : pos, // below the line, where it cannot disturb typing
            () => {
              const box = document.createElement("span");
              box.className = "kolom-uploading";
              box.setAttribute("role", "status");
              box.textContent = isImage ? options.label : options.fileLabel;
              return box;
            },
            { key: `kolom-upload-${id}`, side: -1 },
          );
        };
        return DecorationSet.create(state.doc, currentUploads(state).map(place));
      },
      handlePaste(view, event) {
        const files = event.clipboardData?.files;
        if (!files?.length) return false;
        const html = event.clipboardData!.getData("text/html");
        const text = event.clipboardData!.getData("text/plain");
        const isName = [...files].some((file) => text.includes(file.name));
        // Word and Excel add a picture of the copied text. The text is what people want.
        if (hasText(html) || (!html && text.trim() && !isName)) return false;
        return uploadFiles(view, files, view.state.selection.to, options) || !html;
      },
      handleDrop(view, event, slice, moved) {
        const files = event.dataTransfer?.files;
        if (moved || view.dragging || !files?.length) return false;
        const pos = view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos ?? view.state.selection.to;
        // A file we do not use must still count as handled, or the browser leaves the page to show it.
        return uploadFiles(view, files, pos, options) || !slice.size;
      },
    },
  });
}
