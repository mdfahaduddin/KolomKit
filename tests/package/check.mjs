// Installs the packed package in an empty project and uses it the way an app would.
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../..", import.meta.url));
const dir = mkdtempSync(join(tmpdir(), "kfeditor-"));
const run = (command, cwd = dir) => execSync(command, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] });
const file = (name, text) => writeFileSync(join(dir, name), text);

try {
  const [{ filename }] = JSON.parse(run(`npm pack --json --pack-destination "${dir}"`, root));
  file("package.json", JSON.stringify({ name: "app", private: true }));
  const install = (names) => run(`npm install --no-audit --no-fund --fetch-retries 5 ${names}`);

  install(`./${filename}`);
  assert(!existsSync(join(dir, "node_modules/react")), "React must be optional");
  file("core.mjs", `import { Editor, defaultToolbar } from "kfeditor"; if (!Editor || !defaultToolbar) process.exit(1);`);
  file("core.cjs", `if (!require("kfeditor").Editor) process.exit(1);`);
  run("node core.mjs");
  run("node core.cjs");
  for (const name of ["LICENSE", "THIRD_PARTY_NOTICES.md", "README.md"])
    assert(existsSync(join(dir, "node_modules/kfeditor", name)), `${name} is missing`);
  file("css.cjs", `for (const f of ["styles", "content"]) require("fs").readFileSync(require.resolve("kfeditor/" + f + ".css"));`);
  run("node css.cjs");

  install("react@19 react-dom@19 @types/react@19 typescript@5.9");
  file("react.mjs", `import { KFEditor } from "kfeditor/react"; if (!KFEditor) process.exit(1);`);
  file("react.cjs", `if (!require("kfeditor/react").KFEditor) process.exit(1);`);
  run("node react.mjs");
  run("node react.cjs");

  file("app.tsx", `
import { useRef } from "react";
import type { Extension } from "kfeditor";
import { KFEditor, type KFEditorRef } from "kfeditor/react";
const extension: Extension = { name: "x", commands: () => ({ x: () => () => true }), toolbar: [{ name: "x" }] };
export function App() {
  const ref = useRef<KFEditorRef>(null);
  const read = (): [string | undefined, string | undefined, boolean | undefined, boolean | undefined] =>
    [ref.current?.getHTML(), ref.current?.getText(), ref.current?.isEmpty(), ref.current?.run("toggleBold")];
  return (
    <KFEditor ref={ref} value="" defaultValue="" onChange={(html: string) => html + read()} onError={(e: Error) => e}
      onImageUpload={async (file: File) => ({ url: "/" + file.name, alt: "" })}
      toolbar={["bold", "|", "x"]} extensions={[extension]} placeholder="a" readOnly autoFocus minHeight={1}
      maxHeight="50vh" theme="auto" adaptColors={false} labels={{ bold: "B" }} className="c" />
  );
}
// @ts-expect-error unknown props are rejected
export const wrong = <KFEditor nope />;
`);
  for (const [module, resolution] of [["ESNext", "Bundler"], ["Node16", "Node16"]])
    run(`npx tsc --noEmit --strict --jsx react-jsx --skipLibCheck --target ES2022 --lib ES2022,DOM --module ${module} --moduleResolution ${resolution} app.tsx`);
  console.log("Package check passed");
} finally {
  rmSync(dir, { recursive: true, force: true });
}
