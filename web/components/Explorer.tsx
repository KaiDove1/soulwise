"use client";
import { Fragment, useEffect, useMemo, useState } from "react";
import type { Hero, HeroFile, Item, ItemRow, VsFile, WindowMeta } from "@/lib/types";
import { compact, DEFAULT_BAND, DEFAULT_WINDOW, fmt } from "@/lib/site";
import { useQuery } from "@/lib/url";
import { ItemIcon, Verdict, Wpa, WpaBar } from "./bits";

/** A row after the opponent filter: `shift` is what the chosen enemies add to the usual WPA. */
export type Row = ItemRow & { shift?: number };
export const MAX_ENEMIES = 6;
export type View = Omit<HeroFile, "items"> & { items: Row[] };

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

/** Per-enemy shifts for one hero, fetched only once an opponent is chosen. */
export function useVsFile(heroId: number, w: number, band: string, enabled: boolean) {
  const key = `w${w}/${band}/v${heroId}`;
  const [got, setGot] = useState<{ key: string; data: VsFile | null } | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    fetch(`/data/${key}.json`)
      .then((r) => (r.ok ? (r.json() as Promise<VsFile>) : null))
      .catch(() => null)
      .then((data) => {
        if (live) setGot({ key, data });
      });
    return () => {
      live = false;
    };
  }, [key, enabled]);
  const ready = enabled && got?.key === key;
  return { vs: ready ? got!.data : null, loading: enabled && !ready };
}

/** WPA against the chosen enemies: the usual value plus each enemy's shift. Shifts are added, which is an
 *  approximation, and their uncertainty is added too, so the range widens with every enemy picked. */
export function againstEnemies(data: HeroFile, vs: VsFile | null, enemies: number[]): View {
  if (!vs || enemies.length === 0) return data;
  const cols = enemies.map((e) => vs.enemies.indexOf(e)).filter((c) => c >= 0);
  const items = data.items.map((r): Row => {
    const m = vs.items[r.i];
    let shift = 0;
    let varSum = ((r.hi - r.lo) / 3.92) ** 2;
    if (m) {
      for (const c of cols) {
        const d = m[0][c];
        const sd = m[1][c];
        if (d != null && sd != null) {
          shift += d / 100;
          varSum += (sd / 100) ** 2;
        }
      }
    }
    const b = r.b + shift;
    const sd = Math.sqrt(varSum);
    const z = sd > 0 ? Math.abs(b) / sd : 0;
    const lvl = z >= 1.96 && Math.abs(b) >= 0.5 ? 2 : z >= 1.28 && Math.abs(b) >= 0.25 ? 1 : 0;
    return { ...r, b, lo: b - 1.96 * sd, hi: b + 1.96 * sd, v: (b > 0 ? lvl : -lvl) as ItemRow["v"], shift };
  });
  return { ...data, items };
}

