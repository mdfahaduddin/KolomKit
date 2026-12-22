import { el } from "./dom";

/**
 * Prints `html`, which must be HTML the editor wrote, with the page's own styles. A frame without scripts holds
 * it, so nothing else on the page is printed.
 */
export function printHTML(html: string, title: string): void {
  const styles = [...document.querySelectorAll("style, link[rel=stylesheet]")].map((node) => node.outerHTML).join("");
  const escapedTitle = title.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
  const frame = el("iframe", {
    class: "kolom-print-frame",
    sandbox: "allow-modals allow-same-origin",
    "aria-hidden": "true",
    tabindex: "-1",
    style: "position: fixed; width: 0; height: 0; border: 0; opacity: 0;",
  });
  frame.srcdoc = `<!doctype html><html><head><meta charset="utf-8"><title>${escapedTitle}</title><base href="${
    document.baseURI.replace(/"/g, "%22")}">${styles}</head><body><div class="kolom"><div class="kolom-content">${html}</div></div></body></html>`;
  frame.addEventListener("load", () => {
    const win = frame.contentWindow!;
    win.addEventListener("afterprint", () => frame.remove());
    // After the frame has laid out its content.
    setTimeout(() => {
      win.print();
    });
  });
  document.body.append(frame);
}
