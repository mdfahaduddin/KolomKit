# Contributing

Bug reports, ideas and pull requests are welcome.

## Report a bug

Say what you did, what you expected and what happened, with the browser and the HTML that shows the problem. If pasting goes wrong, say which program the text came from.

## Set up

Needs Node 22.12 or newer.

```bash
npm install
npx playwright install
npm run check
```

`npm run check` runs everything. While working, these are faster:

| Command | Runs |
|---|---|
| `npm test` | Unit tests |
| `npm run test:e2e` | The editor in real browsers |
| `npm run test:libraries` | The editor with Tailwind, shadcn/ui, MUI and Bootstrap |
| `npm run example` | Builds the Next.js example in `examples/next` from the packed package. Start it with `npm --prefix examples/next start`. |

Add `-- --project=chromium` to a browser test to use one browser.

## Where things are

| Folder | Holds |
|---|---|
| `src/core` | The editor, HTML in and out, theme and colours |
| `src/extensions` | One file per feature |
| `src/paste` | Clean-up of pasted content |
| `src/ui` | Toolbar, menus and dialogs, without React |
| `src/react` | The React component |

## Rules

- **Licence:** contributions are MIT licensed. Do not copy code, icons, styles or text from other editors unless their licence allows it. New runtime dependencies need a very good reason and a permissive licence.
- **Tests first:** a fix comes with a test that fails without it.
- **Text is never lost,** and the cursor never jumps.
- **Saved HTML loads back as exactly the same HTML.** Otherwise React apps that control the value lose undo.
- **No `window` or `document` while importing,** so the package works on a server.
- **CSS** selectors start with `.kolom` or `.kolom-content`, and variables with `--kolom-`.
- **Interface text** goes in `src/ui/labels.ts`, so it can be translated.
- **Every control** works by keyboard and has a name for screen readers.
- The whole editor stays under 150 kB gzipped.

## Check by hand

Automated tests do not cover these well. Please try them when you change typing or pasting: Bangla and other input methods, iOS and Android, and a screen reader.
