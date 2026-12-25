import { defineConfig } from "tsup";

export default defineConfig({
  entry: { index: "src/index.ts", react: "src/react/index.tsx", bn: "src/bn.ts", highlight: "src/highlight/index.ts", math: "src/math/index.ts", word: "src/word/index.ts" },
  format: ["esm", "cjs"],
  dts: true,
  clean: true,
  target: "es2022",
});
