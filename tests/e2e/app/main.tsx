import * as RadixDialog from "@radix-ui/react-dialog";
import { StrictMode, useEffect, useRef, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { KolomKit, type KolomKitProps } from "../../../src/react";
import { adaptContentColors } from "../../../src";
import { codeColors, colorSavedCode } from "../../../src/highlight";
import temml from "temml";
import { mathFormulas, type MathRenderer } from "../../../src/math";
import { wordExport } from "../../../src/word";
import { comments, type CommentThread } from "../../../src/comments";
import { trackChanges } from "../../../src/track";
import { banglaLabels } from "../../../src/bn";
import "../../../src/styles/content.css";
import "../../../src/styles/editor.css";

const params = new URLSearchParams(location.search);
const initial = params.get("html") ?? "";

/** An editor that holds its value in state and shows it, with the number of onChange calls. */
export function Controlled({ back = (h) => h, delay = 0, children, ...props }: KolomKitProps & {
  back?: (html: string) => string; delay?: number; children?: (set: (html: string) => void) => ReactNode;
}) {
  const [value, setValue] = useState(initial);
  const [latest, setLatest] = useState(initial);
  const count = useRef(0);
  return (
    <>
      <KolomKit
        {...props}
        value={value}
        onChange={(html) => {
          count.current++;
          setLatest(html);
          if (delay) setTimeout(() => setValue(back(html)), delay);
          else setValue(back(html));
        }}
      />
      {children?.(setValue)}
      <pre data-testid="html">{latest}</pre>
      <output data-testid="count">{count.current}</output>
    </>
  );
}

const themeCSS = `
html, body { background: #fff; color: #111; }
html.dark, html.dark body { background: #0b0f19; color: #e5e7eb; }
html[data-theme=sepia], html[data-theme=sepia] body { background: #f4ecd8; color: #5b4636; }
html[data-bs-theme=dark], html[data-bs-theme=dark] body { background: #212529; color: #dee2e6; }
html.animate, html.animate body { transition: background-color .3s; }
`;
const resetCSS =
  "*{margin:0;padding:0;box-sizing:border-box;border:0 solid}ol,ul{list-style:none}" +
  "h1,h2,h3,h4,h5,h6{font-size:inherit;font-weight:inherit}a{color:inherit;text-decoration:inherit}button{background:transparent}";

function addCSS(css: string) {
  const style = document.createElement("style");
  style.textContent = css;
  document.head.append(style);
}

const start = params.get("start");
if (["theme", "saved"].includes(params.get("case")!) && start !== "scheme" && start !== "system") addCSS(themeCSS);
if (start === "dark") document.documentElement.className = "dark";
if (start === "scheme") addCSS("html{color-scheme:dark}");
if (start === "system") addCSS("html{color-scheme:light dark}");
if (params.get("reset")) addCSS(params.get("reset") === "layered" ? `@layer base{${resetCSS}}` : resetCSS);

function ThemeCase() {
  const [mounted, setMounted] = useState(true);
  const root = document.documentElement;
  const set = (change: () => void) => () => {
    root.classList.remove("dark");
    delete root.dataset.theme;
    delete root.dataset.bsTheme;
    change();
  };
  return (
    <>
      <button id="light" onClick={set(() => {})}>light</button>
      <button id="dark-class" onClick={set(() => root.classList.add("dark"))}>dark</button>
      <button id="sepia" onClick={set(() => (root.dataset.theme = "sepia"))}>sepia</button>
      <button id="bootstrap" onClick={set(() => (root.dataset.bsTheme = "dark"))}>bootstrap</button>
      <button id="animate" onClick={() => root.classList.add("animate")}>animate</button>
      <button id="unmount" onClick={() => setMounted(false)}>unmount</button>
      <div
        style={{
          ...(params.get("section") ? { background: "rgb(20, 20, 40)", color: "#eee" } : {}),
          ...(params.get("accent") ? ({ "--kolom-accent": "rgb(250, 240, 200)" } as object) : {}),
        }}
      >
        {mounted && <Controlled theme={(params.get("theme") ?? "auto") as KolomKitProps["theme"]} adaptColors={params.get("adapt") === "on"} />}
      </div>
    </>
  );
}

const renderMath: MathRenderer = (latex, element, isBlock) => temml.render(latex, element, { displayMode: isBlock });
const list = params.get("toolbar");
const bold = params.get("bold");
const options: Partial<KolomKitProps> = {
  readOnly: params.has("readonly"),
  toolbar: list === "false" ? false : list?.split(","),
  selectionToolbar: params.has("selection") ? (params.get("selection") === "false" ? false : params.get("selection")!.split(",")) : undefined,
  extensions: [...(params.has("colors") ? [codeColors()] : []), ...(params.has("word") ? [wordExport({ fileName: () => "My: text" })] : []), ...(params.has("track") ? [trackChanges({ author: params.get("track")! })] : []), ...(params.has("comments") ? [comments({
    user: { id: "1", name: "Rahim" },
    threads: JSON.parse(params.get("comments") || "[]") as CommentThread[],
    onChange: (threads) => (document.title = JSON.stringify(threads.map((t) => [t.isResolved, ...t.messages.map((m) => m.text)]))),
  })] : []), ...(params.has("math") ? [mathFormulas(renderMath)] : [])],
  autosave: params.get("autosave") ?? undefined,
  embeds: params.get("embeds")?.split(","),
  onFileUpload: params.has("files") ? async (file) => ({ url: `/files/${file.name}` }) : undefined,
  dragBlocks: params.get("drag") !== "false",
  disable: params.get("disable")?.split(","),
  labels: params.get("lang") === "bn" ? banglaLabels : bold ? { bold } : undefined,
  adaptColors: params.get("adapt") === "on",
};

const picture = (color: string) => `/picture.svg?${color}`;

/** "ok" answers after a moment, "fail" refuses. The address carries the file name. */
const upload: KolomKitProps["onImageUpload"] = (file) =>
  new Promise((resolve, reject) =>
    setTimeout(() => (params.get("upload") === "fail" ? reject(new Error("refused")) : resolve({ url: picture(file.name) })), 400));

function MediaCase() {
  const [error, setError] = useState("");
  return (
    <>
      <Controlled onImageUpload={params.has("upload") ? upload : undefined} onError={(e) => setError(e.message)}
        readOnly={params.has("readonly")} delay={params.has("slow") ? 200 : 0} />
      <output data-testid="error">{error}</output>
    </>
  );
}

function FormCase() {
  const [submits, setSubmits] = useState(0);
  const [changes, setChanges] = useState(0);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        setSubmits((n) => n + 1);
      }}
      onChange={() => setChanges((n) => n + 1)}
    >
      <Controlled />
      <button id="submit">Submit</button>
      <output data-testid="submits">{submits}</output>
      <output data-testid="formchanges">{changes}</output>
    </form>
  );
}

