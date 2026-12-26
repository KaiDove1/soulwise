"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const I = (d: string) => (
  <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);
const GROUPS = [
  [
    ["/", "Heroes", I("M10 2.5 12.3 7.6 17.5 8.2 13.6 11.9 14.7 17.3 10 14.6 5.3 17.3 6.4 11.9 2.5 8.2 7.7 7.6Z")],
    ["/items", "Items", I("M3 6.5 10 3l7 3.5v7L10 17l-7-3.5ZM3 6.5 10 10l7-3.5M10 10v7")],
  ],
  [
    ["/advisor", "Buy advisor", I("M4 16V9m4 7V4m4 12v-5m4 5V7")],
    ["/review", "Match review", I("M3 14l4-4 3 3 6-7M13 6h3v3")],
  ],
  [["/method", "What is WPA?", I("M10 17a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM10 13.5v.01M8.2 8.2a1.9 1.9 0 1 1 2.7 1.7c-.6.3-.9.8-.9 1.4")]],
] as const;

export default function Nav() {
  const path = usePathname();
  const active = (href: string) => (href === "/" ? path === "/" || path.startsWith("/hero") : path.startsWith(href));
  return (
    <nav aria-label="Main" className="flex gap-1 overflow-x-auto lg:flex-col lg:gap-0 lg:overflow-visible">
      {GROUPS.map((g, k) => (
        <div key={k} className={`flex gap-1 lg:flex-col lg:gap-0.5 ${k ? "lg:mt-3 lg:border-t lg:border-line lg:pt-3" : ""}`}>
          {g.map(([href, label, icon]) => (
            <Link key={href} href={href} aria-current={active(href) ? "page" : undefined}
              className={`flex items-center gap-2.5 whitespace-nowrap rounded-lg border px-3 py-2 font-medium transition-colors ${
                active(href) ? "border-line bg-raised text-ink" : "border-transparent text-muted hover:bg-raised/60 hover:text-ink"
              }`}>
              {icon}
              {label}
            </Link>
          ))}
        </div>
      ))}
    </nav>
  );
}
