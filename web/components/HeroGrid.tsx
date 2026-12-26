"use client";
/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { useMemo, useState } from "react";
import type { Hero, HeroCard, Item } from "@/lib/types";
import { compact, slug } from "@/lib/site";
import { ItemIcon, Wpa } from "./bits";

type Sort = "name" | "wr" | "matches" | "gain";
const SORTS: [Sort, string][] = [["name", "Name"], ["wr", "Win rate"], ["matches", "Most played"], ["gain", "Biggest build gain"]];

export default function HeroGrid({ cards, heroes, items }: { cards: HeroCard[]; heroes: Hero[]; items: Item[] }) {
  const [text, setText] = useState("");
  const [sort, setSort] = useState<Sort>("name");
  const heroOf = useMemo(() => new Map(heroes.map((h) => [h.id, h])), [heroes]);
  const itemOf = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  const gain = (c: HeroCard) => (c.best && c.pop ? c.best[1] - c.pop[1] : 0);
  const list = useMemo(() => {
    const t = text.trim().toLowerCase();
    const l = cards.filter((c) => heroOf.has(c.id) && (!t || heroOf.get(c.id)!.name.toLowerCase().includes(t)));
    return l.sort((a, b) =>
      sort === "name" ? heroOf.get(a.id)!.name.localeCompare(heroOf.get(b.id)!.name)
      : sort === "wr" ? (b.wr ?? 0) - (a.wr ?? 0)
      : sort === "matches" ? b.matches - a.matches
      : gain(b) - gain(a));
  }, [cards, heroOf, text, sort]);
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <input type="text" value={text} onChange={(e) => setText(e.target.value)} placeholder="Find a hero…" aria-label="Find a hero"
          className="w-full sm:w-64" autoComplete="off" spellCheck={false} />
        <label className="flex items-center gap-2 text-sm text-muted">
          Sort
          <select value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
            {SORTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </label>
        <span className="num ml-auto text-xs text-muted">{list.length} heroes</span>
      </div>
      {list.length === 0 ? (
        <p className="card p-6 text-muted">
          No hero matches “{text}”. <button className="text-accent hover:underline" onClick={() => setText("")}>Show all heroes</button>
        </p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((c) => {
            const h = heroOf.get(c.id)!;
            const same = c.pop && c.best && c.pop[0] === c.best[0];
            const wr = c.wr ?? 50;
            return (
              <Link key={c.id} href={`/hero/${c.id}-${slug(h.name)}`}
                className="card group flex overflow-hidden transition-colors hover:border-edge">
                <div className="relative w-[88px] shrink-0 self-stretch overflow-hidden bg-raised">
                  {h.card || h.img ? (
                    <img src={h.card || h.img} alt="" loading="lazy"
                      className="absolute inset-0 h-full w-full object-cover object-top transition-transform duration-300 group-hover:scale-105" />
                  ) : null}
                  <div className="absolute inset-y-0 right-0 w-8 bg-gradient-to-r from-transparent to-[var(--color-surface)]" />
                </div>
                <div className="min-w-0 flex-1 p-3">
                  <div className="truncate text-base font-bold leading-tight">{h.name}</div>
                  <div className="num mb-2 text-xs text-muted">{wr.toFixed(1)}% win rate, {compact(c.matches)} matches</div>
                  {c.pop ? (
                    <div className="flex items-center gap-2 px-2 py-1">
                      <ItemIcon item={itemOf.get(c.pop[0])} size={26} />
                      <span className="min-w-0 flex-1 leading-tight">
                        <span className="block text-[11px] text-muted">Most built</span>
                        <span className="block truncate font-semibold">{itemOf.get(c.pop[0])?.name}</span>
                      </span>
                      <Wpa v={c.pop[1]} className="text-xs" />
                    </div>
                  ) : null}
                  {c.best ? (
                    <div className="mt-1 flex items-center gap-2 rounded-lg border border-pos/30 bg-pos/[0.07] px-2 py-1">
                      <ItemIcon item={itemOf.get(c.best[0])} size={26} />
                      <span className="min-w-0 flex-1 leading-tight">
                        <span className="block text-[11px] text-soft">Highest WPA</span>
                        <span className="block truncate font-semibold">{same ? "Same item" : itemOf.get(c.best[0])?.name}</span>
                      </span>
                      <Wpa v={c.best[1]} className="text-base font-bold" />
                    </div>
                  ) : null}
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
