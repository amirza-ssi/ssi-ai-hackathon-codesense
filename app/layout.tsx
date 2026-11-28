import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "CodeSense — the takeover assessment for any codebase",
  description: "Paste a public repo link and, in under two minutes, get a cited risk rating, effort range and modernization plan.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" data-theme="light">
      <body className="min-h-screen bg-paper text-ink antialiased">{children}</body>
    </html>
  );
}
