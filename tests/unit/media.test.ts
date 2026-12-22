import { NodeSelection } from "prosemirror-state";
import { videoEmbedUrl } from "../../src/core/safe";
import { ctrlA, make, select, selectAll, type } from "./helpers";

const img = (rest = "", figure = "", caption = "") =>
  `<figure${figure}><img src="https://x.y/a.png" alt=""${rest}>${caption}</figure>`;
const roundTrip = (content: string) => make({ content }).editor.getHTML();
const selectImage = (editor: ReturnType<typeof make>["editor"]) => {
  const { state } = editor.view;
  state.doc.descendants((node, pos) => {
    if (node.type.name === "image") editor.view.dispatch(state.tr.setSelection(NodeSelection.create(state.doc, pos)));
  });
};
const files = (...names: string[]) => names.map((name) => new File(["x"], name, { type: "image/png" }));
/** Lets finished promises run. */
const settle = () => new Promise((done) => setTimeout(done, 20));

describe("image HTML", () => {
  test.each([
    img(),
    img(' width="300"', ' style="text-align: center;"', "<figcaption>A &amp; b</figcaption>"),
    img(' width="50%"'),
  ])("%s survives a reload", (html) => expect(roundTrip(html)).toBe(html));

  test.each([
    ['<p><img src="/a.png"></p>', '<figure><img src="/a.png" alt=""></figure>'],
    ['<p style="text-align: right"><a href="/x"><img src="/a.png"></a></p>',
      '<figure style="text-align: right;"><img src="/a.png" alt=""></figure>'],
    ['<p>a<img src="/a.png" alt="z">b</p>', '<p>a</p><figure><img src="/a.png" alt="z"></figure><p>b</p>'],
    ['<img src="/a.png" style="width: 120px">', '<figure><img src="/a.png" alt="" width="120"></figure>'],
    ['<figure class="image" style="width:40%"><img src="/a.png"></figure>', '<figure><img src="/a.png" alt="" width="40%"></figure>'],
    ['<img src="/a.png" width="0">', '<figure><img src="/a.png" alt=""></figure>'],
    ['<p>a</p><img src="javascript:alert(1)">', "<p>a</p>"],
    ['<p>a</p><img src="data:image/png;base64,AAAA">', "<p>a</p>"],
    ['<img src="/a.png" onerror="alert(1)">', '<figure><img src="/a.png" alt=""></figure>'],
    ['<figure><img src="/a.png"><img src="/b.png"><figcaption>c</figcaption></figure>',
      '<figure><img src="/a.png" alt=""></figure><figure><img src="/b.png" alt=""></figure><p>c</p>'],
    ["<figure><p>text</p></figure>", "<p>text</p>"],
  ])("reads %s", (input, output) => expect(roundTrip(input)).toBe(output));
});

describe("setImage", () => {
  test("replaces an empty paragraph and leaves the cursor after the image", () => {
    const { editor } = make();
    expect(editor.run("setImage", { src: "https://x.y/a.png" })).toBe(true);
    type(editor, "next");
    expect(editor.getHTML()).toBe(`${img()}<p>next</p>`);
  });
  test("splits text at the cursor", () => {
    const { editor } = make({ content: "<p>ab</p>" });
    select(editor, "a", true);
    editor.run("setImage", { src: "https://x.y/a.png" });
    expect(editor.getHTML()).toBe(`<p>a</p>${img()}<p>b</p>`);
  });
  test("changes the selected image and keeps what is not given", () => {
    const { editor } = make({ content: img(' width="300"') });
    selectImage(editor);
    editor.run("setImage", { alt: "Cat", caption: "My cat" });
    expect(editor.getHTML()).toBe(
      '<figure><img src="https://x.y/a.png" alt="Cat" width="300"><figcaption>My cat</figcaption></figure>');
    editor.run("setAlign", "right");
    expect(editor.blockValue("align")).toBe("right");
    expect(editor.getHTML()).toContain('<figure style="text-align: right;">');
  });
  test.each([{}, { src: "javascript:x" }, { src: "/a", width: "9em" }, null, { src: 5 }])("rejects %j", (args) =>
    expect(make().editor.run("setImage", args)).toBe(false));
  test("is off in code", () =>
    expect(make({ content: "<pre><code>x</code></pre>" }).editor.can("setImage", { src: "/a" })).toBe(false));
  test("works in a list and in a quote", () => {
    for (const content of ["<ul><li><p></p></li></ul>", "<blockquote><p></p></blockquote>", "<ul><li><p>a</p></li></ul>"]) {
      const { editor } = make({ content });
      selectAll(editor);
      editor.run("setImage", { src: "https://x.y/a.png" });
      editor.view.state.doc.check();
      expect(editor.getHTML()).toContain(img());
    }
  });
});

