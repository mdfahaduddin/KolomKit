<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/mdfahaduddin/KolomKit/main/assets/logo-dark.png">
    <img src="https://raw.githubusercontent.com/mdfahaduddin/KolomKit/main/assets/logo-light.png" alt="KolomKit" width="480">
  </picture>
</p>

# KolomKit

A free rich text editor for React, Next.js, Vue, Angular and plain JavaScript. MIT licensed: no paid tier, licence key, usage limit or tracking, in open or closed source products.

**[Try the demo](https://kolom-kit.vercel.app)** · **[Documentation](https://kolom-kit.vercel.app/docs)**

- Text formatting, headings, lists, checklists, links, quotes and code blocks with optional colours
- Lists with numbers, a b c, i ii iii, ১ ২ ৩ or ক খ গ
- Sections that open and close, for an FAQ, and coloured notes for information and warnings
- A small toolbar next to selected text, and blocks you can drag to another place
- Drafts: unsaved text survives a closed tab
- Images: upload, paste, drop, resize, align and caption
- YouTube and Vimeo videos, and pages from sites you allow
- Attached files, such as a PDF
- Optional formulas in LaTeX
- Optional comments, and tracked changes to accept or reject
- Print, save as PDF, and optionally save as a Word document
- A table of contents that follows the headings
- Tables: merge and split cells, header rows, column widths, cell colours
- Clean pasting from Word, Excel, Google Docs and web pages
- Find and replace, word count, character limit, full screen, print and an HTML source view
- "/" menu, @mentions, emoji, special characters and typing shortcuts such as `**bold**`
- Right-to-left text
- Follows your app's theme, light, dark or custom, with no setup
- Menus work inside modal dialogs
- Plain HTML in and out
- Works by keyboard, with an interface in English or Bangla, or any language you translate it to
- Any feature can be switched off by name

## Use

```bash
npm install kolomkit
```

```tsx
"use client"; // Next.js App Router

import { useState } from "react";
import { KolomKit } from "kolomkit/react";
import "kolomkit/styles.css";

export function PostForm() {
  const [html, setHtml] = useState("");
  return <KolomKit value={html} onChange={setHtml} placeholder="Write something..." />;
}
```

In the Next.js Pages Router, import `kolomkit/styles.css` in `pages/_app.tsx`.

### Vue

```vue
<script setup lang="ts">
import { ref } from "vue";
import { KolomKit } from "kolomkit/vue";
import "kolomkit/styles.css";

const html = ref("");
</script>

<template>
  <KolomKit v-model="html" placeholder="Write something..." />
</template>
```

Vue 3.4 or newer. All [props](#props) work, in Vue's spelling, such as `:min-height="200"` and `:on-image-upload="upload"`. `v-model` takes the place of `value` and `onChange`. A template `ref` has the same methods as in React. Keep `extensions` in a plain constant, not in a `ref`.

### Angular

Import the `<kolom-kit>` element once, and add this directive so that it works with `ngModel` and reactive forms:

```ts
import { Directive, ElementRef, forwardRef, inject } from "@angular/core";
import { NG_VALUE_ACCESSOR, type ControlValueAccessor } from "@angular/forms";
import "kolomkit/element";
import type { KolomKitElement } from "kolomkit/element";

@Directive({
  selector: "kolom-kit[ngModel], kolom-kit[formControl], kolom-kit[formControlName]",
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => KolomKitValue), multi: true }],
  host: { "(input)": "changed(element.value)", "(focusout)": "touched()" },
})
export class KolomKitValue implements ControlValueAccessor {
  readonly element = inject<ElementRef<KolomKitElement>>(ElementRef).nativeElement;
  changed: (html: string) => void = () => {};
  touched: () => void = () => {};
  writeValue(html: string | null) { this.element.value = html; }
  registerOnChange(changed: (html: string) => void) { this.changed = changed; }
  registerOnTouched(touched: () => void) { this.touched = touched; }
  setDisabledState(isDisabled: boolean) { this.element.toggleAttribute("readonly", isDisabled); }
}
```

```ts
@Component({
  selector: "app-post",
  imports: [FormsModule, KolomKitValue],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  template: `<kolom-kit [(ngModel)]="html" [options]="options" placeholder="Write something..."></kolom-kit>`,
})
export class Post {
  html = "";
  options = { wordCount: true };
}
```

Add `@import "kolomkit/styles.css";` to `src/styles.css`.

### Plain JavaScript

`<kolom-kit>` works in any page, and sends its HTML with the form around it under its `name`, like a `<textarea>`:

```html
<form method="post">
  <kolom-kit name="Body" value="&lt;p&gt;Hello&lt;/p&gt;" placeholder="Write something..." min-height="200"></kolom-kit>
  <button>Save</button>
</form>
```

```js
import "kolomkit/element";
import "kolomkit/styles.css";

const element = document.querySelector("kolom-kit");
element.options = { onImageUpload: uploadImage };
element.addEventListener("input", () => console.log(element.value));
```

Without a bundler, use the version in one file. Load it from a CDN, or copy `kolom-kit.js` and `styles.css` from the package's `dist` folder to your site:

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/kolomkit@1/dist/styles.css">
<script src="https://cdn.jsdelivr.net/npm/kolomkit@1/dist/kolom-kit.js"></script>
<script>
  document.querySelector("kolom-kit").options = { labels: KolomKit.banglaLabels, extensions: [KolomKit.wordExport()] };
</script>
```

`KolomKit` there has everything the other imports of this package have, except the React and Vue components. For a public site, put the exact version in the address, such as `kolomkit@1.1.0`, so that nothing changes on its own.

In an ASP.NET Core view, write `value="@Model.Body"`. Razor encodes it.

- **Attributes:** `value` (the starting HTML), `name`, `placeholder`, `readonly`, `theme`, `min-height`, `max-height`, `adapt-colors`, `toolbar="bold italic | link"` or `toolbar="false"`, `disable="table video"`, `embeds`, `autosave`, `word-count`, `max-length` and `autofocus`
- **Properties:** `value`, `options` for all other [props](#props), and `editor`, which has `run()` and the other methods
- **Events:** `input` after each change, and `change` when people leave the editor

### Props

| Prop | Meaning |
|---|---|
| `value`, `onChange` | Controlled HTML. An empty document is `""`. |
| `defaultValue` | Starting HTML, when you do not control the value |
| `toolbar` | Button names in order, with `"\|"` between groups, or `false`. See [Toolbar](#toolbar). |
| `selectionToolbar` | The small toolbar next to selected text. On by default when there is a `toolbar`. `false` for none, or button names such as `["bold", "link"]`. |
| `dragBlocks` | `true` (default): a handle beside each paragraph, list, table or image drags it to another place, by mouse or touch. Alt+Shift+↑ and ↓ do the same by keyboard. |
| `autosave` | A name, such as `"post-12"`. Keeps unsaved text in the browser and offers it the next time. Off by default. See [Drafts](#drafts). |
| `disable` | Features to switch off, by button name, for example `["table", "video"]`. See [Switch features off](#switch-features-off). |
| `placeholder`, `readOnly`, `autoFocus` | As usual |
| `minHeight`, `maxHeight` | A number means px. Content scrolls past the maximum. |
| `theme` | `"auto"` (default), `"light"` or `"dark"` |
| `adaptColors` | `false` (default) shows text colours exactly as chosen. `true` shows chosen colours that are hard to read on the background, such as black text from Word in dark mode, in a readable shade. The saved HTML keeps the chosen colour either way. |
| `autoFormat` | `true` (default) turns `**bold**`, `*italic*`, `` `code` ``, `~~strike~~`, `...`, `--`, `(c)` and `->` into formatting and symbols as you type, and a typed web address into a link. Backspace right after undoes it. |
| `slashMenu` | `true` (default): typing `/` at the start of a word lists blocks to add, such as headings, lists and tables |
| `mentions` | `(query) => [{ id, label }]` or a promise of it. Typing `@` lists what it finds, and the chosen one is saved as `<span class="kolom-mention" data-mention="id">@label</span>`. See [Mentions](#mentions). |
| `wordCount` | Shows the number of words and characters below the text |
| `maxLength` | The most characters people can type or paste. Content you load or edit in the HTML source view can be longer, and people can still shorten it. Check the length on the server too. |
| `labels` | Replaces interface text, for example `{ bold: "মোটা" }`. Keys: `defaultLabels`. For Bangla, see [Languages](#languages). |
| `extensions` | Your own features, added to the built-in ones. See [Your own features](#your-own-features). |
| `onImageUpload` | Stores an image file. See [Images](#images). |
| `onFileUpload` | Stores any other file, such as a PDF. See [Files](#files). |
| `embeds` | Sites whose pages people can embed, such as `["codepen.io"]`. None by default. See [Embeds](#embeds). |
| `onError` | Failed uploads |

`toolbar`, `selectionToolbar`, `dragBlocks`, `autosave`, `disable`, `labels`, `extensions`, `autoFocus`, `autoFormat`, `wordCount`, `maxLength`, `embeds` and whether there is an `onImageUpload` or `onFileUpload` are read once. To change them later, give the component a new `key`.

A `ref` has `getHTML()`, `setHTML(html)`, `getText()`, `isEmpty()`, `getStats()` (words and characters), `focus()`, `clearDraft()` and `run(command, args)`. See [Commands](#commands).

### Toolbar

All buttons, in their normal order:

- `undo`, `redo`, `blockType`, `fontFamily`, `fontSize`
- `bold`, `italic`, `underline`, `strike`, `textColor`, `highlight`, `clearFormatting`
- `align`, `lineHeight`, `direction`, `bulletList`, `orderedList`, `checklist`, `listStyle`, `outdent`, `indent`
- `link`, `image`, `video`, `embed`, `file`, `table`, `specialCharacters`, `blockquote`, `details`, `note`, `codeBlock`, `horizontalRule`, `tableOfContents`
- `code`, `subscript`, `superscript`
- `findReplace`, `sourceView`, `print`, `fullscreen`, `shortcuts`

`file` and `embed` only show in the default toolbar when you set `onFileUpload` or `embeds`.

`sourceView` shows the HTML for editing. When you go back, the HTML is cleaned the same way as loaded HTML, so scripts and unknown tags are removed. `specialCharacters` has symbols, currency signs such as ৳, arrows, maths, Bangla digits and emoji.

```tsx
const toolbar = ["bold", "italic", "|", "bulletList", "link"]; // outside the component

<KolomKit toolbar={toolbar} />
```

### Switch features off

```tsx
<KolomKit disable={["table", "video", "textColor"]} />
```

Use the names from [Toolbar](#toolbar). `blockType` stands for headings. A switched-off feature loses its button, keyboard shortcut, commands and place in the "/" menu, and typing or pasting does not add it. The text of what is pasted stays.

Content you load is never changed: a saved table still shows, saves and can be edited when `table` is off. The HTML source view can still add everything, so switch off `sourceView` too if that matters. This is not a security check. For that, see [Clean HTML on the server](#clean-html-on-the-server).

To hide a button but keep its feature, leave it out of `toolbar` instead. Other parts have their own props, such as `selectionToolbar={false}`, `dragBlocks={false}`, `slashMenu={false}` and `autoFormat={false}`.

### Code colours

Code blocks have no colours until you add them, so apps that do not need them stay small:

```tsx
import { codeColors } from "kolomkit/highlight";

const extensions = [codeColors()]; // outside the component

<KolomKit extensions={extensions} />
```

Each code block gets a button to choose its language: Bash, C, C++, C#, CSS, Go, HTML, Java, JavaScript, JSON, PHP, Python, Rust, SQL or TypeScript. It is saved as `<code class="language-csharp">`, without the colours. To colour saved content on a page, call `colorSavedCode(element)` from `kolomkit/highlight` after it is shown.

### Formulas

Formulas are written in LaTeX and drawn by a library you choose, such as [Temml](https://temml.org), which is small and makes MathML, or [KaTeX](https://katex.org):

```tsx
import { mathFormulas, type MathRenderer } from "kolomkit/math";
import temml from "temml"; // npm install temml

const render: MathRenderer = (latex, element, isBlock) => temml.render(latex, element, { displayMode: isBlock });
const extensions = [mathFormulas(render)]; // outside the component

<KolomKit extensions={extensions} />
```

This adds a `math` button, the command `setMath` with `{ latex, block }`, and `$$x^2$$` while typing. Double-click a formula to change it. Only the LaTeX is saved, as `<span class="kolom-math">x^2</span>`, or `<p class="kolom-math">` on a line of its own. To draw the formulas of saved content on a page, call `renderSavedMath(element, render)` from `kolomkit/math` after it is shown. Without the extension, a formula loads as plain text.

### Word and PDF

The `print` button opens the browser's print window with only the text. People can choose "Save as PDF" there. Sections are printed open, and formulas and code colours are included.

Saving as a Word document is optional:

```tsx
import { wordExport } from "kolomkit/word";

const extensions = [wordExport({ fileName: () => "Report" })]; // outside the component

<KolomKit extensions={extensions} />
```

This adds a `saveAsWord` button. The document is made in the browser, so nothing is sent anywhere. To make one from saved HTML, call `await toWord(html)` from `kolomkit/word`, which gives a `Blob`. Word gets the headings, lists, tables, links, images, colours and notes. Videos and embeds become links, formulas stay in LaTeX, and an image from another site becomes a link if that site does not let the browser read it.

### Comments

Comments are optional. Your app stores them, and the HTML only marks their places:

```tsx
import { comments } from "kolomkit/comments";

// Once for each document, for example in useMemo.
const review = comments({
  user: { id: "42", name: "Rahim" },
  threads: savedThreads,
  onChange: (threads, change) => save(threads),
});

<KolomKit extensions={[review]} />
```

Select text and use the `comment` button. Click the marked text to answer the comment, mark it as done or delete it. Without a selection, the button lists all comments.

- Each thread has an `id`, `isResolved` and `messages` with an `author`, `text` and `time`. The text is plain text.
- `change` says what happened: `add`, `reply`, `resolve`, `reopen` or `delete`. Save it together with the HTML. **Check on your server who may do what**, because anyone can send anything there.
- People can delete the comments they started. Pass `canDelete: (thread) => boolean` to change that.
- `review.setThreads(threads)` shows newer comments, for example after someone else has replied.
- In a read-only editor people can still reply and mark comments as done, but not add new ones.

### Track changes

Also optional. New text is marked as added, and deleted text stays, struck through, until someone accepts or rejects it:

```tsx
import { trackChanges } from "kolomkit/track";

const extensions = [trackChanges({ author: "Rahim" })]; // outside the component, or in useMemo

<KolomKit extensions={extensions} />
```

`trackChanges` turns it on and off, and `reviewChanges` opens a panel to go through the changes. Pass `isOn: false` to start without it. The commands are `toggleTrackChanges`, `acceptChange`, `rejectChange`, `acceptAllChanges`, `rejectAllChanges`, `nextChange` and `previousChange`.

- **Only text is tracked.** Formatting, code blocks, new or joined paragraphs, and rows and columns of tables change right away.
- **Deleted text is still in the saved HTML.** Before you publish it, call `settleChanges(html, "accept")` from `kolomkit/track` in the browser. `"reject"` gives the text as it was.
- The names in the HTML come from the browser, so do not use them as proof of who wrote something.

### Drafts

```tsx
const editor = useRef<KolomKitRef>(null);

async function save() {
  await savePost(html);
  editor.current?.clearDraft(); // it is saved, so forget the draft
}

<KolomKit ref={editor} value={html} onChange={setHtml} autosave={`user-${userId}-post-${postId}`} />
```

With `autosave`, unsaved text survives a closed tab or a crash. It is kept for up to 30 days in this browser's `localStorage`, and the editor asks before it brings the text back. If someone ignores that question and types, the new text takes the place of the old draft.

Other people who use the same browser and any script on your site can read a draft. Leave `autosave` out for private text, put the user in the name, and remove the drafts when someone signs out. Their keys in `localStorage` start with `kolomkit:draft:`.

### Languages

The interface is in English. A Bangla version is included:

```tsx
import { banglaLabels } from "kolomkit/bn";

<KolomKit labels={banglaLabels} />
```

Change single texts with `labels={{ ...banglaLabels, bold: "বোল্ড" }}`. For another language, translate the texts in `defaultLabels` from `kolomkit`.

### Images

Give the editor a function that stores a file and returns its address:

```tsx
async function uploadImage(file: File) {
  const body = new FormData();
  body.append("file", file);
  const response = await fetch("/api/images", { method: "POST", body });
  if (!response.ok) throw new Error("The image could not be uploaded.");
  return response.json(); // { "url": "https://...", "alt": "optional" }
}

<KolomKit value={html} onChange={setHtml} onImageUpload={uploadImage} onError={(e) => alert(e.message)} />
```

People can then upload, paste and drop images. An unfinished upload is never part of the HTML, so wait for it before you save. On the server, check the size and type of every file. SVG files can contain scripts, so it is safest to refuse them.

Without `onImageUpload`, images can only be added by web address. The editor never puts image data into the HTML, because that makes databases very large.

Double-click an image to change its description, caption and width. Captions are plain text. Images are always on a line of their own.

### Files

```tsx
async function uploadFile(file: File) {
  const body = new FormData();
  body.append("file", file);
  const response = await fetch("/api/files", { method: "POST", body });
  if (!response.ok) throw new Error("Upload failed");
  return response.json(); // { "url": "/files/plan.pdf", "name": "plan.pdf" }
}

<KolomKit value={html} onChange={setHtml} onFileUpload={uploadFile} />
```

People can then attach, paste and drop files of any type, which show as a link with the name and size. The server decides what it accepts. Send stored files with `Content-Disposition: attachment`, so that an HTML file someone uploads never runs on your site.

### Embeds

```tsx
const embeds = ["codepen.io", "www.figma.com"]; // outside the component

<KolomKit value={html} onChange={setHtml} embeds={embeds} />
```

People paste the address or embed code of a page there. Name each host in full: `codepen.io` does not include `www.codepen.io`. Only list sites you trust, because their scripts run inside the frame. The frame is sandboxed, so it cannot replace your page. Embeds from a site that is no longer listed are dropped when the HTML is loaded, and your own site cannot be embedded.

### Table of contents

Lists the headings, and each entry links to its heading. It follows the text while you write. The saved HTML has the finished list, and the headings get an `id` that starts with `kolom-`.

### Tables

The table button shows a size grid. Inside a table it shows the commands for rows, columns and cells. Drag over cells to select several, and drag a column's border to change its width.

### Pasting

Text from Word, Excel, Google Docs, Google Sheets and web pages keeps its headings, lists, tables and formatting. The standard font and colour of the source stay behind, so the text takes on the look of your app. Ctrl+Shift+V (⌘⇧V) pastes plain text.

Browsers cannot read images inside a Word document, so those must be added separately.

### Mentions

```tsx
async function findPeople(query: string) {
  const response = await fetch(`/api/people?q=${encodeURIComponent(query)}`);
  return response.json(); // [{ "id": "42", "label": "Rahim" }]
}

<KolomKit value={html} onChange={setHtml} mentions={findPeople} />
```

To find the people mentioned in saved HTML on the server, read the `data-mention` attributes. Allow `span` with `class` and `data-mention` in your HTML cleaner. Anyone can write such an attribute into HTML they send you, so check that each id is a real person the writer may mention before you notify anyone.

### Keyboard

Alt+F10 moves from the text to the toolbar, and Escape closes a menu. Ctrl+K (⌘K) adds a link, and Ctrl+F (⌘F) opens find and replace, where Enter and Shift+Enter move between matches. Find also works in a read-only editor. Escape leaves full screen, and Ctrl+/ (⌘/) lists all shortcuts. In a table, Tab and Shift+Tab move between cells, and Tab in the last cell adds a row. Shift with an arrow key at the edge of a cell selects several cells, for example to merge them. In a list, Tab and Shift+Tab nest and lift, and Ctrl+Enter ticks a checklist item.

### Commands

Run these with `run(command, args)` on the `ref`. They return `false` if they do not apply where the cursor is.

| Commands | Argument |
|---|---|
| `insertText` | `{ text }`, at the cursor, with the formatting there |
| `undo`, `redo`, `clearFormatting`, `indent`, `outdent`, `insertHorizontalRule`, `insertTableOfContents` | |
| `toggleBold`, `toggleItalic`, `toggleUnderline`, `toggleStrike`, `toggleCode`, `toggleSubscript`, `toggleSuperscript` | |
| `toggleBulletList`, `toggleOrderedList`, `toggleChecklist`, `toggleChecked`, `toggleBlockquote`, `toggleDetails`, `toggleCodeBlock`, `setParagraph` | |
| `setFile` | `{ href, name, size }`, with the size in bytes |
| `insertEmbed` | `{ url, height }`, on a site in `embeds` |
| `setNote` | `"info"`, `"success"`, `"warning"`, `"danger"` or `null` to remove it |
| `moveBlockUp`, `moveBlockDown` | |
| `setListStyle` | `"decimal"`, `"lower-alpha"`, `"upper-alpha"`, `"lower-roman"`, `"upper-roman"`, `"bengali"` (১, ২, ৩), `"kolom-bangla"` (ক, খ, গ), `"disc"`, `"circle"` or `"square"`. Makes a list if there is none. |
| `setCodeLanguage` | A name such as `"csharp"`, or `null` |
| `setHeading` | `1` to `6` |
| `setTextColor`, `setHighlight`, `setFontFamily`, `setFontSize` | A CSS value, or `null` to remove it |
| `setAlign`, `setLineHeight` | `"center"`, `"1.5"` and so on, or `null` |
| `setDirection` | `"ltr"`, `"rtl"` or `null` |

Links, images, videos and tables:

| Commands | Argument |
|---|---|
| `setLink`, `removeLink` | `{ href, text, newTab }` |
| `setImage` | `{ src, alt, caption, width }` |
| `insertVideo` | `{ url }` |
| `insertTable` | `{ rows, cols, header }` |
| `addRowBefore`, `addRowAfter`, `addColumnBefore`, `addColumnAfter`, `deleteRow`, `deleteColumn`, `deleteTable` | |
| `mergeCells`, `splitCell`, `toggleHeaderRow`, `toggleHeaderColumn` | |
| `setCellColor` | A CSS colour, or `null` |

Find and replace:

| Commands | Argument |
|---|---|
| `find` | `{ query, matchCase, wholeWord }` |
| `findNext`, `findPrevious`, `clearSearch` | |
| `replace`, `replaceAll` | `{ text }`. `replace` changes the current match. Replace all is one undo step. |

### Your own features

An extension can add commands, keys, buttons and content. Built-in features are made the same way. Commands and content use [ProseMirror](https://prosemirror.net/docs/guide/).

```ts
import type { Extension } from "kolomkit";

export const today: Extension = {
  name: "today",
  commands: () => ({
    insertToday: () => (state, dispatch) => {
      dispatch?.(state.tr.insertText(new Date().toLocaleDateString()));
      return true;
    },
  }),
  toolbar: [{ name: "today", run: (editor) => editor.run("insertToday") }],
};
```

```tsx
<KolomKit extensions={[today]} toolbar={["bold", "today"]} labels={{ today: "Insert date" }} />
```

## Theme

With `theme="auto"` the editor measures the colours around it, so it does not matter how your app sets its theme. To match your brand, set any of these on a parent element:

```css
:root {
  --kolom-accent: #7c3aed;
  --kolom-surface: #ffffff;
  --kolom-border: #d4d4d8;
  --kolom-radius: 6px;
}
```

With shadcn/ui and Tailwind 4: `--kolom-accent: var(--primary)`. The editor is tested with Tailwind 3 and 4, shadcn/ui, MUI and Bootstrap, on pages and in their dialogs.

Text without its own colour stays readable on highlights and coloured cells. Chosen text colours show exactly as chosen, unless you set `adaptColors`: then colours that are hard to read on the current theme, such as black text in dark mode, are shown in a readable shade. The saved HTML keeps the original colour.

If the editor sits on a background image, set `theme` or `--kolom-surface`. If a rule in your app with an ID selector or `!important` changes the editor, exclude `.kolom` from it.

## Show saved content

```tsx
import "kolomkit/content.css";

<div className="kolom-content" dangerouslySetInnerHTML={{ __html: cleanHtml }} />
```

`adaptContentColors(element)` from `kolomkit` keeps coloured text readable there too. It returns a function that stops it.

## Clean HTML on the server

The editor never outputs scripts, but anyone can send anything straight to your server. Always clean the HTML there before you show it. Both examples keep everything the editor saves.

**ASP.NET Core**, with the [HtmlSanitizer](https://www.nuget.org/packages/HtmlSanitizer) package:

```csharp
using Ganss.Xss;

var sanitizer = new HtmlSanitizer();
// The editor writes no forms, which could ask readers for a password.
foreach (var name in new[] { "form", "input", "button", "select", "option", "optgroup", "textarea", "label", "fieldset", "legend", "keygen", "output", "menu", "menuitem", "datalist", "meter", "progress" })
    sanitizer.AllowedTags.Remove(name);
sanitizer.AllowedTags.Add("mark");
sanitizer.AllowedTags.Add("iframe");
sanitizer.AllowedTags.Add("details");
sanitizer.AllowedTags.Add("summary");
sanitizer.AllowedTags.Add("aside");
sanitizer.AllowedTags.Add("nav");
// For comments and tracked changes.
sanitizer.AllowedTags.Add("ins");
sanitizer.AllowedTags.Add("del");
foreach (var name in new[] { "class", "data-comment", "data-author", "data-time", "data-checked", "data-mention", "data-note", "data-size", "data-level", "id", "download", "sandbox", "title", "loading", "allow", "allowfullscreen", "referrerpolicy" })
    sanitizer.AllowedAttributes.Add(name);
// Only the styles the editor writes, so that no style can cover the page.
sanitizer.AllowedCssProperties.Clear();
foreach (var name in new[] { "color", "background-color", "font-family", "font-size", "text-align", "line-height", "margin-left", "width", "list-style-type" })
    sanitizer.AllowedCssProperties.Add(name);
sanitizer.AllowedClasses.Add("kolom-checklist");
sanitizer.AllowedClasses.Add("kolom-mention");
sanitizer.AllowedClasses.Add("kolom-note");
sanitizer.AllowedClasses.Add("kolom-file");
sanitizer.AllowedClasses.Add("kolom-embed");
sanitizer.AllowedClasses.Add("kolom-toc");
sanitizer.AllowedClasses.Add("kolom-math");
sanitizer.AllowedClasses.Add("kolom-comment");
sanitizer.AllowedClasses.Add("kolom-ins");
sanitizer.AllowedClasses.Add("kolom-del");
// The languages of code blocks.
foreach (var name in new[] { "bash", "c", "cpp", "csharp", "css", "go", "html", "java", "javascript", "json", "php", "python", "rust", "sql", "typescript" })
    sanitizer.AllowedClasses.Add("language-" + name);
sanitizer.AllowedSchemes.Add("mailto");
sanitizer.AllowedSchemes.Add("tel");
// Only videos from YouTube and Vimeo. Add the hosts in `embeds` here too, if you use it.
sanitizer.PostProcessNode += (_, e) =>
{
    if (e.Node is AngleSharp.Html.Dom.IHtmlInlineFrameElement frame
        && !(Uri.TryCreate(frame.GetAttribute("src"), UriKind.Absolute, out var uri)
            && uri.Scheme == "https"
            && uri.Host is "www.youtube-nocookie.com" or "player.vimeo.com"))
        frame.Remove();
    // Only the ids the table of contents uses.
    if (e.Node is AngleSharp.Dom.IElement { Id: not null } element && !element.Id.StartsWith("kolom-"))
        element.RemoveAttribute("id");
};

string clean = sanitizer.Sanitize(html);
```

**Node**, with [sanitize-html](https://www.npmjs.com/package/sanitize-html):

```js
import sanitizeHtml from "sanitize-html";

const color = [/^#[0-9a-f]{3,8}$/i, /^[a-z]+$/i, /^(rgba?|hsla?|hwb|lab|lch|oklab|oklch)\([\d\s.,%/a-z-]+\)$/i];
const headings = ["h1", "h2", "h3", "h4", "h5", "h6"];
// Only the ids the table of contents uses.
const headingId = (tagName, { id, ...attribs }) => ({ tagName, attribs: id?.startsWith("kolom-") ? { ...attribs, id } : attribs });

const clean = sanitizeHtml(html, {
  allowedTags: [...sanitizeHtml.defaults.allowedTags, "s", "u", "mark", "sub", "sup", "img", "iframe", "details", "summary", "aside", "nav", "ins", "del"],
  allowedAttributes: {
    "*": ["style", "dir"],
    a: ["href", "target", "rel", "download"],
    p: ["class", "data-size"],
    nav: ["class"],
    figure: ["class"],
    ...Object.fromEntries(headings.map((tag) => [tag, ["id"]])),
    ol: ["start"],
    ul: ["class"],
    aside: ["class", "data-note"],
    li: ["data-checked", "data-level"],
    span: ["class", "data-mention", "data-comment"],
    ins: ["class", "data-author", "data-time"],
    del: ["class", "data-author", "data-time"],
    code: ["class"],
    img: ["src", "alt", "width"],
    td: ["colspan", "rowspan"],
    th: ["colspan", "rowspan"],
    iframe: ["src", "width", "height", "title", "loading", "allow", "allowfullscreen", "referrerpolicy", "sandbox"],
  },
  allowedIframeHostnames: ["www.youtube-nocookie.com", "player.vimeo.com"],
  allowedClasses: { ul: ["kolom-checklist"], aside: ["kolom-note"], p: ["kolom-file", "kolom-math"], figure: ["kolom-embed"], nav: ["kolom-toc"], span: ["kolom-mention", "kolom-math", "kolom-comment"], ins: ["kolom-ins"], del: ["kolom-del"], code: ["language-*"] },
  allowedSchemes: ["http", "https", "mailto", "tel"],
  // A link that opens a new tab cannot reach this page.
  transformTags: {
    ...Object.fromEntries(headings.map((tag) => [tag, headingId])),
    a: (tagName, attribs) => ({
      tagName,
      attribs: attribs.target ? { ...attribs, target: "_blank", rel: "noopener noreferrer" } : attribs,
    }),
  },
  allowedStyles: {
    "*": {
      color,
      "background-color": color,
      "font-family": [/^[^;()]+$/],
      "font-size": [/^[\d.]+(px|pt|em|rem|%)$/],
      "text-align": [/^(left|right|center|justify)$/],
      "line-height": [/^[\d.]+$/],
      "margin-left": [/^\d+px$/],
      width: [/^\d+px$/],
      "list-style-type": [/^[a-z-]+$/],
    },
  },
});
```

**Also keep in mind**

- **Images and videos load from other sites.** When saved content is shown, the browser asks the image's site, or YouTube and Vimeo, for it. Those sites see the reader's address. To avoid this, only allow image addresses on your own server, or copy images there when the content is saved.
- **Uploads:** check the size and the real type of each file on the server. Refuse SVG, because it can contain scripts.
- **A Content Security Policy** adds another layer. The editor runs no inline scripts and needs no `eval`. It does use inline styles, so `style-src` needs `'unsafe-inline'`.

## Moving existing content

Loading HTML keeps what the editor supports and drops the rest. Text is kept, but unknown tags, classes and styles are removed. A table's caption becomes a line of text above it. Images stored inside the HTML (`data:` addresses) and links around images are also removed. Keep a copy of old content before saving over it.

## Contribute

See [CONTRIBUTING.md](CONTRIBUTING.md).

## Licence

[MIT](LICENSE). Third-party licences: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
