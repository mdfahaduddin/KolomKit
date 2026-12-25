import { parseColor, blend, type RGB } from "../core/color";
import { inertDocument } from "../core/inert";
import { banglaLetters } from "../core/list-style";
import { safeImageUrl, safeLinkUrl } from "../core/safe";
import { zip } from "./zip";

/** Word measures in twips. There are 15 in a CSS pixel. */
const twips = (px: number) => Math.round(px * 15);
/** The text of an A4 page with margins of 2.54 cm. */
const pageWidth = 9026;
const imageLimit = 15_000;

/** Text for XML, without the characters that XML cannot have. */
const escape = (text: string) =>
  text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, "")
    .replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

function hex(css: string): string | null {
  const color = css ? parseColor(css) : null;
  const white: RGB = [255, 255, 255];
  return color && blend(color, white).map((v) => Math.round(v).toString(16).padStart(2, "0")).join("").toUpperCase();
}

interface Style {
  bold?: boolean; italic?: boolean; underline?: boolean; strike?: boolean; code?: boolean; link?: boolean; rtl?: boolean;
  align?: "subscript" | "superscript"; color?: string | null; shade?: string | null; font?: string; size?: number;
}
interface Place {
  /** Twips from the start of the text. */
  left: number;
  width: number;
  depth: number;
  shade?: string;
  /** The colour of a line at the start of each paragraph. */
  line?: string;
  bold?: boolean;
}
interface Paragraph { style?: string; number?: string; sign?: string; align?: string; from?: Element; before?: string; border?: string }
interface Picture { data: Uint8Array; type: string; width: number; height: number }

const blockTags = new Set(("address article aside blockquote center details dialog dd div dl dt fieldset figcaption figure footer form h1 h2 h3 h4 h5 h6 " +
  "header hr li main nav ol p pre section summary table ul iframe img").split(" "));
const hidden = new Set(["script", "style", "template", "title", "noscript", "colgroup", "input", "textarea", "select", "button"]);
const nameOf = (node: Node) => (node as Element).localName ?? "";
const isBlock = (node: Node): boolean =>
  node.nodeType === 1 && (blockTags.has(nameOf(node)) || (!hidden.has(nameOf(node)) && [...node.childNodes].some(isBlock)));

const formats: Record<string, string> = {
  "lower-alpha": "lowerLetter", "upper-alpha": "upperLetter", "lower-roman": "lowerRoman", "upper-roman": "upperRoman",
};
const bullets: Record<string, string> = { disc: "•", circle: "○", square: "▪" };
const noteColors: Record<string, [line: string, shade: string]> = {
  info: ["2563EB", "EAF0FD"], success: ["16A34A", "E9F6EE"], warning: ["D97706", "FBF2E7"], danger: ["DC2626", "FCEBEB"],
};
const banglaDigits = (n: number) => String(n).replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[Number(d)]);

const size = (css: string, normal: number): number | undefined => {
  const [, number, unit] = /^([\d.]+)(px|pt|em|rem|%)$/.exec(css) ?? [];
  if (!unit) return undefined;
  const n = Number(number);
  return unit === "pt" ? n : unit === "px" ? n * 0.75 : n * normal * (unit === "%" ? 0.01 : 1);
};

class Writer {
  readonly links: string[] = [];
  readonly media: Picture[] = [];
  readonly lists: string[] = [];
  private readonly bookmarks = new Map<string, number>();

  constructor(private readonly pictures: Map<string, Picture | null>, root: Element) {
    root.querySelectorAll("[id]").forEach(({ id }, i) => this.bookmarks.set(id, i + 1));
  }

  private address(href: string): string | null {
    const safe = safeLinkUrl(href);
    if (safe === null) return null;
    try {
      return new URL(safe, document.baseURI).href;
    } catch {
      return null;
    }
  }

