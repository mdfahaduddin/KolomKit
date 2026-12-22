import type { Node } from "prosemirror-model";
import { NodeSelection, Plugin, TextSelection } from "prosemirror-state";
import type { EditorView, NodeView } from "prosemirror-view";
import { alignments } from "../core/block-attrs";
import type { Extension, ExtensionCommand } from "../core/extension";
import { addText, insertBlock } from "../core/insert";
import { allow, oneOf, safeImageUrl, safeImageWidth } from "../core/safe";
import { selectedNode } from "../core/selection";
import { imageDialog } from "../ui/media-dialogs";
import { commandItem } from "../ui/toolbar";

const clean = (text: string | null | undefined) => (text ?? "").replace(/\s+/g, " ").trim();

function readImage(img: HTMLElement, figure?: HTMLElement) {
  const src = safeImageUrl(img.getAttribute("src") ?? "");
  if (src === null) return false;
  const align = figure?.style.textAlign ?? "";
  const widths = [img.getAttribute("width"), img.style.width, figure?.style.width];
  return {
    src,
    alt: img.getAttribute("alt") ?? "",
    caption: clean(figure?.querySelector("figcaption")?.textContent),
    width: widths.map((width) => safeImageWidth(width ?? "")).find((width) => width !== null) ?? null,
    align: alignments.includes(align) ? align : null,
  };
}

/** Reads a figure that holds one image and nothing else but a caption. */
function readFigure(figure: HTMLElement) {
  const images = figure.querySelectorAll("img");
  const caption = figure.querySelector("figcaption")?.textContent;
  if (images.length !== 1 || figure.querySelector("table") || clean(figure.textContent) !== clean(caption)) return false;
  return readImage(images[0], figure);
}

/** An image with a handle on each side for resizing. */
class ImageView implements NodeView {
  readonly dom = document.createElement("figure");
  private readonly img = document.createElement("img");
  private readonly caption = document.createElement("figcaption");
  private readonly frame = document.createElement("span");

  constructor(
    private node: Node,
    private readonly view: EditorView,
    private readonly getPos: () => number | undefined,
  ) {
    this.frame.className = "kolom-image";
    this.img.draggable = false; // the figure is dragged instead
    this.frame.append(this.img, this.handle("left"), this.handle("right"));
    this.dom.append(this.frame);
    this.show(node);
  }

  update(node: Node): boolean {
    if (node.type !== this.node.type) return false;
    this.node = node;
    this.show(node);
    return true;
  }

  stopEvent(event: Event): boolean {
    return event.target instanceof Element && event.target.classList.contains("kolom-resize");
  }

  ignoreMutation(): boolean {
    return true;
  }

  private show({ attrs }: Node): void {
    if (this.img.getAttribute("src") !== attrs.src) this.img.setAttribute("src", attrs.src);
    this.img.alt = attrs.alt;
    this.setWidth(attrs.width);
    this.dom.style.textAlign = attrs.align ?? "";
    this.caption.textContent = attrs.caption;
    if (attrs.caption) this.dom.append(this.caption);
    else this.caption.remove();
  }

  /** A percentage is a share of the line, so it goes on the frame, which the image then fills. */
  private setWidth(width: string | null): void {
    const share = !!width?.endsWith("%");
    this.frame.style.width = share ? width! : "";
    if (width) this.img.setAttribute("width", share ? "100%" : width);
    else this.img.removeAttribute("width");
  }

  private handle(side: "left" | "right"): HTMLElement {
    const handle = document.createElement("span");
    handle.className = "kolom-resize";
    handle.dataset.side = side;
    handle.addEventListener("mousedown", (event) => event.preventDefault()); // or the figure is dragged
    handle.addEventListener("pointerdown", (down) => {
      if (!this.view.editable || down.button !== 0) return;
      const from = this.img.getBoundingClientRect().width;
      const most = this.dom.clientWidth;
      // A centred image grows on both sides, so its edge moves half as far.
      const by = (side === "right" ? 1 : -1) * (getComputedStyle(this.dom).textAlign === "center" ? 2 : 1);
      let width: number | null = null;
      const move = (event: PointerEvent) => {
        width = Math.round(Math.min(Math.max(from + (event.clientX - down.clientX) * by, 24), most));
        this.setWidth(String(width));
      };
      const stop = (event: PointerEvent) => {
        handle.removeEventListener("pointermove", move);
        handle.removeEventListener("pointerup", stop);
        handle.removeEventListener("pointercancel", stop);
        const pos = this.getPos();
        if (event.type === "pointerup" && width !== null && pos !== undefined && this.view.editable)
          this.view.dispatch(this.view.state.tr.setNodeAttribute(pos, "width", String(width)));
        else this.show(this.node);
      };
      handle.setPointerCapture(down.pointerId);
      handle.addEventListener("pointermove", move);
      handle.addEventListener("pointerup", stop);
      handle.addEventListener("pointercancel", stop);
    });
    return handle;
  }
}

