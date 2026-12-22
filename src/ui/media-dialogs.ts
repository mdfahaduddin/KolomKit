import type { Editor } from "../core/editor";
import { safeImageUrl, safeImageWidth, videoEmbedUrl } from "../core/safe";
import { selectedNode } from "../core/selection";
import { el } from "./dom";
import { errorMessage, field, form, textInput } from "./form";

/** Adds an image, or edits the selected one. */
export function imageDialog(editor: Editor, close: () => void): HTMLElement {
  const current = selectedNode(editor.view.state, "image")?.attrs;
  const src = textInput(current?.src ?? "", { inputmode: "url", "data-autofocus": "" });
  const alt = textInput(current?.alt ?? "");
  const caption = textInput(current?.caption ?? "");
  const width = textInput(current?.width ?? "");
  const error = errorMessage();

  const submit = () => {
    // "cdn.example.com/a.png" lacks its scheme, but "photo.png" and "images/a.png" are addresses on this site.
    const url = src.value.trim().replace(/^(?=[\w-]+(\.[\w-]+)+(:\d+)?\/.)/, "https://");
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
  if (editor.canUpload && !current) {
    const files = el("input", { type: "file", accept: "image/*", multiple: "", hidden: "" });
    const upload = el("button", { class: "kolom-text-button" }, editor.label("imageUpload"));
    upload.addEventListener("click", () => files.click());
    files.addEventListener("change", () => {
      const chosen = [...(files.files ?? [])];
      close();
      editor.focus();
      editor.uploadImages(chosen);
    });
    parts.unshift(upload, files);
  }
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