test("no command destroys a selected image", () => {
  for (const [name, args] of [["setHeading", 1], ["setParagraph"], ["toggleCodeBlock"], ["toggleBulletList"], ["toggleChecklist"],
    ["toggleBlockquote"], ["clearFormatting"], ["toggleBold"], ["setTextColor", "red"], ["indent"], ["setLink", { href: "/" }]] as const)
    for (const pick of [selectImage, ctrlA]) {
      const { editor } = make({ content: `<p>a</p>${img()}<p>b</p>` });
      pick(editor);
      editor.run(name, args);
      expect(editor.getHTML(), name).toContain("<img");
    }
});

describe("video", () => {
  const id = "dQw4w9WgXcQ";
  const embed = `https://www.youtube-nocookie.com/embed/${id}`;
  test.each([
    [`https://www.youtube.com/watch?v=${id}`, embed],
    [`youtube.com/watch?list=x&v=${id}&t=1m30s`, `${embed}?start=90`],
    [`https://youtu.be/${id}?si=abc&t=42`, `${embed}?start=42`],
    [`https://m.youtube.com/shorts/${id}`, embed],
    [`https://youtube.com/live/${id}?feature=share`, embed],
    [`//www.youtube.com/embed/${id}?start=5`, `${embed}?start=5`],
    ["https://vimeo.com/76979871", "https://player.vimeo.com/video/76979871"],
    ["https://vimeo.com/76979871/ab12cd34ef", "https://player.vimeo.com/video/76979871?h=ab12cd34ef"],
    ["https://vimeo.com/channels/staffpicks/76979871", "https://player.vimeo.com/video/76979871"],
    ["https://player.vimeo.com/video/76979871?h=ab12&title=0", "https://player.vimeo.com/video/76979871?h=ab12"],
    [`https://youtube.com.evil.com/watch?v=${id}`, null],
    [`https://evil.com/?u=https://youtube.com/watch?v=${id}`, null],
    [`javascript://youtube.com/watch?v=${id}`, null],
    ["https://youtube.com/watch?v=<script>", null],
    ["https://youtube.com/@channel", null],
    ["https://www.youtube.com/embed/videoseries?list=PL123", null],
    ["https://www.youtube.com/embed/live_stream?channel=UC1", null],
    ["", null],
    ["not a url", null],
  ])("%s", (url, expected) => {
    expect(videoEmbedUrl(url)).toBe(expected);
    if (expected) expect(videoEmbedUrl(expected)).toBe(expected);
  });
  test("is inserted, saved and reloaded", () => {
    const { editor } = make();
    expect(editor.run("insertVideo", { url: "https://example.com" })).toBe(false);
    expect(editor.run("insertVideo", { url: `https://youtu.be/${id}` })).toBe(true);
    const html = editor.getHTML();
    expect(html).toContain(`<figure><iframe src="${embed}"`);
    expect(roundTrip(html)).toBe(html);
  });
  test("other iframes are dropped, and other editors' embeds are read", () => {
    expect(roundTrip('<p>a</p><iframe src="https://evil.com"></iframe>')).toBe("<p>a</p>");
    expect(roundTrip(`<figure class="media"><oembed url="https://youtu.be/${id}"></oembed></figure>`)).toContain(embed);
  });
});