/** Checks values from app code. Returns null if any is wrong. */
function readArgs(args: unknown): Record<string, string | null> | null {
  const result: Record<string, string | null> = {};
  for (const [name, value] of Object.entries(args ?? {})) {
    if (name === "width" && (value === null || value === "")) result.width = null;
    else if (typeof value !== "string") return null;
    else if (name === "alt") result.alt = value;
    else if (name === "caption") result.caption = clean(value);
    else if (name === "src" || name === "width") {
      result[name] = name === "src" ? safeImageUrl(value) : safeImageWidth(value);
      if (result[name] === null) return null;
    }
  }
  return Object.keys(result).length ? result : null;
}

/** Changes the selected image, or inserts one after the selection. */
const setImage: ExtensionCommand = (args) => {
  const attrs = readArgs(args);
  return (state, dispatch) => {
    if (!attrs) return false;
    const { tr, selection, schema } = state;
    const current = selectedNode(state, "image");
    if (!current && (!attrs.src || selection.$from.parent.type.spec.code)) return false;
    if (!dispatch) return true;
    if (current) {
      for (const [name, value] of Object.entries(attrs))
        if (current.attrs[name] !== value) tr.setNodeAttribute(selection.from, name, value);
    } else {
      const after = insertBlock(tr, selection.to, schema.nodes.image.create(attrs));
      if (after >= 0) tr.setSelection(TextSelection.create(tr.doc, after + 1));
    }
    dispatch(tr.scrollIntoView());
    return true;
  };
};

export function image(): Extension {
  return {
    name: "image",
    nodes: {
      image: {
        attrs: {
          src: { validate: allow((v) => typeof v === "string" && safeImageUrl(v) !== null, "image address") },
          alt: { default: "", validate: "string" },
          caption: { default: "", validate: "string" },
          width: { default: null, validate: allow((v) => v === null || (typeof v === "string" && safeImageWidth(v) === v), "image width") },
          align: { default: null, validate: oneOf(alignments, "alignment") },
        },
        group: "block",
        draggable: true,
        parseDOM: [
          { tag: "figure", getAttrs: readFigure },
          { tag: "img[src]", getAttrs: (dom) => readImage(dom) },
        ],
        toDOM: ({ attrs: { src, alt, width, caption, align } }) => [
          "figure",
          align ? { style: `text-align: ${align};` } : {},
          ["img", { src, alt, ...(width && { width }) }],
          ...(caption ? [["figcaption", caption]] : []),
        ],
      },
    },
    commands: () => ({ setImage }),
    toolbar: [
      commandItem("image", "setImage", {
        isEnabled: (editor) => editor.can("setImage", { src: "/" }),
        isActive: (editor) => !!selectedNode(editor.view.state, "image"),
        run: undefined,
        popup: imageDialog,
      }),
    ],
    plugins: () => [
      new Plugin({
        props: { nodeViews: { image: (node, view, getPos) => new ImageView(node, view, getPos) } },
        // After a paste that ends with an image or video, typing goes on below it instead of replacing it.
        appendTransaction(transactions, _before, state) {
          const { selection, tr } = state;
          if (!transactions.some((t) => t.getMeta("uiEvent") === "paste")) return null;
          if (!(selection instanceof NodeSelection) || !selection.node.isBlock || !selection.node.isLeaf) return null;
          addText(tr, selection.to);
          return tr.setSelection(TextSelection.create(tr.doc, selection.to + 1));
        },
      }),
    ],
  };
}