function ModalCase() {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button id="open" onClick={() => dialog.current!.showModal()}>Open</button>
      <dialog ref={dialog} style={{ width: 600, height: 260, overflow: "hidden" }}><Controlled /></dialog>
    </>
  );
}

const RadixCase = () => (
  <RadixDialog.Root>
    <RadixDialog.Trigger id="open">Open</RadixDialog.Trigger>
    <RadixDialog.Portal>
      <RadixDialog.Overlay style={{ position: "fixed", inset: 0, background: "#0006" }} />
      <RadixDialog.Content
        aria-describedby={undefined}
        style={{
          position: "fixed", top: 40, left: "50%", transform: "translateX(-50%)", zIndex: 50,
          width: 600, height: 260, overflow: "hidden", background: "#fff",
        }}
      >
        <RadixDialog.Title>Edit</RadixDialog.Title>
        <Controlled />
      </RadixDialog.Content>
    </RadixDialog.Portal>
  </RadixDialog.Root>
);

function SavedCase() {
  const element = useRef<HTMLDivElement>(null);
  const undo = useRef(() => {});
  useEffect(() => {
    if (params.has("colors")) colorSavedCode(element.current!);
    undo.current = adaptContentColors(element.current!);
    return undo.current;
  }, []);
  return (
    <>
      <button id="dark" onClick={() => document.documentElement.classList.add("dark")}>dark</button>
      <button id="undo" onClick={() => undo.current()}>undo</button>
      <div className="kolom"><div id="saved" className="kolom-content" ref={element} dangerouslySetInnerHTML={{ __html: initial }} /></div>
    </>
  );
}

const cases: Record<string, () => ReactNode> = {
  controlled: () => <Controlled readOnly={params.has("readonly")} />,
  debounced: () => <Controlled delay={300} />,
  normalised: () => <Controlled back={(h) => h.replaceAll("</p>", "</p>\n")} />,
  "normalised-late": () => <Controlled delay={200} back={(h) => h.replaceAll("</p>", "</p>\n")} />,
  null: () => <KolomKit value={null} placeholder="Empty" />,
  mentions: () => (
    <Controlled
      mentions={async (query) => {
        await new Promise((resolve) => setTimeout(resolve, 30));
        return [{ id: "1", label: "Rahim" }, { id: "2", label: "Rakib" }, { id: "3", label: "Sumi" }]
          .filter((p) => p.label.toLowerCase().startsWith(query.toLowerCase()));
      }}
    />
  ),
  "mentions-late": () => (
    <Controlled
      mentions={async (query) => {
        if (query === "ra") await new Promise<void>((resolve) => Object.assign(window, { answer: resolve }));
        return [{ id: "0", label: "Raanan" }, { id: "1", label: "Rahim" }, { id: "2", label: "Rakib" }].slice(query === "r" ? 1 : 0);
      }}
    />
  ),
  external: () => (
    <Controlled>{(set) => <button id="external" onClick={() => set("<p>external</p>")}>Replace</button>}</Controlled>
  ),
  theme: () => <ThemeCase />,
  toolbar: () => <Controlled {...options} />,
  scroll: () => <Controlled maxHeight={200} />,
  media: () => <MediaCase />,
  form: () => <FormCase />,
  modal: () => <ModalCase />,
  radix: () => <RadixCase />,
  card: () => (
    <div style={{ height: 240, overflow: "hidden", transform: "translateZ(0)", border: "1px solid #ccc" }}><Controlled /></div>
  ),
  saved: () => <SavedCase />,
  strict: () => <StrictMode><Controlled /></StrictMode>,
};

createRoot(document.getElementById("app")!).render(cases[params.get("case") ?? "controlled"]());
