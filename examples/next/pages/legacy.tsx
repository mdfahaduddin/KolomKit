import Head from "next/head";
import { useState } from "react";
import { KolomKit } from "kolomkit/react";

/** The same editor in the Pages Router. */
export default function Legacy() {
  const [html, setHtml] = useState("");
  return (
    <>
      <Head>
        <title>KolomKit, Pages Router</title>
        <link rel="icon" href="data:," />
      </Head>
      <KolomKit value={html} onChange={setHtml} minHeight={200} />
      <pre data-testid="html">{html}</pre>
    </>
  );
}
