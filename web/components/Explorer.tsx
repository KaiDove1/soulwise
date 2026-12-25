"use client";
import { Fragment, useEffect, useMemo, useState } from "react";
import type { Hero, HeroFile, Item, ItemRow, WindowMeta } from "@/lib/types";
import { compact, DEFAULT_BAND, DEFAULT_WINDOW, fmt } from "@/lib/site";
import { ItemIcon, Verdict, Wpa, WpaBar } from "./bits";

export interface Ctx {
  heroes: Hero[];
  items: Item[];
  windows: WindowMeta[];
  bands: Record<string, string>;
  timeLabels: string[];
  wpLabels: string[];
}

type SortKey = "b" | "n" | "wr" | "pre" | "a" | "pick" | "mt";
const COLS: [SortKey, string, string][] = [
  ["b", "WPA", "Matched win probability added, in percentage points: how much more often buyers won than players on the same hero who bought a different item of the same price in the same situation."],
  ["pick", "Pick", "Purchases per 100 matches on this hero."],
  ["n", "Buys", "Number of purchases in the sample."],
  ["pre", "Pre-buy", "Average chance of winning just before the purchase. High means it is mostly bought when already ahead."],
  ["wr", "Win rate", "How often buyers went on to win. Misleading on its own."],
  ["a", "Raw gap", "Win rate minus pre-buy win chance, before comparing with alternatives."],
  ["mt", "Minute", "Average game minute of purchase."],
];

export function useHeroFile(heroId: number, initial: HeroFile | null, w: number, band: string) {
  const key = `w${w}/${band}/h${heroId}`;
  const useInitial = !!initial && w === DEFAULT_WINDOW && band === DEFAULT_BAND && initial.hero === heroId;
  const [fetched, setFetched] = useState<{ key: string; hero: number; data: HeroFile | null } | null>(null);
  useEffect(() => {
    if (useInitial) return;
    let live = true;
    fetch(`/data/${key}.json`)
      .then((r) => (r.ok ? (r.json() as Promise<HeroFile>) : null))
      .catch(() => null)
      .then((data) => {
        if (live) setFetched({ key, hero: heroId, data });
      });
    return () => {
      live = false;
    };
  }, [key, heroId, useInitial]);
  if (useInitial) return { data: initial, loading: false };
  const ready = fetched?.key === key;
  // while a new filter loads, keep showing the same hero's previous numbers (dimmed), never another hero's
  return { data: ready || fetched?.hero === heroId ? (fetched?.data ?? null) : null, loading: !ready };
}

export function Filters({ ctx, w, band, setW, setBand }: { ctx: Ctx; w: number; band: string; setW: (n: number) => void; setBand: (s: string) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-3 text-sm">
      <label className="flex items-center gap-2 text-muted">
        Period
        <select value={w} onChange={(e) => setW(+e.target.value)}>
          {ctx.windows.map((x) => (
            <option key={x.days} value={x.days}>Last {x.n_days} days</option>
          ))}
        </select>
      </label>
      <label className="flex items-center gap-2 text-muted">
        Rank
        <select value={band} onChange={(e) => setBand(e.target.value)}>
          {Object.entries(ctx.bands).map(([k, v]) => (
            <option key={k} value={k}>{v}</option>
          ))}
        </select>
      </label>
    </div>
  );
}

