"use client";

import { useState } from "react";
import { banglaLabels } from "kolomkit/bn";
import { codeColors } from "kolomkit/highlight";
import { KolomKit } from "kolomkit/react";

const extensions = [codeColors()];

export default function Page() {
  const [html, setHtml] = useState("");
  const [bangla, setBangla] = useState(false);
  return (
    <main>
      <h1>KolomKit</h1>
      <p>
        <button type="button" onClick={() => document.documentElement.classList.toggle("dark")}>
          Toggle dark mode
        </button>{" "}
        <button type="button" onClick={() => setBangla(!bangla)}>{bangla ? "English" : "বাংলা"}</button>
      </p>
      <KolomKit
        key={String(bangla)} // labels are read once
        value={html}
        onChange={setHtml}
        placeholder="Write something..."
        minHeight={200}
        labels={bangla ? banglaLabels : undefined}
        extensions={extensions}
        autosave="example"
        wordCount
      />
      <h2>HTML</h2>
      <pre data-testid="html" style={{ whiteSpace: "pre-wrap" }}>{html}</pre>
    </main>
  );
}
