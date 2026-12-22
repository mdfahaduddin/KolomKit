const controls = ["button", "fieldset", "input", "object", "output", "select", "textarea"];
const named = [...controls, "embed", "form", "iframe", "img"].flatMap((tag) => [`${tag}[name]`, `${tag}[id]`]).join();

/** Deeper elements only keep their text. Real content never comes close, and it would freeze the page. */
const deepest = 100;

/**
 * Makes a parsed document safe to walk. A name or id can hide the browser's own properties: with
 * `<img name="body">`, `document.body` is that image, and a field named "nextSibling" can lead a walk through
 * a form in circles for ever. So this removes them, using the original methods until they are gone.
 */
export function disarm(document: Document): Document {
  const { removeAttribute } = Element.prototype;
  for (const element of Document.prototype.querySelectorAll.call(document, named)) {
    removeAttribute.call(element, "name");
    removeAttribute.call(element, "id");
  }
  // In here, even a "td" is not a real table cell. Formulas keep their text.
  for (const formula of document.querySelectorAll("math")) {
    for (const hidden of formula.querySelectorAll("script, style, annotation, annotation-xml")) hidden.remove();
    formula.replaceWith(formula.textContent ?? "");
  }
  for (const drawing of document.querySelectorAll("svg")) drawing.remove();
  let level = [...document.body.children];
  for (let depth = 0; depth < deepest && level.length; depth++) level = level.flatMap((element) => [...element.children]);
  for (const element of level) {
    // Text straight inside a table would be lost, so it goes in the cell around it.
    const place = element.closest(":not(table, caption, colgroup, thead, tbody, tfoot, tr)") ?? element;
    for (const hidden of place.querySelectorAll("script, style")) hidden.remove();
    place.textContent = place.textContent;
  }
  return document;
}

/** Parses HTML into a document where nothing runs or loads. */
export const inertDocument = (html: string): Document =>
  disarm(new window.DOMParser().parseFromString(html, "text/html"));
