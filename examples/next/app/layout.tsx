import type { ReactNode } from "react";
import "kolomkit/styles.css";
import "./globals.css";

export const metadata = { title: "KolomKit example" };

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
