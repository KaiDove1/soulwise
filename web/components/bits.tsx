/* eslint-disable @next/next/no-img-element */
import type { Item } from "@/lib/types";
import { fmt, VERDICTS } from "@/lib/site";

const SLOT: Record<string, string> = { weapon: "#d08a3c", vitality: "#6fae4d", spirit: "#a67bd6" };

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

/** Diverging bar: dot at the estimate, line across the 95% range, on a fixed ±max scale. */
export function WpaBar({ b, lo, hi, max = 4 }: { b: number; lo: number; hi: number; max?: number }) {
  const x = (v: number) => 50 + (Math.max(-max, Math.min(max, v)) / max) * 50;
  const color = lo > 0 ? "var(--color-pos)" : hi < 0 ? "var(--color-neg)" : "var(--color-muted)";
  return (
    <svg viewBox="0 0 100 14" className="h-3.5 w-28" role="img" aria-label={`${fmt(b)} points, range ${fmt(lo)} to ${fmt(hi)}`}>
      <line x1="50" y1="1" x2="50" y2="13" stroke="var(--color-line)" strokeWidth="1" />
      <line x1={x(lo)} y1="7" x2={x(hi)} y2="7" stroke={color} strokeWidth="2" strokeLinecap="round" opacity="0.55" />
      <circle cx={x(b)} cy="7" r="3" fill={color} />
    </svg>
  );
}

export function Wpa({ v, className = "" }: { v: number; className?: string }) {
  return <span className={`num ${v > 0 ? "text-pos" : v < 0 ? "text-neg" : "text-muted"} ${className}`}>{fmt(v)}</span>;
}

export function Verdict({ v }: { v: number }) {
  const d = VERDICTS[v] ?? VERDICTS[0];
  return <span className={`text-xs ${d.cls}`}>{d.label}</span>;
}
