// Change the product name here; nothing else hard-codes it.
export const SITE_NAME = "Soulwise";
export const TAGLINE = "Item win probability added for Deadlock";
export const DEFAULT_WINDOW = 14;
export const DEFAULT_BAND = "all";

export const VERDICTS: Record<number, { label: string; cls: string }> = {
  2: { label: "Helps", cls: "text-pos" },
  1: { label: "Likely helps", cls: "text-pos/80" },
  0: { label: "Unclear", cls: "text-muted" },
  [-1]: { label: "Likely hurts", cls: "text-neg/80" },
  [-2]: { label: "Hurts", cls: "text-neg" },
};

export const fmt = (x: number, d = 2) => `${x > 0 ? "+" : x < 0 ? "−" : ""}${Math.abs(x).toFixed(d)}`;
export const compact = (n: number) =>
  n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(n >= 1e4 ? 0 : 1)}K` : `${n}`;
export const slug = (s: string) => s.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
