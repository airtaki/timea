import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "TIMEA",
  description: "Többnyelvű Információs és Menetrendi Asszisztens – szimuláció",
};

export const viewport: Viewport = { themeColor: "#0c2a26" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="hu">
      <body>{children}</body>
    </html>
  );
}
