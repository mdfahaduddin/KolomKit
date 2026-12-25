import type { Editor } from "../core/editor";
import { inertDocument } from "../core/inert";
import { embedUrl, safeImageUrl, safeImageWidth, videoEmbedUrl } from "../core/safe";
import { selectedNode } from "../core/selection";
import { el } from "./dom";
import { errorMessage, field, form, textInput } from "./form";

/** A button that lets people choose files from their device. */
function chooser(editor: Editor, close: () => void, accept: Record<string, string>, use: (files: File[]) => void): HTMLElement[] {
  const files = el("input", { type: "file", multiple: "", hidden: "", ...accept });
  const upload = el("button", { class: "kolom-text-button" }, editor.label("imageUpload"));
  upload.addEventListener("click", () => files.click());
  files.addEventListener("change", () => {
    const chosen = [...(files.files ?? [])];
    close();
    editor.focus();
    use(chosen);
  });
  return [upload, files];
}

/** "cdn.example.com/a.png" lacks its scheme, but "photo.png" and "images/a.png" are addresses on this site. */
const withScheme = (url: string) => url.trim().replace(/^(?=[\w-]+(\.[\w-]+)+(:\d+)?\/.)/, "https://");

/** Adds an image, or edits the selected one. */
export function imageDialog(editor: Editor, close: () => void): HTMLElement {
  const current = selectedNode(editor.view.state, "image")?.attrs;
  const src = textInput(current?.src ?? "", { inputmode: "url", "data-autofocus": "" });
  const alt = textInput(current?.alt ?? "");
  const caption = textInput(current?.caption ?? "");
  const width = textInput(current?.width ?? "");
  const error = errorMessage();

  const submit = () => {
    const url = withScheme(src.value);
    if (safeImageUrl(url) === null) return error.show(src, editor.label("imageError"));
    if (width.value.trim() && safeImageWidth(width.value) === null)
      return error.show(width, editor.label("imageWidthError"));
    close();
    editor.focus();
    editor.run("setImage", { src: url, alt: alt.value.trim(), caption: caption.value, width: width.value.trim() });
  };

  const parts: HTMLElement[] = [
    field(editor, "imageUrl", src),
    field(editor, "imageAlt", alt),
    field(editor, "imageCaption", caption),
    field(editor, "imageWidth", width),
    error.box,
  ];
  if (editor.canUpload && !current) parts.unshift(...chooser(editor, close, { accept: "image/*" }, (files) => editor.uploadImages(files)));
  return form(editor, submit, parts);
}

/** Adds a video, or changes the selected one. */
export function videoDialog(editor: Editor, close: () => void): HTMLElement {
  const current = selectedNode(editor.view.state, "video")?.attrs;
  const url = textInput(current?.src ?? "", { inputmode: "url", "data-autofocus": "" });
  const error = errorMessage();
  const submit = () => {
    if (videoEmbedUrl(url.value) === null) return error.show(url, editor.label("videoError"));
    close();
    editor.focus();
    editor.run("insertVideo", { url: url.value });
  };
  return form(editor, submit, [field(editor, "videoUrl", url), error.box]);
}

/** Attaches a file, or changes the selected one. */
export function fileDialog(editor: Editor, close: () => void): HTMLElement {
  const current = selectedNode(editor.view.state, "file")?.attrs;
  const url = textInput(current?.href ?? "", { inputmode: "url", "data-autofocus": "" });
  const name = textInput(current?.name ?? "");
  const error = errorMessage();
  const submit = () => {
    const href = withScheme(url.value);
    if (safeImageUrl(href) === null) return error.show(url, editor.label("fileError"));
    close();
    editor.focus();
    const last = href.split(/[?#]/)[0].split("/").pop();
    editor.run("setFile", { href, name: name.value.trim() || last || href, size: href === current?.href ? current.size : null });
  };
  const parts = [field(editor, "fileUrl", url), field(editor, "fileName", name), error.box];
  if (editor.canUploadFiles && !current) parts.unshift(...chooser(editor, close, {}, (files) => editor.uploadFiles(files)));
  return form(editor, submit, parts);
}

/** Embeds a page from an allowed site, or changes the selected one. */
export function embedDialog(editor: Editor, close: () => void, hosts: readonly string[]): HTMLElement {
  const current = selectedNode(editor.view.state, "embed")?.attrs;
  const input = textInput(current?.src ?? "", { "data-autofocus": "" });
  const error = errorMessage();
  const submit = () => {
    const frame = input.value.includes("<") ? inertDocument(input.value).querySelector("iframe") : null;
    const url = frame?.getAttribute("src") ?? input.value;
    if (embedUrl(url, hosts) === null) return error.show(input, `${editor.label("embedError")} ${hosts.join(", ")}`);
    close();
    editor.focus();
    editor.run("insertEmbed", { url, height: frame?.getAttribute("height") ?? current?.height });
  };
  return form(editor, submit, [field(editor, "embedUrl", input), error.box]);
}
