import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { Hanken_Grotesk } from "next/font/google";
import Nav from "@/components/Nav";
import { SITE_NAME, TAGLINE } from "@/lib/site";
import { getMeta } from "@/lib/data";
import "./globals.css";

const body = Hanken_Grotesk({ variable: "--font-body", subsets: ["latin"] });

export const viewport: Viewport = { themeColor: "#0f0f10", colorScheme: "dark" };

export const metadata: Metadata = {
  title: { default: `${SITE_NAME}: ${TAGLINE}`, template: `%s | ${SITE_NAME}` },
  description:
    "Which Deadlock items actually win games. Win probability added per item, per hero, compared with what else you could buy in the same situation.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const meta = getMeta();
  const w = meta.windows[0];
  return (
    <html lang="en" className={`${body.variable} h-full antialiased`}>
      <body className="min-h-full lg:pl-[232px]">
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-accent focus:px-3 focus:py-2 focus:text-bg">
          Skip to content
        </a>
        <header className="sticky top-0 z-40 border-b border-line bg-bg/95 px-3 py-2 backdrop-blur-sm lg:fixed lg:inset-y-2 lg:left-2 lg:w-[216px] lg:rounded-2xl lg:border lg:bg-surface lg:p-3 lg:backdrop-blur-none">
          <div className="flex items-center gap-4 lg:h-full lg:flex-col lg:items-stretch lg:gap-4">
            <Link href="/" className="flex items-center gap-2 px-1 text-lg font-bold tracking-tight lg:pt-1">
              <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
                <path d="M10 1 19 10 10 19 1 10Z" fill="var(--color-accent)" />
                <path d="M10 6.5 13.5 10 10 13.5 6.5 10Z" fill="var(--color-bg)" />
              </svg>
              {SITE_NAME}
            </Link>
            <Nav />
            <p className="mt-auto hidden px-1 text-xs leading-relaxed text-muted lg:block">
              Data through {w?.to}
              <br />
              Updated {meta.generated_at.slice(0, 10)}
            </p>
          </div>
        </header>
        <div className="flex min-h-screen flex-col">
          <main id="main" className="mx-auto w-full max-w-[1100px] flex-1 px-4 py-8 lg:px-8 lg:py-10">{children}</main>
          <footer className="border-t border-line text-xs text-muted">
            <div className="mx-auto max-w-[1100px] space-y-1 px-4 py-5 lg:px-8">
              <p>
                Match data from <a className="underline hover:text-ink" href="https://deadlock-api.com">deadlock-api.com</a>.
                {" "}{SITE_NAME} is a fan project and is not affiliated with or endorsed by Valve. Deadlock is a trademark of
                Valve Corporation.
              </p>
            </div>
          </footer>
        </div>
      </body>
    </html>
  );
}
