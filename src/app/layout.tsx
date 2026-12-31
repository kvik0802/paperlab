import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Link from "next/link";
import { FlaskConical } from "lucide-react";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "PaperLab — every paper becomes a lab you can touch",
  description:
    "Paste an arXiv link. PaperLab extracts the paper's claims and builds a runnable, self-verifying interactive simulation — then proves it reproduces the paper's own numbers.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-[#090d0c] text-zinc-100">
        <header className="sticky top-0 z-40 border-b border-white/10 bg-[#090d0c]/90 backdrop-blur">
          <div className="mx-auto flex h-14 w-full max-w-7xl items-center justify-between px-4 sm:px-6">
            <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-300 text-zinc-950">
                <FlaskConical className="h-4.5 w-4.5" />
              </span>
              <span>
                Paper<span className="text-teal-300">Lab</span>
              </span>
            </Link>
            <nav className="flex items-center gap-4 text-sm text-zinc-400">
              <Link href="/#how" className="hidden transition hover:text-zinc-100 sm:inline">
                How it works
              </Link>
              <Link href="/#gallery" className="hidden transition hover:text-zinc-100 sm:inline">
                Gallery
              </Link>
              <span className="hidden rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-xs lg:inline">
                Build the future with the Gemini API · Jan 2027
              </span>
            </nav>
          </div>
        </header>
        <div className="flex flex-1 flex-col">{children}</div>
        <footer className="border-t border-white/10 py-6">
          <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-2 px-4 text-xs text-zinc-500 sm:px-6">
            <p>
              PaperLab — built during the hackathon window with the Gemini API
              calling at runtime on every generated lab.
            </p>
            <p>Simulations run in a sandbox. Numbers are checked, not trusted.</p>
          </div>
        </footer>
      </body>
    </html>
  );
}