  private text(text: string, style: Style): string {
    if (!text) return "";
    const { code } = style;
    const font = code ? "Consolas" : style.font;
    const color = style.link && !style.color ? "0F766E" : style.color;
    // The elements must be in this order. "Cs" and "cs" are for scripts such as Bangla and Arabic.
    const properties = [
      font && `<w:rFonts w:ascii="${escape(font)}" w:hAnsi="${escape(font)}" w:cs="${escape(font)}"/>`,
      style.bold && "<w:b/><w:bCs/>",
      style.italic && "<w:i/><w:iCs/>",
      style.strike && "<w:strike/>",
      color && `<w:color w:val="${color}"/>`,
      style.size && `<w:sz w:val="${Math.max(2, Math.round(style.size * 2))}"/><w:szCs w:val="${Math.max(2, Math.round(style.size * 2))}"/>`,
      (style.underline || style.link) && '<w:u w:val="single"/>',
      (style.shade || code) && `<w:shd w:val="clear" w:color="auto" w:fill="${style.shade ?? "F1F1F1"}"/>`,
      style.align && `<w:vertAlign w:val="${style.align}"/>`,
      style.rtl && "<w:rtl/>",
    ].filter(Boolean).join("");
    const parts = text.split(/(\n|\t)/).map((part) =>
      part === "\n" ? "<w:br/>" : part === "\t" ? "<w:tab/>" : part && `<w:t xml:space="preserve">${escape(part)}</w:t>`).join("");
    return `<w:r>${properties && `<w:rPr>${properties}</w:rPr>`}${parts}</w:r>`;
  }

