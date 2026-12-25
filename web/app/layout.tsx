import type { Metadata } from "next";
import Link from "next/link";
import { Geist, Geist_Mono } from "next/font/google";
import { SITE_NAME, TAGLINE } from "@/lib/site";
import { getMeta } from "@/lib/data";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: `${SITE_NAME}: ${TAGLINE}`, template: `%s | ${SITE_NAME}` },
  description:
    "Which Deadlock items actually win games. Win probability added per item, per hero, compared with what else you could buy in the same situation.",
};

const NAV = [
  ["/", "Heroes"],
  ["/items", "Items"],
  ["/advisor", "Buy advisor"],
  ["/review", "Match review"],
  ["/method", "Method"],
] as const;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const meta = getMeta();
  const w = meta.windows[0];
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <header className="border-b border-line bg-surface/60">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-8 gap-y-2 px-4 py-3">
            <Link href="/" className="text-lg font-semibold tracking-tight">
              <span className="text-accent">◆</span> {SITE_NAME}
            </Link>
            <nav className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted">
              {NAV.map(([href, label]) => (
                <Link key={href} href={href} className="hover:text-ink">
                  {label}
                </Link>
              ))}
            </nav>
          </div>
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">{children}</main>
        <footer className="border-t border-line text-xs text-muted">
          <div className="mx-auto max-w-6xl space-y-1 px-4 py-5">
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
