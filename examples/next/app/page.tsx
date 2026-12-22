"use client";

import { useState } from "react";
import { KolomKit } from "kolomkit/react";

export default function Page() {
  const [html, setHtml] = useState("");
  return (
    <main>
      <h1>KolomKit</h1>
      <p>
        <button type="button" onClick={() => document.documentElement.classList.toggle("dark")}>
          Toggle dark mode
        </button>
      </p>
      <KolomKit value={html} onChange={setHtml} placeholder="Write something..." minHeight={200} />
      <h2>HTML</h2>
      <pre data-testid="html" style={{ whiteSpace: "pre-wrap" }}>{html}</pre>
    </main>
  );
}
