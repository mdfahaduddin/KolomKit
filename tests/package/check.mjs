// Installs the packed package in an empty project and uses it the way an app would.
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../..", import.meta.url));
const dir = mkdtempSync(join(tmpdir(), "kolomkit-"));
const run = (command, cwd = dir) => execSync(command, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] });
const file = (name, text) => writeFileSync(join(dir, name), text);

try {
  const [{ filename }] = JSON.parse(run(`npm pack --json --pack-destination "${dir}"`, root));
  file("package.json", JSON.stringify({ name: "app", private: true }));
  const install = (names) => run(`npm install --no-audit --no-fund --fetch-retries 5 ${names}`);

  install(`./${filename}`);
  for (const name of ["react", "vue"]) assert(!existsSync(join(dir, "node_modules", name)), `${name} must be optional`);
  file("core.mjs", `import { Editor, defaultToolbar } from "kolomkit"; if (!Editor || !defaultToolbar) process.exit(1);`);
  file("core.cjs", `if (!require("kolomkit").Editor) process.exit(1);`);
  run("node core.mjs");
  run("node core.cjs");
  for (const name of ["LICENSE", "THIRD_PARTY_NOTICES.md", "README.md"])
    assert(existsSync(join(dir, "node_modules/kolomkit", name)), `${name} is missing`);
  file("bn.mjs", `import { banglaLabels } from "kolomkit/bn"; if (!banglaLabels.bold) process.exit(1);`);
  file("bn.cjs", `if (!require("kolomkit/bn").banglaLabels.bold) process.exit(1);`);
  file("highlight.mjs", `import { codeColors } from "kolomkit/highlight"; if (!codeColors().plugins) process.exit(1);`);
  file("highlight.cjs", `if (!require("kolomkit/highlight").codeColors().plugins) process.exit(1);`);
  file("math.mjs", `import { mathFormulas } from "kolomkit/math"; if (!mathFormulas(() => {}).nodes) process.exit(1);`);
  file("math.cjs", `if (!require("kolomkit/math").mathFormulas(() => {}).nodes) process.exit(1);`);
  run("node math.mjs");
  run("node math.cjs");
  file("word.mjs", `import { wordExport, toWord } from "kolomkit/word"; if (!wordExport().toolbar || !toWord) process.exit(1);`);
  file("word.cjs", `if (!require("kolomkit/word").wordExport().toolbar) process.exit(1);`);
  file("review.mjs", `import { comments } from "kolomkit/comments"; import { trackChanges, settleChanges } from "kolomkit/track"; if (!comments({ user: { id: "1", name: "A" } }).marks || !trackChanges({ author: "A" }).marks || !settleChanges) process.exit(1);`);
  file("review.cjs", `if (!require("kolomkit/comments").comments || !require("kolomkit/track").trackChanges) process.exit(1);`);
  run("node review.mjs");
  run("node review.cjs");
  run("node word.mjs");
  run("node word.cjs");
  file("element.mjs", `import { KolomKitElement } from "kolomkit/element"; if (!KolomKitElement) process.exit(1);`);
  file("element.cjs", `if (!require("kolomkit/element").KolomKitElement) process.exit(1);`);
  run("node element.mjs");
  run("node element.cjs");
  run("node highlight.mjs");
  run("node highlight.cjs");
  run("node bn.mjs");
  run("node bn.cjs");
  file("css.cjs", `for (const f of ["styles", "content"]) require("fs").readFileSync(require.resolve("kolomkit/" + f + ".css"));`);
  run("node css.cjs");

  install("vue@3 react@19 react-dom@19 @types/react@19 typescript@5.9");
  file("react.mjs", `import { KolomKit } from "kolomkit/react"; if (!KolomKit) process.exit(1);`);
  file("react.cjs", `if (!require("kolomkit/react").KolomKit) process.exit(1);`);
  run("node react.mjs");
  run("node react.cjs");

  file("vue.mjs", `import { KolomKit } from "kolomkit/vue"; if (!KolomKit) process.exit(1);`);
  file("vue.cjs", `if (!require("kolomkit/vue").KolomKit) process.exit(1);`);
  run("node vue.mjs");
  run("node vue.cjs");
  file("other.ts", `
import { h } from "vue";
import { KolomKit } from "kolomkit/vue";
import "kolomkit/element";
export const node = h(KolomKit, { modelValue: "", minHeight: 1, onImageUpload: async (file: File) => ({ url: file.name }) });
export const html: string = document.querySelector("kolom-kit")!.value;
`);

  file("app.tsx", `
import { useRef } from "react";
import type { Extension } from "kolomkit";
import { banglaLabels } from "kolomkit/bn";
import { codeColors } from "kolomkit/highlight";
import { KolomKit, type KolomKitRef } from "kolomkit/react";
const extension: Extension = { name: "x", commands: () => ({ x: () => () => true }), toolbar: [{ name: "x" }] };
export function App() {
  const ref = useRef<KolomKitRef>(null);
  const read = (): [string | undefined, string | undefined, boolean | undefined, boolean | undefined] =>
    [ref.current?.getHTML(), ref.current?.getText(), ref.current?.isEmpty(), ref.current?.run("toggleBold")];
  return (
    <KolomKit ref={ref} value="" defaultValue="" onChange={(html: string) => html + read()} onError={(e: Error) => e}
      onImageUpload={async (file: File) => ({ url: "/" + file.name, alt: "" })}
      toolbar={["bold", "|", "x"]} extensions={[extension, codeColors()]} placeholder="a" readOnly autoFocus minHeight={1}
      maxHeight="50vh" theme="auto" adaptColors={false} disable={["table"]} labels={{ ...banglaLabels, bold: "B" }} className="c" />
  );
}
// @ts-expect-error unknown props are rejected
export const wrong = <KolomKit nope />;
`);
  for (const [module, resolution] of [["ESNext", "Bundler"], ["Node16", "Node16"]])
    run(`npx tsc --noEmit --strict --jsx react-jsx --skipLibCheck --target ES2022 --lib ES2022,DOM --module ${module} --moduleResolution ${resolution} app.tsx other.ts`);
  console.log("Package check passed");
} finally {
  rmSync(dir, { recursive: true, force: true });
}
