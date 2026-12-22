import { readFileSync } from "node:fs";
import ts from "typescript";
import * as kfeditor from "../../src";
import { defaultLabels, defaultToolbar, Editor } from "../../src";

const readme = readFileSync("README.md", "utf8");
/** Names written as `code` in one section. */
const codes = (heading: string) => {
  const section = readme.split(`### ${heading}\n`)[1].split(/\n##/)[0];
  return new Set([...section.matchAll(/`([a-zA-Z]+)(?:\(|`)/g)].map((m) => m[1]));
};
const make = (options = {}) => new Editor({ element: document.body.appendChild(document.createElement("div")), ...options });

test("the README names every toolbar button", () => {
  const names = codes("Toolbar");
  for (const name of defaultToolbar) if (name !== "|") expect(names, name).toContain(name);
});

test("the README names every command, and no others", () => {
  const { commands } = make() as unknown as { commands: object };
  expect([...codes("Commands")].filter((name) => /^(un|re)do$|^[a-z]+[A-Z]|^(indent|outdent|find|replace)$/.test(name)).sort()).toEqual(Object.keys(commands).sort());
});

test("the extension in the README works", () => {
  const source = readme.split("### Your own features")[1].match(/```ts\n([\s\S]*?)```/)![1];
  const code = ts.transpile(source, { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 });
  const module = { exports: {} as { today: kfeditor.Extension } };
  new Function("module", "exports", "require", code)(module, module.exports, (name: string) => {
    if (name === "kfeditor") return kfeditor;
    throw new Error(name);
  });
  const editor = make({ extensions: [module.exports.today], toolbar: ["bold", "today"], labels: { today: "Insert date" } });
  document.querySelector<HTMLButtonElement>('button[aria-label^="Insert date"]')!.click();
  expect(editor.getHTML()).toBe(`<p>${new Date().toLocaleDateString()}</p>`);
});

test("labels exist for every button", () => {
  for (const name of defaultToolbar) if (name !== "|" && name !== "blockType") expect(defaultLabels, name).toHaveProperty(name);
});
