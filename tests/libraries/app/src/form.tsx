import { useState } from "react";
import { KolomKit } from "../../../../src/react";

const initial = new URLSearchParams(location.search).get("html") ?? "";

/** The editor, and what it would save. */
export function Editor({ id }: { id: string }) {
  const [html, setHtml] = useState(initial);
  return (
    <div id={id}>
      <KolomKit value={html} onChange={setHtml} placeholder="Write something" adaptColors />
      <output data-testid={`${id}-html`} hidden>{html}</output>
    </div>
  );
}
export interface PageProps {
  dark: boolean;
}
