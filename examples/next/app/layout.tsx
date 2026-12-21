import type { ReactNode } from "react";
import "kfeditor/styles.css";
import "./globals.css";

export const metadata = { title: "KFEditor example" };

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
