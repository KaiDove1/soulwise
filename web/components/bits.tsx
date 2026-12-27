/* eslint-disable @next/next/no-img-element */
import type { Item } from "@/lib/types";
import { fmt, VERDICTS } from "@/lib/site";

const SLOT: Record<string, string> = { weapon: "var(--color-weapon)", vitality: "var(--color-vitality)", spirit: "var(--color-spirit)" };

export function ItemIcon({ item, size = 28 }: { item?: Item; size?: number }) {
  if (!item) return null;
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-md"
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
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap text-xs ${d.cls}`}>
      {v ? <Icon name={v > 0 ? "up" : "down"} size={12} /> : null}
      {d.label}
    </span>
  );
}

/** How sure the estimate is, from the width of its 95% range: 5 bars = within about a third of a point. */
export const confidence = (lo: number, hi: number) => {
  const half = (hi - lo) / 2;
  return half <= 0.3 ? 5 : half <= 0.6 ? 4 : half <= 1 ? 3 : half <= 1.6 ? 2 : 1;
};

/** The headline number with a five-step confidence meter under it. */
export function WpaCell({ b, lo, hi, big = false }: { b: number; lo: number; hi: number; big?: boolean }) {
  const c = confidence(lo, hi);
  const color = b > 0 ? "var(--color-pos)" : b < 0 ? "var(--color-neg)" : "var(--color-muted)";
  return (
    <span className="inline-flex flex-col items-end gap-1" title={`Likely between ${fmt(lo)} and ${fmt(hi)}. Confidence ${c} of 5.`}>
      <span className={`num font-medium leading-none ${big ? "text-base" : ""}`} style={{ color }}>{fmt(b)}</span>
      <span className="flex gap-px" role="img" aria-label={`Confidence ${c} of 5`}>
        {[1, 2, 3, 4, 5].map((k) => (
          <span key={k} className="h-1 w-2 rounded-full" style={{ background: k <= c ? color : "var(--color-edge)" }} />
        ))}
      </span>
    </span>
  );
}

const PATHS = {
  down: "M4 6l4 4 4-4", up: "M4 10l4-4 4 4", left: "M10 4 6 8l4 4", right: "M6 4l4 4-4 4", close: "M4 4l8 8M12 4l-8 8",
} as const;
/** The site's one icon style: 16px, 1.5 stroke, inherits the text colour. */
export function Icon({ name, size = 16, className = "" }: { name: keyof typeof PATHS; size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 16 16" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={`shrink-0 ${className}`}>
      <path d={PATHS[name]} />
    </svg>
  );
}