describe("uploads", () => {
  /** An upload function whose results the test hands out. */
  function pendingUploads() {
    const finish: Record<string, (result: unknown) => void> = {};
    const fail: Record<string, (error: unknown) => void> = {};
    const onImageUpload = vi.fn((file: File) => new Promise<{ url: string }>((resolve, reject) => {
      finish[file.name] = resolve as never;
      fail[file.name] = reject;
    }));
    return { finish, fail, onImageUpload };
  }
  const waiting = (editor: ReturnType<typeof make>["editor"]) => editor.root.querySelectorAll(".kolom-uploading").length;

  test("shows a placeholder that follows the text and is never in the HTML", async () => {
    const { finish, onImageUpload } = pendingUploads();
    const { editor, calls } = make({ content: "<p>one</p><p>two</p>", onImageUpload });
    select(editor, "one", true);
    editor.uploadImages(files("a.png"));
    expect(waiting(editor)).toBe(1);
    expect(editor.getHTML()).toBe("<p>one</p><p>two</p>");
    expect(calls).toEqual([]);
    editor.view.dispatch(editor.view.state.tr.insertText("zero ", 1));
    finish["a.png"]({ url: "https://x.y/a.png" });
    await settle();
    expect(waiting(editor)).toBe(0);
    expect(editor.getHTML()).toBe(`<p>zero one</p>${img()}<p>two</p>`);
    expect(calls.at(-1)).toBe(editor.getHTML());
  });
  test("several files keep their order, whichever finishes first", async () => {
    const { finish, onImageUpload } = pendingUploads();
    const { editor } = make({ onImageUpload });
    editor.uploadImages(files("a", "b", "c"));
    for (const name of ["c", "a", "b"]) {
      finish[name]({ url: `/${name}` });
      await settle();
    }
    expect([...editor.getHTML().matchAll(/src="\/(.)"/g)].map((m) => m[1])).toEqual(["a", "b", "c"]);
  });
  test("one failure is reported and the rest are kept", async () => {
    const { finish, fail, onImageUpload } = pendingUploads();
    const errors: Error[] = [];
    const { editor } = make({ onImageUpload, onError: (e) => errors.push(e) });
    editor.uploadImages(files("a", "b", "c"));
    fail.a("too big");
    finish.b({ url: "/b", alt: "B" });
    finish.c({ url: "javascript:x" });
    await settle();
    expect(errors.map((e) => e.message)).toEqual(["too big", expect.stringContaining("address")]);
    expect(waiting(editor)).toBe(0);
    expect(editor.getHTML()).toContain('<figure><img src="/b" alt="B"></figure>');
  });
  test("an upload function that throws at once is reported", async () => {
    const errors: Error[] = [];
    const { editor } = make({ onError: (e) => errors.push(e), onImageUpload: () => { throw new Error("no"); } });
    editor.uploadImages(files("a"));
    await settle();
    expect(errors.map((e) => e.message)).toEqual(["no"]);
    expect(waiting(editor)).toBe(0);
  });
  test("still arrives when the app replaces the HTML or the text around it is deleted", async () => {
    const { finish, onImageUpload } = pendingUploads();
    const { editor } = make({ content: "<p>one</p><p>two</p>", onImageUpload });
    select(editor, "two", true);
    editor.uploadImages(files("a", "b"));
    editor.setHTML("<p>new</p>");
    expect(waiting(editor)).toBe(2);
    finish.a({ url: "/a" });
    await settle();
    editor.view.dispatch(editor.view.state.tr.delete(0, editor.view.state.doc.content.size));
    finish.b({ url: "/b" });
    await settle();
    expect(editor.getHTML()).toContain('src="/b"');
  });
  test("a destroyed editor ignores late results", async () => {
    const { finish, onImageUpload } = pendingUploads();
    const { editor, calls } = make({ onImageUpload });
    editor.uploadImages(files("a"));
    editor.destroy();
    finish.a({ url: "/a" });
    await settle();
    expect(calls).toEqual([]);
  });
  test("other files and a missing upload function are refused", () => {
    const { onImageUpload } = pendingUploads();
    expect(make({ onImageUpload }).editor.uploadImages([new File(["x"], "a.pdf", { type: "application/pdf" })])).toBe(false);
    expect(make().editor.uploadImages(files("a"))).toBe(false);
    expect(make({ onImageUpload, readOnly: true }).editor.uploadImages(files("a"))).toBe(false);
    expect(onImageUpload).not.toHaveBeenCalled();
  });

  const paste = (editor: ReturnType<typeof make>["editor"], html: string, text = "") => {
    const event = new Event("paste", { cancelable: true }) as ClipboardEvent;
    Object.assign(event, { clipboardData: { files: files("a.png"), getData: (kind: string) => (kind === "text/html" ? html : text) } });
    return !!editor.view.someProp("handlePaste", (f) => f(editor.view, event, editor.view.state.doc.slice(0, 0)));
  };
  test("pasting uploads a picture, but text copied from Word or Excel wins", () => {
    const { onImageUpload } = pendingUploads();
    const { editor } = make({ onImageUpload });
    expect(paste(editor, "<table><tr><td>1</td></tr></table>")).toBe(false);
    expect(onImageUpload).not.toHaveBeenCalled();
    expect(paste(editor, "")).toBe(true);
    expect(paste(editor, '<meta charset="utf-8"><img src="https://x.y/z.png">')).toBe(true);
    expect(onImageUpload).toHaveBeenCalledTimes(2);
  });

  test("text that comes without HTML wins over a picture, but a file's name does not", () => {
    const { onImageUpload } = pendingUploads();
    const { editor } = make({ onImageUpload });
    expect(paste(editor, "", "some text")).toBe(false);
    expect(paste(editor, "", "a.png")).toBe(true);
    expect(onImageUpload).toHaveBeenCalledTimes(1);
  });
  test("an onError that throws does not stop the other uploads", async () => {
    const { finish, fail, onImageUpload } = pendingUploads();
    const reported = vi.fn();
    vi.stubGlobal("reportError", reported);
    const { editor } = make({ onImageUpload, onError: (e) => { throw e; } });
    editor.uploadImages(files("a", "b"));
    fail.a(new Error("no"));
    finish.b({ url: "/b" });
    await settle();
    vi.unstubAllGlobals();
    expect(reported).toHaveBeenCalledTimes(1);
    expect(editor.getHTML()).toContain('src="/b"');
    expect(waiting(editor)).toBe(0);
  });
  test("a failure nobody handles is logged", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const { editor } = make({ onImageUpload: () => Promise.reject(new Error("no")) });
    editor.uploadImages(files("a"));
    await settle();
    expect(log).toHaveBeenCalledTimes(1);
    log.mockRestore();
  });
});