/** Opponent filter: a control in the filter bar that opens a hero grid. Picked heroes show as removable chips. */
export function OpponentPicker({ ctx, heroId, enemies, setEnemies }: { ctx: Ctx; heroId: number; enemies: number[]; setEnemies: (e: number[]) => void }) {
  const [open, setOpen] = useState(false);
  const toggle = (id: number) =>
    setEnemies(enemies.includes(id) ? enemies.filter((x) => x !== id) : enemies.length < MAX_ENEMIES ? [...enemies, id] : enemies);
  const full = enemies.length >= MAX_ENEMIES;
  const heroOf = (id: number) => ctx.heroes.find((h) => h.id === id);
  const list = useMemo(() => ctx.heroes.filter((h) => h.id !== heroId).sort((x, y) => x.name.localeCompare(y.name)), [ctx.heroes, heroId]);
  return (
    <div className="w-full space-y-2">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-muted">Against</span>
        <button onClick={() => setOpen(!open)} aria-expanded={open} aria-controls="opponent-grid"
          className={`flex items-center gap-2 rounded-md border px-3 py-[7px] transition-colors ${
            open ? "border-accent bg-raised" : "border-line bg-raised hover:border-muted"
          }`}>
          {enemies.length ? "Add or change" : "Any opponent"}
          <svg viewBox="0 0 10 6" width="10" height="6" aria-hidden="true" className={`transition-transform ${open ? "rotate-180" : ""}`}>
            <path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" />
          </svg>
        </button>
        {enemies.map((id) => {
          const h = heroOf(id);
          return h ? (
            <button key={id} onClick={() => toggle(id)} aria-label={`Remove ${h.name}`}
              className="flex items-center gap-1.5 rounded-md border border-accent/70 bg-accent/15 py-0.5 pl-0.5 pr-2 transition-colors hover:bg-accent/25">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {h.img ? <img src={h.img} alt="" width={26} height={26} className="rounded" /> : null}
              {h.name}
              <span aria-hidden="true" className="text-muted">×</span>
            </button>
          ) : null;
        })}
        {enemies.length > 1 ? (
          <button onClick={() => setEnemies([])} className="px-1 text-xs text-accent hover:underline">Clear all</button>
        ) : null}
      </div>
      {open ? (
        <div id="opponent-grid" className="card p-3">
          <p className="mb-2 text-xs text-muted">
            Pick up to {MAX_ENEMIES} enemy heroes. Items are re-ranked for games against them.
            {full ? " That is the maximum: remove one to add another." : ""}
          </p>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8">
            {list.map((h) => {
              const on = enemies.includes(h.id);
              return (
                <button key={h.id} onClick={() => toggle(h.id)} aria-pressed={on} disabled={!on && full}
                  className={`flex min-w-0 items-center gap-2 rounded-md border p-1 pr-2 text-left text-xs transition-colors ${
                    on ? "border-accent bg-accent/15 text-ink" : "border-line text-muted hover:border-muted hover:bg-raised hover:text-ink disabled:opacity-40 disabled:hover:border-line disabled:hover:bg-transparent"
                  }`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {h.img ? <img src={h.img} alt="" width={28} height={28} className="shrink-0 rounded" loading="lazy" /> : null}
                  <span className="min-w-0 truncate">{h.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function Filters({ ctx, w, band, setW, setBand }: { ctx: Ctx; w: number; band: string; setW: (n: number) => void; setBand: (s: string) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-3 text-sm">
      <label className="flex items-center gap-2 text-muted">
        Period
        <select value={w} onChange={(e) => setW(+e.target.value)}>
          {ctx.windows.map((x) => (
            <option key={x.days} value={x.days}>Last {x.days} days{x.n_days < x.days ? ` (${x.n_days} so far)` : ""}</option>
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
      <h4 className="mb-2 text-sm font-medium text-ink">{title}</h4>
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
        <h4 className="mb-2 text-sm font-medium text-ink">Shift against enemy heroes</h4>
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

export function ItemTable({ data, ctx, showShift = false }: { data: View; ctx: Ctx; showShift?: boolean }) {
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
              className={`num px-3 py-1.5 transition-colors ${tier === t ? "bg-accent font-medium text-bg" : "text-muted hover:bg-raised hover:text-ink"}`}>
              {t ? `${(800 * 2 ** (t - 1)).toLocaleString()}` : "All prices"}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-muted">
          <input type="checkbox" checked={minPick} onChange={(e) => setMinPick(e.target.checked)} />
          Hide rarely bought
        </label>
        <span className="ml-auto text-xs text-muted">{rows.length} items · select a row for detail</span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-sm">
          <thead>
            <tr className="bg-raised/60 text-left text-xs text-muted">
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
              {showShift ? (
                <th className="px-2 py-2 text-right font-medium" title="How much the chosen enemy heroes move this item's WPA away from its usual value.">vs picks</th>
              ) : null}
              <th className="px-3 py-2 text-right font-medium">Verdict</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={11} className="px-3 py-8 text-center text-muted">
                  No items match. Try another price, or untick “Hide rarely bought”.
                </td>
              </tr>
            ) : null}
            {rows.map((r) => {
              const it = items.get(r.i);
              return (
                <Fragment key={r.i}>
                  <tr onClick={() => setOpen(open === r.i ? null : r.i)}
                    aria-expanded={open === r.i}
                    className={`row cursor-pointer border-t border-line/70 transition-colors hover:bg-raised ${open === r.i ? "bg-raised" : ""}`}>
                    <td className="px-3 py-1.5">
                      <span className="flex items-center gap-2">
                        <ItemIcon item={it} />
                        <button className="min-w-0 truncate text-left font-medium hover:underline" aria-label={`${it?.name ?? r.i}: show detail`}>{it?.name ?? r.i}</button>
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
                    {showShift ? <td className="px-2 py-1.5 text-right"><Wpa v={r.shift ?? 0} className="opacity-80" /></td> : null}
                    <td className="px-3 py-1.5 text-right"><Verdict v={r.v} /></td>
                  </tr>
                  {open === r.i ? (
                    <tr>
                      <td colSpan={showShift ? 11 : 10}><Detail row={r} ctx={ctx} /></td>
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

export function BuildByTier({ data, ctx }: { data: View; ctx: Ctx }) {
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
            <h3 className="display mb-3 text-xl">{(800 * 2 ** (t - 1)).toLocaleString()} souls</h3>
            <p className="mb-1.5 text-xs text-muted">Most built</p>
            {list(popular)}
            <p className="mb-1.5 mt-4 text-xs text-accent">Highest WPA</p>
            {best.length ? list(best) : <p className="text-sm text-muted">Not enough data.</p>}
          </section>
        );
      })}
    </div>
  );
}

export default function Explorer({ heroId, initial, ctx }: { heroId: number; initial: HeroFile | null; ctx: Ctx }) {
  const [q, setQ] = useQuery();
  const w = ctx.windows.some((x) => x.days === Number(q.get("days"))) ? Number(q.get("days")) : DEFAULT_WINDOW;
  const band = q.get("rank") && q.get("rank")! in ctx.bands ? q.get("rank")! : DEFAULT_BAND;
  const vsParam = q.get("vs") ?? "";
  const enemies = useMemo(
    () => vsParam.split(".").map(Number).filter((id) => id !== heroId && ctx.heroes.some((h) => h.id === id)).slice(0, MAX_ENEMIES),
    [vsParam, heroId, ctx.heroes],
  );
  const setW = (n: number) => setQ({ days: n === DEFAULT_WINDOW ? null : String(n) });
  const setBand = (b: string) => setQ({ rank: b === DEFAULT_BAND ? null : b });
  const setEnemies = (e: number[]) => setQ({ vs: e.join(".") });
  const { data, loading } = useHeroFile(heroId, initial, w, band);
  const { vs, loading: vsLoading } = useVsFile(heroId, w, band, heroId > 0 && enemies.length > 0);
  const view = useMemo(() => (data ? againstEnemies(data, vs, enemies) : null), [data, vs, enemies]);
  const filtered = enemies.length > 0 && !!vs;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Filters ctx={ctx} w={w} band={band} setW={setW} setBand={setBand} />
        {data ? (
          <p className="text-sm text-muted">
            {data.matches.toLocaleString()} {heroId ? "matches" : "player-matches"}
            {data.wr != null ? `, ${data.wr.toFixed(1)}% win rate` : ""}
          </p>
        ) : null}
      </div>
      {heroId ? <OpponentPicker ctx={ctx} heroId={heroId} enemies={enemies} setEnemies={setEnemies} /> : null}
      <div className={`space-y-6 transition-opacity ${loading || vsLoading ? "opacity-60" : ""}`} aria-busy={loading || vsLoading}>
        {!view ? (
          <p className="card p-6 text-muted">Not enough matches for this filter. Try a wider rank or period.</p>
        ) : (
          <>
            {heroId ? <BuildByTier data={view} ctx={ctx} /> : null}
            <ItemTable data={view} ctx={ctx} showShift={filtered} />
          </>
        )}
      </div>
    </div>
  );
}
