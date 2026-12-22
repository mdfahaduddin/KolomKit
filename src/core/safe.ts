// Checks for values that end up in saved HTML. Loading and commands both use them.

// Control characters, spaces and invisible characters, which browsers may ignore inside a scheme.
const invisible = /[\u0000-\u0020\u007f-\u00a0\u200b-\u200f\u2028-\u2029\u2060\ufeff]/g;
/** With an alpha of 0, as in rgba(0, 0, 0, 0) and rgb(0 0 0 / 0%). */
const invisibleColor = /^\w+\((([^,]+,){3}|[^/]+\/)\s*0(\.0+)?%?\s*\)$/;
const cssKeywords = /^(inherit|initial|unset|revert|revert-layer|transparent|currentcolor|none|auto|windowtext)$/i;

function safeUrl(url: string, schemes: string[]): string | null {
  const bare = url.replace(invisible, "");
  if (!bare) return null;
  const scheme = /^([^/?#]*?):/.exec(bare)?.[1];
  return scheme === undefined || schemes.includes(scheme.toLowerCase()) ? url.trim() : null;
}

/** Keeps http, https, mailto, tel and relative URLs. */
export const safeLinkUrl = (url: string) => safeUrl(url, ["http", "https", "mailto", "tel"]);

/** Keeps http, https and relative URLs. */
export const safeImageUrl = (url: string) => safeUrl(url, ["http", "https"]);

export function safeColor(value: string): string | null {
  const color = value.trim();
  if (color.length > 100) return null; // no colour is longer, and the pattern below is slow on long text
  if (cssKeywords.test(color) || invisibleColor.test(color)) return null;
  return /^(#[0-9a-f]{3,8}|[a-z]+|(rgb|hsl|hwb|lab|lch|oklab|oklch)a?\([\d\s.,%/+-]*(deg)?[\d\s.,%/+-]*\))$/i.test(color)
    ? color
    : null;
}

/** Writes a value the way browsers return it when the HTML is loaded again, so equal values stay equal. */
export function asLoaded(property: string, value: string): string {
  const { style } = document.createElement("span");
  style.setProperty(property, value);
  return style.getPropertyValue(property) || value;
}

export function safeFontSize(value: string): string | null {
  const size = value.trim();
  return /^\d+(\.\d+)?(px|pt|em|rem|%)$/.test(size) ? size : null;
}

export function safeFontFamily(value: string): string | null {
  const family = value.trim();
  return /^[\p{L}\p{M}\p{N}\s,'"_-]+$/u.test(family) && !cssKeywords.test(family) ? family : null;
}

/** Pixels as "300" or a share of the line as "50%". */
export function safeImageWidth(value: string): string | null {
  const [, number, unit] = /^(\d{1,5}(?:\.\d+)?)(px|%)?$/.exec(value.trim()) ?? [];
  const width = Math.round(Number(number));
  return width > 0 ? `${width}${unit === "%" ? "%" : ""}` : null;
}

function seconds(time: string | null): number {
  const [, h, m, s] = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/.exec(time ?? "") ?? [];
  return Number(h ?? 0) * 3600 + Number(m ?? 0) * 60 + Number(s ?? 0);
}

/** The embed address for a YouTube or Vimeo link, built here from the video's id. Null for anything else. */
export function videoEmbedUrl(link: string): string | null {
  let url: URL;
  try {
    url = new URL(link.trim().replace(/^(?:\/\/|(?=[\w.-]+\/))/, "https://"));
  } catch {
    return null;
  }
  if (!/^https?:$/.test(url.protocol)) return null;
  const host = url.hostname.replace(/^(www|m|music)\./, "");
  const { pathname, searchParams } = url;

  if (["youtube.com", "youtube-nocookie.com", "youtu.be"].includes(host)) {
    const id =
      host === "youtu.be"
        ? pathname.slice(1)
        : (/^\/(?:embed|shorts|live|v)\/([^/]+)/.exec(pathname)?.[1] ?? (pathname === "/watch" && searchParams.get("v")));
    // The two names are for playlists and channels. They look like an id but are no video.
    if (!id || !/^[\w-]{11}$/.test(id) || id === "videoseries" || id === "live_stream") return null;
    const start = seconds(searchParams.get("t") ?? searchParams.get("start"));
    return `https://www.youtube-nocookie.com/embed/${id}${start ? `?start=${start}` : ""}`;
  }
  if (host === "vimeo.com" || host === "player.vimeo.com") {
    const [, id, secret] =
      /^\/(?:video\/|channels\/[^/]+\/|groups\/[^/]+\/videos\/)?(\d+)(?:\/([\da-f]+))?\/?$/.exec(pathname) ?? [];
    if (!id) return null;
    const hash = secret ?? searchParams.get("h");
    return `https://player.vimeo.com/video/${id}${hash && /^[\da-f]+$/.test(hash) ? `?h=${hash}` : ""}`;
  }
  return null;
}

/**
 * A schema attribute check. Nodes are also made from attributes the editor did not parse, such as the context
 * of a pasted ProseMirror copy, so every attribute that reaches the HTML must be checked here too.
 */
export const allow =
  (ok: (value: unknown) => boolean, what: string) =>
  (value: unknown): void => {
    if (!ok(value)) throw new RangeError(`Invalid ${what}: ${String(value).slice(0, 50)}`);
  };

/** Null, or one of `values`. */
export const oneOf = (values: readonly unknown[], what: string) => allow((v) => v === null || values.includes(v), what);