describe("typing never deletes an image nobody selected", () => {
  const video = '<figure><iframe src="https://vimeo.com/1"></iframe></figure>';
  test.each([img(), video, "<hr>"])("%s at the top of a document", (first) => {
    for (const rest of ["<p>text</p>", ""]) {
      const loaded = make({ content: first + rest }).editor;
      const replaced = make({ content: "<p>old</p>" }).editor;
      replaced.setHTML(first + rest);
      const focused = make({ content: "<p>old</p>" }).editor;
      focused.view.hasFocus = () => true;
      focused.setHTML(first + rest);
      for (const editor of [loaded, replaced, focused]) {
        type(editor, "x");
        expect(editor.getHTML()).toMatch(/<(img|iframe|hr)/);
        expect(editor.getText()).toContain("x");
      }
    }
  });
  test("a new image is added to such a document, not put over the first", () => {
    const { editor } = make({ content: `${img()}<p>text</p>` });
    editor.run("setImage", { src: "/new.png" });
    expect(editor.getHTML().match(/<img/g)).toHaveLength(2);
  });
  test.each(['<img src="/a.png">', '<p>a</p><img src="/a.png">', '<p><img src="/a.png"></p>', video])("after pasting %s", (html) => {
    const { editor } = make();
    editor.view.pasteHTML(html, new Event("paste") as ClipboardEvent);
    type(editor, "x");
    expect(editor.getHTML()).toMatch(/<(img|iframe).*<p>x<\/p>$/);
    expect(editor.getHTML()).not.toContain("<p></p>");
  });
});

describe("list items that start with an image", () => {
  const item = '<li><p></p><figure><img src="/a.png" alt=""></figure></li>';
  test.each(['<img src="/a.png">', '<p><img src="/a.png"></p>', '<div> <a href="/"><img src="/a.png"></a></div>', '<p></p><figure><img src="/a.png" alt=""></figure>'])("%s", (inner) => {
    const html = `<ol><li><p>a</p></li>${item}<li><p>c</p></li></ol>`;
    expect(roundTrip(`<ol><li>a</li><li>${inner}</li><li>c</li></ol>`)).toBe(html);
    expect(roundTrip(html)).toBe(html);
    const { editor } = make();
    editor.view.pasteHTML(`<ol><li>a</li><li>${inner}</li><li>c</li></ol>`, new Event("paste") as ClipboardEvent);
    expect(editor.getHTML()).toBe(html);
  });
  test("checklists stay checklists", () => {
    const html = roundTrip('<ul class="kolom-checklist"><li data-checked="true"><img src="/a.png"></li><li data-checked="true">b</li></ul>');
    expect(html.match(/data-checked="true"/g)).toHaveLength(2);
  });
  test("changing the list type keeps the image selected", () => {
    const { editor } = make({ content: `<ul><li><p>a</p>${img()}</li></ul>` });
    selectImage(editor);
    editor.run("toggleOrderedList");
    expect(editor.view.state.selection).toBeInstanceOf(NodeSelection);
  });
});
