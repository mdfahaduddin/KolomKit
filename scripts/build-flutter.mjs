// Writes the page inside the WebView of the Flutter package: one file, with nothing to load.
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const at = (path) => new URL(`../${path}`, import.meta.url);
const read = (path) => readFileSync(at(path), "utf8");

const { outputFiles: [{ text }] } = await build({
  entryPoints: [fileURLToPath(at("src/flutter/bridge.ts"))],
  bundle: true, minify: true, write: false, format: "iife", target: "es2022", charset: "utf8", legalComments: "none",
});
// Neither may end the script element or start a comment in it.
const script = text.trim().replaceAll("\r", "").replace(/<(?=\/script|script|!--)/gi, "\\x3C");

const css = `${read("src/styles/content.css")}${read("src/styles/editor.css")}
html, body { height: 100%; margin: 0; overflow: hidden; }
body { font: 16px/1.5 system-ui, sans-serif; -webkit-text-size-adjust: 100%; -webkit-tap-highlight-color: transparent; }
.kolom.kolom { display: flex; flex-direction: column; height: 100%; border: 0; border-radius: 0; }
.kolom.kolom > .kolom-content, .kolom.kolom > .kolom-source { flex: 1; min-height: 0; overscroll-behavior: contain; }
.kolom.kolom > .kolom-toolbar, .kolom.kolom > .kolom-status { flex: none; }
/* One row on phones, so that the keyboard leaves room for the text. */
@media (max-width: 600px) {
  .kolom.kolom > .kolom-toolbar { flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; }
  .kolom.kolom > .kolom-toolbar > .kolom-group { flex: none; flex-wrap: nowrap; }
  /* What people use most first, unless the app has chosen the buttons. */
  .kolom-usual .kolom-group { order: 2; }
  .kolom-usual .kolom-group:is(:nth-child(1), :nth-child(4)) { order: 0; }
  .kolom-usual .kolom-group:nth-child(2) { order: 1; }
  /* iOS zooms the page in to a field with smaller text. */
  .kolom.kolom :is(input, select, textarea) { font-size: 16px; }
}
`;

const policy = [
  "default-src 'none'",
  `script-src 'sha256-${createHash("sha256").update(script).digest("base64")}'`,
  "style-src 'unsafe-inline'",
  "img-src https: http: data: blob:",
  "media-src https: http: data: blob:",
  "frame-src https:",
  "base-uri 'none'",
  "form-action 'none'",
].join("; ");

mkdirSync(at("flutter/assets/"), { recursive: true });
writeFileSync(at("flutter/assets/editor.html"), `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${policy}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<!-- KolomKit ${JSON.parse(read("package.json")).version}, MIT. With ProseMirror and Lucide, see THIRD_PARTY_NOTICES.md. Made by scripts/build-flutter.mjs. -->
<title>KolomKit</title>
<style>${css}</style>
</head>
<body>
<script>${script}</script>
</body>
</html>
`);
