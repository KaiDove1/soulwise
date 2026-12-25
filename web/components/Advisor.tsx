"use client";
import { useMemo, useState } from "react";
import { score } from "@/lib/advise";
import { DEFAULT_BAND, DEFAULT_WINDOW, fmt } from "@/lib/site";
import { ItemIcon, Verdict, Wpa, WpaBar } from "./bits";
import { type Ctx, useHeroFile } from "./Explorer";

export default function Advisor({ ctx }: { ctx: Ctx }) {
  const heroes = useMemo(() => [...ctx.heroes].sort((a, b) => a.name.localeCompare(b.name)), [ctx.heroes]);
  const items = useMemo(() => new Map(ctx.items.map((i) => [i.id, i])), [ctx.items]);
  const [hero, setHero] = useState(heroes[0].id);
  const [tier, setTier] = useState(3);
  const [tb, setTb] = useState<number | null>(null);
  const [wb, setWb] = useState<number | null>(null);
  const [enemies, setEnemies] = useState<number[]>([]);
  const { data, loading } = useHeroFile(hero, null, DEFAULT_WINDOW, DEFAULT_BAND);
  const heroName = (id: number) => ctx.heroes.find((h) => h.id === id)?.name ?? "";
  const ranked = useMemo(() => {
    if (!data) return [];
    return data.items
      .filter((r) => items.get(r.i)?.tier === tier && r.pick >= 0.5)
      .map((r) => score(r, { tb, wb, enemies }, { tb: ctx.timeLabels, wb: ctx.wpLabels, hero: heroName }))
      .sort((a, b) => b.score - a.score);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, tier, tb, wb, enemies, items]);
  const toggle = (id: number) =>
    setEnemies((e) => (e.includes(id) ? e.filter((x) => x !== id) : e.length < 6 ? [...e, id] : e));
  return (
    <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
      <form className="card space-y-4 p-4 text-sm" onSubmit={(e) => e.preventDefault()}>
        <label className="block space-y-1">
          <span className="text-muted">Your hero</span>
          <select className="w-full" value={hero} onChange={(e) => setHero(+e.target.value)}>
            {heroes.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
          </select>
        </label>
        <div className="space-y-1">
          <span className="text-muted">Item price (souls)</span>
          <div className="grid grid-cols-4 overflow-hidden rounded-md border border-line">
            {[1, 2, 3, 4].map((t) => (
              <button key={t} type="button" aria-pressed={tier === t} onClick={() => setTier(t)}
                className={`py-1.5 ${tier === t ? "bg-accent text-bg" : "text-muted hover:text-ink"}`}>
                {(800 * 2 ** (t - 1)).toLocaleString()}
              </button>
            ))}
          </div>
        </div>
        <label className="block space-y-1">
          <span className="text-muted">Game time</span>
          <select className="w-full" value={tb ?? ""} onChange={(e) => setTb(e.target.value === "" ? null : +e.target.value)}>
            <option value="">Any time</option>
            {ctx.timeLabels.map((l, k) => <option key={l} value={k}>{l} minutes</option>)}
          </select>
        </label>
        <label className="block space-y-1">
          <span className="text-muted">How the game is going</span>
          <select className="w-full" value={wb ?? ""} onChange={(e) => setWb(e.target.value === "" ? null : +e.target.value)}>
            <option value="">Not sure</option>
            {ctx.wpLabels.map((l, k) => <option key={l} value={k}>{l}</option>)}
          </select>
        </label>
        <div className="space-y-1">
          <span className="text-muted">Enemy heroes ({enemies.length}/6)</span>
          <div className="flex max-h-56 flex-wrap gap-1.5 overflow-y-auto">
            {heroes.filter((h) => h.id !== hero).map((h) => (
              <button key={h.id} type="button" aria-pressed={enemies.includes(h.id)} onClick={() => toggle(h.id)}
                className={`rounded border px-2 py-0.5 text-xs ${enemies.includes(h.id) ? "border-accent bg-accent/15 text-ink" : "border-line text-muted hover:text-ink"}`}>
                {h.name}
              </button>
            ))}
          </div>
        </div>
      </form>
      <div className={`card overflow-hidden ${loading ? "opacity-60" : ""}`}>
        {!data ? (
          <p className="p-6 text-muted">{loading ? "Loading…" : "No data for this hero yet."}</p>
        ) : ranked.length === 0 ? (
          <p className="p-6 text-muted">No items at this price have enough purchases on {heroName(hero)}.</p>
        ) : (
          <ol>
            {ranked.map((s, k) => (
              <li key={s.row.i} className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-line/70 px-4 py-2.5 last:border-0">
                <span className="num w-5 text-right text-sm text-muted">{k + 1}</span>
                <ItemIcon item={items.get(s.row.i)} size={32} />
                <div className="min-w-0 flex-1">
                  <div className="font-medium">{items.get(s.row.i)?.name}</div>
                  <div className="text-xs text-muted">
                    Base {fmt(s.row.b)}
                    {s.parts.map((p) => <span key={p.label}> · {fmt(p.delta)} {p.label}</span>)}
                  </div>
                </div>
                <WpaBar b={s.row.b} lo={s.row.lo} hi={s.row.hi} />
                <div className="w-24 text-right">
                  <Wpa v={s.score} className="text-lg" />
                  <div><Verdict v={s.row.v} /></div>
                </div>
              </li>
            ))}
          </ol>
        )}
        <p className="border-t border-line p-3 text-xs text-muted">
          Score is the base WPA plus situation shifts, in percentage points of win chance. The bar and verdict show
          how certain the base number is. Small gaps between neighbours are not meaningful.
        </p>
      </div>
    </div>
  );
}
