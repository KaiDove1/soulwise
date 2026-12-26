import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { Barlow_Condensed, Hanken_Grotesk } from "next/font/google";
import Nav from "@/components/Nav";
import { SITE_NAME, TAGLINE } from "@/lib/site";
import { getMeta } from "@/lib/data";
import "./globals.css";

const body = Hanken_Grotesk({ variable: "--font-body", subsets: ["latin"] });
const head = Barlow_Condensed({ variable: "--font-head", subsets: ["latin"], weight: ["600", "700"] });

export const viewport: Viewport = { themeColor: "#12100d", colorScheme: "dark" };

export const metadata: Metadata = {
  title: { default: `${SITE_NAME}: ${TAGLINE}`, template: `%s | ${SITE_NAME}` },
  description:
    "Which Deadlock items actually win games. Win probability added per item, per hero, compared with what else you could buy in the same situation.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const meta = getMeta();
  const w = meta.windows[0];
  return (
    <html lang="en" className={`${body.variable} ${head.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-accent focus:px-3 focus:py-2 focus:text-bg">
          Skip to content
        </a>
        <header className="sticky top-0 z-40 border-b border-line bg-bg/95 backdrop-blur-sm">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-1 px-4 py-2">
            <Link href="/" className="display flex items-center gap-2 text-2xl uppercase">
              <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
                <path d="M10 1 19 10 10 19 1 10Z" fill="none" stroke="var(--color-accent)" strokeWidth="2" />
                <path d="M10 6 14 10 10 14 6 10Z" fill="var(--color-accent)" />
              </svg>
              {SITE_NAME}
            </Link>
            <Nav />
          </div>
        </header>
        <main id="main" className="mx-auto w-full max-w-7xl flex-1 px-4 py-8">{children}</main>
        <footer className="border-t border-line text-xs text-muted">
          <div className="mx-auto max-w-7xl space-y-1 px-4 py-5">
            <p>
              Data through {w?.to}, updated {meta.generated_at.slice(0, 10)}. Match data from{" "}
              <a className="underline" href="https://deadlock-api.com">deadlock-api.com</a>.
            </p>
            <p>
              {SITE_NAME} is a fan project and is not affiliated with or endorsed by Valve. Deadlock is a trademark of
              Valve Corporation.
            </p>
          </div>
        </footer>
      </body>
    </html>
  );
}
