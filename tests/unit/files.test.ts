import { embedUrl } from "../../src/core/safe";
import { make, select } from "./helpers";

const event = () => new Event("paste") as ClipboardEvent;
const settle = () => new Promise((done) => setTimeout(done, 20));
const file = '<p class="kolom-file" data-size="1258291"><a href="/f/a.pdf" download="a.pdf">a.pdf</a> <span>1.2 MB</span></p>';

test("files load, save, and count as their name", () => {
  const { editor } = make({ content: file });
  expect(editor.getHTML()).toBe(file);
  expect(editor.getText()).toContain("a.pdf");
  expect(make({ content: '<p class="kolom-file"><a href="/a">a</a></p>' }).editor.getHTML()).toBe('<p class="kolom-file"><a href="/a" download="a">a</a></p>');
});

test("bad files are only text", () => {
  for (const href of ["javascript:alert(1)", "data:text/html,x", "JAVA\tSCRIPT:x"])
    expect(make({ content: `<p class="kolom-file"><a href="${href}">a</a></p>` }).editor.getHTML()).toBe("<p>a</p>");
  const { editor } = make({ content: '<p class="kolom-file" data-size="1e9"><a href="/a">gpj\u202e.exe</a></p>' });
  expect(editor.getHTML()).toBe('<p class="kolom-file"><a href="/a" download="gpj.exe">gpj.exe</a></p>');
  expect(editor.run("setFile", { href: "javascript:x", name: "a" })).toBe(false);
});

test("uploaded files are attached, and images stay images", async () => {
  const errors: string[] = [];
  const { editor } = make({
    content: "<p>x</p>",
    onImageUpload: async () => ({ url: "/i.png" }),
    onFileUpload: async (f: File) => {
      if (f.name === "bad.pdf") return { url: "javascript:x" };
      return { url: `/f/${f.name}` };
    },
    onError: (e: Error) => errors.push(e.message),
  });
  select(editor, "x", true);
  const files = [new File(["12345"], "a.pdf", { type: "application/pdf" }), new File(["1"], "i.png", { type: "image/png" }), new File(["1"], "bad.pdf")];
  expect(editor.uploadFiles(files)).toBe(true);
  await settle();
  expect(editor.getHTML()).toContain('<p class="kolom-file" data-size="5"><a href="/f/a.pdf" download="a.pdf">a.pdf</a> <span>5 B</span></p><figure><img src="/i.png" alt=""></figure>');
  expect(editor.getHTML()).not.toContain("bad.pdf");
  expect(errors).toHaveLength(1);
});

test("without onFileUpload, only images are taken", () => {
  const { editor } = make({ onImageUpload: async () => ({ url: "/i.png" }) });
  expect(editor.uploadFiles([new File(["1"], "a.pdf", { type: "application/pdf" })])).toBe(false);
  expect(make({ disable: ["file"], onFileUpload: async () => ({ url: "/a" }) }).editor.uploadFiles([new File(["1"], "a.pdf")])).toBe(false);
});

test("only addresses on allowed sites can be embedded", () => {
  const hosts = ["codepen.io", "www.figma.com"];
  expect(embedUrl("https://codepen.io/a/embed/b", hosts)).toBe("https://codepen.io/a/embed/b");
  expect(embedUrl("codepen.io/a", hosts)).toBe("https://codepen.io/a");
  for (const bad of ["http://codepen.io/a", "https://evil.com/codepen.io", "https://codepen.io.evil.com/", "https://x.codepen.io/", "https://codepen.io@evil.com/",
    "https://u:p@codepen.io/", "https://codepen.io:8443/", "javascript:alert(1)//codepen.io", "//evil.com", ""])
    expect(embedUrl(bad, hosts), bad).toBeNull();
  // Browsers read a backslash as a slash, so this is a page on codepen.io, and is saved as one.
  expect(embedUrl("https://codepen.io\\@evil.com/", hosts)).toBe("https://codepen.io/@evil.com/");
  expect(embedUrl(location.href, [location.hostname])).toBeNull();
});

test("embeds are sandboxed, and others are dropped", () => {
  const html = '<iframe src="https://codepen.io/a/embed/b" height="400" onload="alert(1)" allow="camera" srcdoc="<script>1</script>"></iframe>';
  const { editor } = make({ embeds: ["codepen.io"], content: html });
  const saved = '<figure class="kolom-embed"><iframe src="https://codepen.io/a/embed/b" height="400" title="codepen.io" sandbox="allow-scripts allow-same-origin allow-forms allow-popups" loading="lazy" allowfullscreen="" referrerpolicy="strict-origin-when-cross-origin"></iframe></figure>';
  expect(editor.getHTML()).toBe(saved);
  expect(make({ embeds: ["codepen.io"], content: saved }).editor.getHTML()).toBe(saved);
  expect(make({ content: saved }).editor.getHTML()).toBe("");
  const pasted = make({ embeds: ["codepen.io"], disable: ["embed"] }).editor;
  pasted.view.pasteHTML(html, event());
  expect(pasted.getHTML()).toBe("");
  expect(make().editor.can("insertEmbed", { url: "https://codepen.io/a" })).toBe(false);
  expect(() => make({ embeds: ["https://codepen.io"] })).toThrow(/embeds/);
});

test("buttons for files and embeds only show when the app uses them", () => {
  const names = (options = {}) => ["file", "embed"].filter((name) => make(options).editor.hasToolbarItem(name));
  expect(names()).toEqual([]);
  expect(names({ embeds: ["codepen.io"], onFileUpload: async () => ({ url: "/a" }) })).toEqual(["file", "embed"]);
  expect(names({ toolbar: ["file"] })).toEqual(["file"]);
});
