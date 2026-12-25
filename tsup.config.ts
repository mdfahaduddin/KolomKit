import { defineConfig } from "tsup";

export default defineConfig([
  {
    entry: {
      index: "src/index.ts", react: "src/react/index.tsx", bn: "src/bn.ts", highlight: "src/highlight/index.ts", math: "src/math/index.ts",
      word: "src/word/index.ts", vue: "src/vue/index.ts", element: "src/element/index.ts",
      comments: "src/comments/index.ts", track: "src/track/index.ts",
    },
    format: ["esm", "cjs"],
    dts: true,
    target: "es2022",
  },
  {
    entry: { "kolom-kit": "src/browser.ts" },
    format: ["iife"],
    globalName: "KolomKit",
    outExtension: () => ({ js: ".js" }),
    noExternal: [/.*/],
    minify: true,
    target: "es2022",
    // The licences of what is inside are in this file.
    banner: { js: "/*! KolomKit, MIT. https://github.com/mdfahaduddin/KolomKit. With ProseMirror and Lucide, see THIRD_PARTY_NOTICES.md. */" },
  },
]);
