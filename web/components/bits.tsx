/* eslint-disable @next/next/no-img-element */
import type { Item } from "@/lib/types";
import { fmt, VERDICTS } from "@/lib/site";

const SLOT: Record<string, string> = { weapon: "var(--color-weapon)", vitality: "var(--color-vitality)", spirit: "var(--color-spirit)" };

export function ItemIcon({ item, size = 28 }: { item?: Item; size?: number }) {
  if (!item) return null;
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded"
      style={{ width: size, height: size, background: SLOT[item.slot] ?? "#555" }}
      title={`${item.name} (${item.cost.toLocaleString()} souls)`}
    >
      {item.img ? (
        <img src={item.img} alt="" width={size - 6} height={size - 6} loading="lazy" className="rounded-sm mix-blend-multiply" />
      ) : null}
    </span>
  );
}

/** The range bar: a tick at zero, a band across the 95% range and a solid marker at the estimate,
 *  on a fixed scale so rows can be compared by eye. Teal clears zero upward, coral downward, grey straddles it. */
export function WpaBar({ b, lo, hi, max = 4, wide = false }: { b: number; lo: number; hi: number; max?: number; wide?: boolean }) {
  const x = (v: number) => 60 + (Math.max(-max, Math.min(max, v)) / max) * 56;
  const color = lo > 0 ? "var(--color-pos)" : hi < 0 ? "var(--color-neg)" : "var(--color-muted)";
  const l = x(lo), h = x(hi);
  return (
    <svg viewBox="0 0 120 16" className={`h-4 ${wide ? "w-36" : "w-28"}`} role="img"
      aria-label={`${fmt(b)} points, likely between ${fmt(lo)} and ${fmt(hi)}`}>
      <line x1="4" y1="8" x2="116" y2="8" stroke="var(--color-line)" strokeWidth="1" />
      <line x1="60" y1="2" x2="60" y2="14" stroke="var(--color-muted)" strokeWidth="1" opacity="0.6" />
      <rect x={l} y="5" width={Math.max(h - l, 1)} height="6" rx="3" fill={color} opacity="0.35" />
      <rect x={x(b) - 1.5} y="2" width="3" height="12" rx="1.5" fill={color} />
    </svg>
  );
}

export function Wpa({ v, className = "" }: { v: number; className?: string }) {
  return <span className={`num ${v > 0 ? "text-pos" : v < 0 ? "text-neg" : "text-muted"} ${className}`}>{fmt(v)}</span>;
}

export function Verdict({ v }: { v: number }) {
  const d = VERDICTS[v] ?? VERDICTS[0];
  const mark = v > 0 ? "▲" : v < 0 ? "▼" : "•";
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap text-xs ${d.cls}`}>
      <span aria-hidden="true" className="text-[0.6rem]">{mark}</span>
      {d.label}
    </span>
  );
}