function Splits({ title, labels, rows, base }: { title: string; labels: string[]; rows: ItemRow["wb"]; base: number }) {
  return (
    <div>
      <h4 className="mb-2 text-xs font-medium uppercase tracking-wide text-muted">{title}</h4>
      <table className="w-full text-sm">
        <tbody>
          {labels.map((l, k) => {
            const r = rows[k];
            return (
              <tr key={l} className="border-t border-line/60">
                <td className="py-1 pr-3 text-muted">{l}</td>
                {r ? (
                  <>
                    <td className="py-1"><WpaBar b={r[0]} lo={r[0] - 1.96 * r[1]} hi={r[0] + 1.96 * r[1]} /></td>
                    <td className="py-1 text-right"><Wpa v={r[0]} /></td>
                    <td className="num py-1 pl-3 text-right text-xs text-muted">{compact(r[2])}</td>
                  </>
                ) : (
                  <td colSpan={3} className="py-1 text-xs text-muted">Too few purchases</td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="mt-1 text-xs text-muted">Overall: {fmt(base)}</p>
    </div>
  );
}

function Detail({ row, ctx }: { row: ItemRow; ctx: Ctx }) {
  const heroName = (id: number) => ctx.heroes.find((h) => h.id === id)?.name ?? `Hero ${id}`;
  return (
    <div className="grid gap-6 bg-raised/50 p-4 md:grid-cols-3">
      <Splits title="By game situation at purchase" labels={ctx.wpLabels} rows={row.wb} base={row.b} />
      <Splits title="By purchase time (minutes)" labels={ctx.timeLabels} rows={row.tb} base={row.b} />
      <div>
        <h4 className="mb-2 text-xs font-medium uppercase tracking-wide text-muted">Shift against enemy heroes</h4>
        {row.vs.length === 0 ? (
          <p className="text-sm text-muted">No enemy hero changes this item&apos;s value by a clear margin.</p>
        ) : (
          <ul className="space-y-1 text-sm">
            {row.vs.map(([e, d, , n]) => (
              <li key={e} className="flex justify-between border-t border-line/60 py-1">
                <span>vs {heroName(e)}</span>
                <span><Wpa v={d} /> <span className="num text-xs text-muted">({compact(n)})</span></span>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-2 text-xs text-muted">
          Range {fmt(row.lo)} to {fmt(row.hi)} from {row.neff.toLocaleString()} matched purchases.
        </p>
      </div>
    </div>
  );
}

export function ItemTable({ data, ctx }: { data: HeroFile; ctx: Ctx }) {
  const items = useMemo(() => new Map(ctx.items.map((i) => [i.id, i])), [ctx.items]);
  const [sort, setSort] = useState<SortKey>("b");
  const [desc, setDesc] = useState(true);
  const [tier, setTier] = useState(0);
  const [minPick, setMinPick] = useState(true);
  const [open, setOpen] = useState<number | null>(null);
  const rows = useMemo(() => {
    const r = data.items.filter((x) => (!tier || items.get(x.i)?.tier === tier) && (!minPick || x.pick >= 1));
    return r.sort((p, q) => (desc ? q[sort] - p[sort] : p[sort] - q[sort]));
  }, [data, tier, minPick, sort, desc, items]);
  return (
    <div className="card overflow-hidden">
      <div className="flex flex-wrap items-center gap-3 border-b border-line p-3 text-sm">
        <div className="flex overflow-hidden rounded-md border border-line">
          {[0, 1, 2, 3, 4].map((t) => (
            <button key={t} onClick={() => setTier(t)} aria-pressed={tier === t}
              className={`px-3 py-1 ${tier === t ? "bg-accent text-bg" : "text-muted hover:text-ink"}`}>
              {t ? `${(800 * 2 ** (t - 1)).toLocaleString()}` : "All prices"}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-muted">
          <input type="checkbox" checked={minPick} onChange={(e) => setMinPick(e.target.checked)} className="accent-[var(--color-accent)]" />
          Hide rarely bought
        </label>
        <span className="ml-auto text-xs text-muted">{rows.length} items. Click a row for detail.</span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-sm">
          <thead>
            <tr className="text-left text-xs text-muted">
              <th className="px-3 py-2 font-medium">Item</th>
              <th className="py-2 font-medium" />
              {COLS.map(([k, label, tip]) => (
                <th key={k} className="px-2 py-2 text-right font-medium">
                  <button title={tip} onClick={() => (sort === k ? setDesc(!desc) : (setSort(k), setDesc(true)))}
                    className={`hover:text-ink ${sort === k ? "text-accent" : ""}`}>
                    {label}{sort === k ? (desc ? " ↓" : " ↑") : ""}
                  </button>
                </th>
              ))}
              <th className="px-3 py-2 text-right font-medium">Verdict</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const it = items.get(r.i);
              return (
                <Fragment key={r.i}>
                  <tr onClick={() => setOpen(open === r.i ? null : r.i)}
                    className="cursor-pointer border-t border-line/70 hover:bg-raised/60">
                    <td className="px-3 py-1.5">
                      <span className="flex items-center gap-2">
                        <ItemIcon item={it} />
                        <span>{it?.name ?? r.i}</span>
                      </span>
                    </td>
                    <td className="py-1.5"><WpaBar b={r.b} lo={r.lo} hi={r.hi} /></td>
                    <td className="px-2 py-1.5 text-right font-medium"><Wpa v={r.b} /></td>
                    <td className="num px-2 py-1.5 text-right text-muted">{r.pick.toFixed(1)}</td>
                    <td className="num px-2 py-1.5 text-right text-muted">{compact(r.n)}</td>
                    <td className="num px-2 py-1.5 text-right text-muted">{r.pre.toFixed(1)}%</td>
                    <td className="num px-2 py-1.5 text-right text-muted">{r.wr.toFixed(1)}%</td>
                    <td className="px-2 py-1.5 text-right"><Wpa v={r.a} className="opacity-70" /></td>
                    <td className="num px-2 py-1.5 text-right text-muted">{r.mt.toFixed(0)}</td>
                    <td className="px-3 py-1.5 text-right"><Verdict v={r.v} /></td>
                  </tr>
                  {open === r.i ? (
                    <tr>
                      <td colSpan={10}><Detail row={r} ctx={ctx} /></td>
                    </tr>
                  ) : null}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function BuildByTier({ data, ctx }: { data: HeroFile; ctx: Ctx }) {
  const items = useMemo(() => new Map(ctx.items.map((i) => [i.id, i])), [ctx.items]);
  const list = (rows: ItemRow[]) => (
    <ul className="space-y-1.5">
      {rows.map((r) => (
        <li key={r.i} className="flex items-center gap-2 text-sm">
          <ItemIcon item={items.get(r.i)} size={24} />
          <span className="truncate">{items.get(r.i)?.name}</span>
          <span className="ml-auto"><Wpa v={r.b} /></span>
        </li>
      ))}
    </ul>
  );
  return (
    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
      {[1, 2, 3, 4].map((t) => {
        const pool = data.items.filter((r) => items.get(r.i)?.tier === t);
        const popular = [...pool].sort((p, q) => q.n - p.n).slice(0, 4);
        const best = pool.filter((r) => r.pick >= 3).sort((p, q) => q.b - p.b).slice(0, 4);
        return (
          <section key={t} className="card p-3">
            <h3 className="mb-3 text-sm font-semibold">{(800 * 2 ** (t - 1)).toLocaleString()} souls</h3>
            <p className="mb-1.5 text-xs uppercase tracking-wide text-muted">Most built</p>
            {list(popular)}
            <p className="mb-1.5 mt-4 text-xs uppercase tracking-wide text-accent">Highest WPA</p>
            {best.length ? list(best) : <p className="text-sm text-muted">Not enough data.</p>}
          </section>
        );
      })}
    </div>
  );
}

export default function Explorer({ heroId, initial, ctx }: { heroId: number; initial: HeroFile | null; ctx: Ctx }) {
  const [w, setW] = useState(DEFAULT_WINDOW);
  const [band, setBand] = useState(DEFAULT_BAND);
  const { data, loading } = useHeroFile(heroId, initial, w, band);
  return (
    <div className={`space-y-6 ${loading ? "opacity-60" : ""}`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Filters ctx={ctx} w={w} band={band} setW={setW} setBand={setBand} />
        {data ? (
          <p className="text-sm text-muted">
            {data.matches.toLocaleString()} {heroId ? "matches" : "player-matches"}
            {data.wr != null ? `, ${data.wr.toFixed(1)}% win rate` : ""}
          </p>
        ) : null}
      </div>
      {!data ? (
        <p className="card p-6 text-muted">Not enough matches for this filter. Try a wider rank or period.</p>
      ) : (
        <>
          {heroId ? <BuildByTier data={data} ctx={ctx} /> : null}
          <ItemTable data={data} ctx={ctx} />
        </>
      )}
    </div>
  );
}
