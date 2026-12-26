"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const NAV = [
  ["/", "Heroes"],
  ["/items", "Items"],
  ["/advisor", "Buy advisor"],
  ["/review", "Match review"],
  ["/method", "Method"],
] as const;

export default function Nav() {
  const path = usePathname();
  const active = (href: string) => (href === "/" ? path === "/" || path.startsWith("/hero") : path.startsWith(href));
  return (
    <nav aria-label="Main" className="-mx-1 flex gap-1 overflow-x-auto text-sm">
      {NAV.map(([href, label]) => (
        <Link key={href} href={href} aria-current={active(href) ? "page" : undefined}
          className={`whitespace-nowrap rounded-md px-3 py-2 transition-colors ${
            active(href) ? "bg-raised text-ink" : "text-muted hover:bg-raised/60 hover:text-ink"
          }`}>
          {label}
        </Link>
      ))}
    </nav>
  );
}