  /** The runs for text and inline elements. */
  private runs(nodes: Iterable<Node>, style: Style, keepLines = false): string {
    let result = "";
    for (const node of nodes) {
      if (node.nodeType === 3) result += this.text(keepLines ? node.textContent! : node.textContent!.replace(/[ \n\t\r\f]+/g, " "), style);
      if (node.nodeType !== 1 || hidden.has(nameOf(node))) continue;
      const element = node as HTMLElement;
      const name = nameOf(element);
      if (name === "br") {
        result += "<w:r><w:br/></w:r>";
        continue;
      }
      const css = element.style;
      const own: Style = { ...style };
      if (["b", "strong", "th"].includes(name)) own.bold = true;
      if (["i", "em"].includes(name)) own.italic = true;
      if (["u", "ins"].includes(name)) own.underline = true;
      if (["s", "del", "strike"].includes(name)) own.strike = true;
      if (name === "sub") own.align = "subscript";
      if (name === "sup") own.align = "superscript";
      if (name === "code") own.code = true;
      if (element.matches(".kolom-math")) own.font = "Cambria Math";
      if (css?.color) own.color = hex(css.color) ?? own.color;
      if (css?.backgroundColor) own.shade = hex(css.backgroundColor) ?? own.shade;
      else if (name === "mark") own.shade = "FFFF00";
      if (css?.fontFamily) own.font = css.fontFamily.split(",")[0].replace(/["']/g, "").trim();
      if (css?.fontSize) own.size = size(css.fontSize, 11) ?? own.size;
      const href = name === "a" ? (element.getAttribute("href") ?? "") : "";
      const anchor = this.bookmarks.get(href.slice(1));
      const address = href && !href.startsWith("#") ? this.address(href) : null;
      if (href.startsWith("#") && anchor) result += `<w:hyperlink w:anchor="_k${anchor}">${this.runs(element.childNodes, { ...own, link: true }, keepLines)}</w:hyperlink>`;
      else if (address && !style.link) result += this.link(address, this.runs(element.childNodes, { ...own, link: true }, keepLines));
      else result += this.runs(element.childNodes, own, keepLines);
    }
    return result;
  }

  private link(address: string, runs: string): string {
    const known = this.links.indexOf(address);
    const at = known >= 0 ? known : this.links.push(address) - 1;
    return `<w:hyperlink r:id="link${at}">${runs}</w:hyperlink>`;
  }

  private paragraph(runs: string, place: Place, { style, number, sign, align, from, before = "", border }: Paragraph = {}): string {
    const css = (from as HTMLElement | undefined)?.style;
    const rtl = (from?.closest("[dir]")?.getAttribute("dir") ?? "") === "rtl";
    const own = parseFloat(css?.marginLeft ?? "") || 0;
    const left = place.left + twips(own);
    const lineHeight = Number(css?.lineHeight) || 0;
    const side = align ?? css?.textAlign ?? "";
    // In a right-to-left paragraph, Word's "left" is the start of the line, which is on the right.
    const jc = side === "justify" ? "both" : side === "center" ? side : side === "left" || side === "right" ? (rtl ? (side === "left" ? "right" : "left") : side) : "";
    const hanging = number || sign ? 360 : 0;
    const properties = [
      style && `<w:pStyle w:val="${style}"/>`,
      number,
      (place.line || border) && `<w:pBdr>${place.line ? `<w:left w:val="single" w:sz="24" w:space="8" w:color="${place.line}"/>` : ""}${border ?? ""}</w:pBdr>`,
      place.shade && `<w:shd w:val="clear" w:color="auto" w:fill="${place.shade}"/>`,
      rtl && "<w:bidi/>",
      lineHeight && `<w:spacing w:line="${Math.round(lineHeight * 240)}" w:lineRule="auto"/>`,
      (left || hanging) && `<w:ind w:left="${left}"${hanging ? ` w:hanging="${hanging}"` : ""}/>`,
      jc && `<w:jc w:val="${jc}"/>`,
    ].filter(Boolean).join("");
    const id = from?.id ? this.bookmarks.get(from.id) : undefined;
    const mark = id ? `<w:bookmarkStart w:id="${id}" w:name="_k${id}"/><w:bookmarkEnd w:id="${id}"/>` : "";
    return `<w:p>${properties && `<w:pPr>${properties}</w:pPr>`}${mark}${sign ? this.text(`${sign}\t`, {}) : ""}${before}${runs}</w:p>`;
  }

  private styleAt(place: Place, element: Element | null): Style {
    return { ...(place.bold && { bold: true }), ...(element?.closest("[dir]")?.getAttribute("dir") === "rtl" && { rtl: true }) };
  }

  /** The blocks in an element. Text next to blocks becomes paragraphs. */
  blocks(parent: Element, place: Place, first: Paragraph = {}): string {
    let result = "";
    let inline: Node[] = [];
    let start = first;
    const flush = () => {
      if (inline.some((node) => node.textContent!.trim() || nameOf(node) === "br"))
        result += this.paragraph(this.runs(inline, this.styleAt(place, parent)), place, start), (start = {});
      inline = [];
    };
    for (const node of parent.childNodes) {
      if (!isBlock(node)) {
        if (node.nodeType === 3 || (node.nodeType === 1 && !hidden.has(nameOf(node)))) inline.push(node);
        continue;
      }
      flush();
      result += this.block(node as HTMLElement, place, start);
      start = {};
    }
    flush();
    return start.number || start.sign ? result + this.paragraph("", place, start) : result;
  }

  private block(element: HTMLElement, place: Place, start: Paragraph): string {
    const name = nameOf(element);
    const heading = /^h([1-6])$/.exec(name)?.[1];
    if ((heading || name === "p") && ![...element.childNodes].some(isBlock)) {
      const align = element.matches("p.kolom-math") ? "center" : undefined;
      return this.paragraph(this.runs(element.childNodes, this.styleAt(place, element)), place,
        { ...start, from: element, align, ...(heading && { style: `Heading${heading}` }) });
    }
    if (start.number || start.sign) {
      const only = this.paragraph("", place, start);
      return only + this.block(element, { ...place }, {});
    }
    switch (name) {
      case "ul": case "ol": return this.list(element, place);
      case "table": return this.table(element as HTMLTableElement, place);
      case "blockquote": return this.blocks(element, { ...place, left: place.left + 360, line: "A3A3A3" });
      case "aside": {
        const [line, shade] = noteColors[element.dataset.note ?? ""] ?? noteColors.info;
        return element.matches(".kolom-note") ? this.blocks(element, { ...place, left: place.left + 240, line, shade }) : this.blocks(element, place);
      }
      case "summary": return this.paragraph(this.runs(element.childNodes, { ...this.styleAt(place, element), bold: true }), place, { from: element });
      case "details": return [...element.children].map((child) =>
        nameOf(child) === "summary" ? this.block(child as HTMLElement, place, {}) : this.wrapped(child, { ...place, left: place.left + 360 })).join("");
      case "pre": return this.paragraph(this.runs(element.childNodes, { font: "Consolas", size: 10 }, true), { ...place, shade: "F4F4F5" }, { align: "left" });
      case "hr": return this.paragraph("", place, { border: '<w:bottom w:val="single" w:sz="6" w:space="1" w:color="A3A3A3"/>' });
      case "img": return this.image(element as HTMLImageElement, "", place);
      case "iframe": return this.frame(element, place);
      case "figure": {
        const align = element.style.textAlign;
        const caption = element.querySelector("figcaption");
        const image = element.querySelector("img");
        if (!image || element.querySelector("table")) return this.blocks(element, place);
        return this.image(image, align, place) +
          (caption ? this.paragraph(this.runs(caption.childNodes, { italic: true, size: 9.5 }), place, { align }) : "");
      }
      case "nav": if (element.matches(".kolom-toc")) return [...element.querySelectorAll<HTMLElement>("li")].map((item) =>
        this.paragraph(this.runs(item.childNodes, {}), { ...place, left: place.left + 300 * (Math.min(Number(item.dataset.level) || 1, 6) - 1) })).join("");
    }
    return this.blocks(element, place);
  }

  /** One child as if it were alone in its parent. */
  private wrapped(node: Element, place: Place): string {
    if (isBlock(node)) return this.block(node as HTMLElement, place, {});
    return this.paragraph(this.runs([node], this.styleAt(place, node)), place);
  }

  private list(list: HTMLElement, place: Place): string {
    const items = [...list.children].filter((item) => nameOf(item) === "li") as HTMLElement[];
    const isChecklist = list.matches(".kolom-checklist");
    const isNumbered = nameOf(list) === "ol";
    const marker = list.style.listStyleType;
    const isBangla = isNumbered && (marker === "bengali" || marker === "kolom-bangla"); // Word has no such numbers
    const first = isNumbered ? Math.max(0, Math.trunc(Number(list.getAttribute("start") ?? 1)) || (list.getAttribute("start") === "0" ? 0 : 1)) : 1;
    const level = Math.min(place.depth, 8);
    let number = "";
    if (!isChecklist && !isBangla && items.length) {
      const format = isNumbered ? (formats[marker] ?? "decimal") : "bullet";
      const text = isNumbered ? "" : (bullets[marker] ?? Object.values(bullets)[level % 3]);
      const levels = Array.from({ length: 9 }, (_, i) =>
        `<w:lvl w:ilvl="${i}"><w:start w:val="${i === level ? first : 1}"/><w:numFmt w:val="${format}"/><w:lvlText w:val="${text || `%${i + 1}.`}"/><w:lvlJc w:val="left"/>` +
        `<w:pPr><w:ind w:left="${360 * (i + 1)}" w:hanging="360"/></w:pPr></w:lvl>`).join("");
      const id = this.lists.push(levels);
      number = `<w:numPr><w:ilvl w:val="${level}"/><w:numId w:val="${id}"/></w:numPr>`;
    }
    const inside = { ...place, left: place.left + 360, depth: place.depth + 1 };
    return items.map((item, i) => {
      const n = first + i;
      const sign = isChecklist ? (item.dataset.checked === "true" ? "☑" : "☐")
        : isBangla ? `${marker === "bengali" ? banglaDigits(n) : ([...banglaLetters][n - 1] ?? banglaDigits(n))}.` : undefined;
      return this.blocks(item, inside, { number: number || undefined, sign });
    }).join("");
  }

  private image(image: HTMLImageElement, align: string, place: Place): string {
    const src = image.getAttribute("src") ?? "";
    const alt = image.getAttribute("alt") ?? "";
    const picture = this.pictures.get(src);
    if (!picture) {
      const address = this.address(src);
      return address ? this.paragraph(this.link(address, this.text(alt || address, { link: true })), place, { align }) : "";
    }
    const most = Math.max(20, (place.width - place.left) / 15);
    const wanted = image.getAttribute("width") ?? "";
    const width = Math.min(most, wanted.endsWith("%") ? (most * parseFloat(wanted)) / 100 : parseFloat(wanted) || picture.width);
    let at = this.media.indexOf(picture);
    if (at < 0) at = this.media.push(picture) - 1;
    const id = this.media.length * 1000 + (this.drawings += 1);
    const extent = `cx="${Math.round(width * 9525)}" cy="${Math.max(1, Math.round(((width * picture.height) / picture.width) * 9525))}"`;
    const about = `id="${id}" name="Image ${id}" descr="${escape(alt)}"`;
    return this.paragraph(
      `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent ${extent}/><wp:docPr ${about}/>` +
      '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic>' +
      `<pic:nvPicPr><pic:cNvPr ${about}/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="image${at}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>` +
      `<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext ${extent}/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>` +
      "</pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>", place, { align });
  }
  private drawings = 0;

  /** A video or another page, as a link. */
  private frame(frame: Element, place: Place): string {
    const src = this.address(frame.getAttribute("src") ?? "");
    if (!src) return "";
    const [, video] = /^https:\/\/www\.youtube-nocookie\.com\/embed\/([\w-]+)/.exec(src) ?? [];
    const address = video ? `https://www.youtube.com/watch?v=${video}` : src;
    return this.paragraph(this.link(address, this.text(address, { link: true })), place);
  }

  private table(table: HTMLTableElement, place: Place): string {
    const rows = [...table.rows];
    /** For each row, the cells and the places that a merged cell above still covers. */
    const grid: { cell: HTMLTableCellElement; isStart: boolean; column: number; span: number }[][] = rows.map(() => []);
    const taken = rows.map(() => new Set<number>());
    let columns = 0;
    const widths: number[] = [];
    rows.forEach((row, y) => {
      let column = 0;
      for (const cell of row.cells) {
        while (taken[y].has(column)) column++;
        const span = Math.min(Math.max(cell.colSpan, 1), 63);
        const height = Math.min(Math.max(cell.rowSpan, 1), rows.length - y);
        for (let i = 0; i < height; i++) {
          grid[y + i].push({ cell, isStart: i === 0, column, span });
          for (let x = 0; x < span; x++) taken[y + i].add(column + x);
        }
        const own = (cell.dataset.colwidth ?? "").split(",").map(Number);
        for (let x = 0; x < span; x++) widths[column + x] ||= own[x] || 0;
        column += span;
        columns = Math.max(columns, column);
      }
    });
    if (!columns || columns > 63) return rows.map((row) => [...row.cells].map((cell) => this.blocks(cell, place)).join("")).join(""); // Word's limit is 63
    const room = place.width - place.left;
    const fixed = widths.slice(0, columns).reduce((sum, w) => sum + twips(w || 0), 0);
    const open = Array.from({ length: columns }, (_, i) => widths[i]).filter((w) => !w).length;
    const rest = open ? Math.max(500, (room - fixed) / open) : 0;
    const wanted = Array.from({ length: columns }, (_, i) => (widths[i] ? twips(widths[i]) : rest));
    const scale = Math.min(1, room / wanted.reduce((a, b) => a + b, 0));
    const final = wanted.map((w) => Math.max(1, Math.floor(w * scale)));

    const body = grid.map((cells, y) => {
      cells.sort((a, b) => a.column - b.column);
      const isHeader = y === 0 && cells.every(({ cell }) => nameOf(cell) === "th");
      let done = 0;
      const gap = (to: number) => {
        let result = "";
        for (; done < to; done++) result += `<w:tc><w:tcPr><w:tcW w:w="${final[done]}" w:type="dxa"/></w:tcPr><w:p/></w:tc>`;
        return result;
      };
      const written = cells.map(({ cell, isStart, column, span }) => {
        const before = gap(column);
        done = column + span;
        const width = final.slice(column, done).reduce((a, b) => a + b, 0);
        const isTh = nameOf(cell) === "th";
        const shade = hex(cell.style.backgroundColor) ?? (isTh ? "F1F1F1" : null);
        const properties = `<w:tcW w:w="${width}" w:type="dxa"/>${span > 1 ? `<w:gridSpan w:val="${span}"/>` : ""}` +
          `${cell.rowSpan > 1 ? `<w:vMerge w:val="${isStart ? "restart" : "continue"}"/>` : ""}${shade ? `<w:shd w:val="clear" w:color="auto" w:fill="${shade}"/>` : ""}`;
        const content = isStart ? this.blocks(cell, { left: 0, width: Math.max(300, width - 216), depth: 0, bold: isTh }) : "";
        // A cell must end with a paragraph.
        return `${before}<w:tc><w:tcPr>${properties}</w:tcPr>${content}${content.endsWith("</w:p>") ? "" : "<w:p/>"}</w:tc>`;
      }).join("");
      return `<w:tr>${isHeader ? "<w:trPr><w:tblHeader/></w:trPr>" : ""}${written}${gap(columns)}</w:tr>`;
    }).join("");
    const total = final.reduce((a, b) => a + b, 0);
    // The paragraph keeps two tables from becoming one.
    return `<w:tbl><w:tblPr><w:tblStyle w:val="TableGrid"/><w:tblW w:w="${total}" w:type="dxa"/>${place.left ? `<w:tblInd w:w="${place.left}" w:type="dxa"/>` : ""}` +
      `<w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>${final.map((w) => `<w:gridCol w:w="${w}"/>`).join("")}</w:tblGrid>${body}</w:tbl><w:p/>`;
  }
}

/** Loads an image as something Word can show. Null if the browser may not read it, as with some other sites. */
async function loadPicture(src: string): Promise<Picture | null> {
  try {
    if (safeImageUrl(src) === null) return null;
    const response = await fetch(new URL(src, document.baseURI), { signal: AbortSignal.timeout(imageLimit) });
    const blob = await response.blob();
    if (!response.ok || !blob.type.startsWith("image/")) return null;
    const url = URL.createObjectURL(blob);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      const { naturalWidth: width, naturalHeight: height } = image;
      if (!width || !height) return null;
      const type = /^image\/(png|jpeg|gif)$/.exec(blob.type)?.[1];
      if (type) return { data: new Uint8Array(await blob.arrayBuffer()), type, width, height };
      // Word cannot show WebP and the like everywhere.
      const canvas = document.createElement("canvas");
      const scale = Math.min(1, 4000 / Math.max(width, height));
      canvas.width = Math.ceil(width * scale);
      canvas.height = Math.ceil(height * scale);
      canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
      const png = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/png"));
      return png && { data: new Uint8Array(await png.arrayBuffer()), type: "png", width, height };
    } finally {
      URL.revokeObjectURL(url);
    }
  } catch {
    return null;
  }
}

const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const w = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const relation = (id: string, type: string, target: string, rest = "") =>
  `<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${type}" Target="${escape(target)}"${rest}/>`;
const relations = (items: string) => `${head}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${items}</Relationships>`;

const headingSizes = [32, 26, 24, 22, 22, 22];
const styles = `${head}<w:styles ${w}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Calibri" w:cs="Nirmala UI"/><w:sz w:val="22"/><w:szCs w:val="22"/></w:rPr></w:rPrDefault>` +
  '<w:pPrDefault><w:pPr><w:spacing w:after="140" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>' +
  '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>' +
  headingSizes.map((s, i) => `<w:style w:type="paragraph" w:styleId="Heading${i + 1}"><w:name w:val="heading ${i + 1}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/>` +
    `<w:pPr><w:keepNext/><w:spacing w:before="240" w:after="100"/><w:outlineLvl w:val="${i}"/></w:pPr><w:rPr><w:b/><w:bCs/><w:sz w:val="${s}"/><w:szCs w:val="${s}"/></w:rPr></w:style>`).join("") +
  '<w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:tblPr><w:tblCellMar><w:left w:w="108" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>' +
  `<w:style w:type="table" w:styleId="TableGrid"><w:name w:val="Table Grid"/><w:basedOn w:val="TableNormal"/><w:pPr><w:spacing w:after="0"/></w:pPr><w:tblPr><w:tblBorders>${
    ["top", "left", "bottom", "right", "insideH", "insideV"].map((side) => `<w:${side} w:val="single" w:sz="4" w:space="0" w:color="A3A3A3"/>`).join("")}</w:tblBorders></w:tblPr></w:style></w:styles>`;

export const wordType = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

/** Makes a Word document (.docx) from HTML the editor wrote. Images the browser may not read become links. */
export async function toWord(html: string): Promise<Blob> {
  const { body } = inertDocument(html);
  const sources = new Set([...body.querySelectorAll("img[src]")].map((image) => image.getAttribute("src")!));
  const pictures = new Map(await Promise.all([...sources].map(async (src) => [src, await loadPicture(src)] as const)));
  const writer = new Writer(pictures, body);
  const content = writer.blocks(body, { left: 0, width: pageWidth, depth: 0 });
  const section = '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr>';

  const files: { name: string; data: string | Uint8Array }[] = [
    { name: "[Content_Types].xml", data: `${head}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>` +
      ["png", "jpeg", "gif"].map((type) => `<Default Extension="${type}" ContentType="image/${type}"/>`).join("") +
      `<Override PartName="/word/document.xml" ContentType="${wordType}.main+xml"/>` +
      ["styles", "numbering"].map((part) => `<Override PartName="/word/${part}.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.${part}+xml"/>`).join("") + "</Types>" },
    { name: "_rels/.rels", data: relations(relation("document", "officeDocument", "word/document.xml")) },
    { name: "word/document.xml", data: `${head}<w:document ${w} xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:body>${content || "<w:p/>"}${section}</w:body></w:document>` },
    { name: "word/styles.xml", data: styles },
    { name: "word/numbering.xml", data: `${head}<w:numbering ${w}>${writer.lists.map((levels, i) => `<w:abstractNum w:abstractNumId="${i + 1}"><w:multiLevelType w:val="hybridMultilevel"/>${levels}</w:abstractNum>`).join("")}${
      writer.lists.map((_, i) => `<w:num w:numId="${i + 1}"><w:abstractNumId w:val="${i + 1}"/></w:num>`).join("")}</w:numbering>` },
    { name: "word/_rels/document.xml.rels", data: relations(relation("styles", "styles", "styles.xml") + relation("numbering", "numbering", "numbering.xml") +
      writer.links.map((link, i) => relation(`link${i}`, "hyperlink", link, ' TargetMode="External"')).join("") +
      writer.media.map(({ type }, i) => relation(`image${i}`, "image", `media/image${i}.${type}`)).join("")) },
    ...writer.media.map(({ type, data }, i) => ({ name: `word/media/image${i}.${type}`, data })),
  ];
  return new Blob([zip(files)], { type: wordType });
}
