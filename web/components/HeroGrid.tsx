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
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {list.map((c) => {
            const h = heroOf.get(c.id)!;
            const same = c.pop && c.best && c.pop[0] === c.best[0];
            const wr = c.wr ?? 50;
            return (
              <Link key={c.id} href={`/hero/${c.id}-${slug(h.name)}`}
                className="card group block p-3 transition-colors hover:border-accent/70 hover:bg-raised/40">
                <div className="mb-3 flex items-center gap-3">
                  {h.img ? <img src={h.img} alt="" width={44} height={44} className="rounded-md bg-raised" loading="lazy" /> : null}
                  <div className="min-w-0 flex-1">
                    <div className="display truncate text-xl group-hover:text-accent">{h.name}</div>
                    <div className="num text-xs text-muted">
                      <span className={wr >= 51 ? "text-pos" : wr <= 49 ? "text-neg" : ""}>{wr.toFixed(1)}%</span> win rate · {compact(c.matches)} matches
                    </div>
                  </div>
                </div>
                <dl className="space-y-1.5 text-sm">
                  {c.pop ? (
                    <div className="flex items-center gap-2">
                      <dt className="w-[4.5rem] shrink-0 text-xs text-muted">Most built</dt>
                      <dd className="flex min-w-0 flex-1 items-center gap-2">
                        <ItemIcon item={itemOf.get(c.pop[0])} size={22} />
                        <span className="min-w-0 truncate">{itemOf.get(c.pop[0])?.name}</span>
                        <span className="ml-auto"><Wpa v={c.pop[1]} /></span>
                      </dd>
                    </div>
                  ) : null}
                  {c.best ? (
                    <div className="flex items-center gap-2">
                      <dt className="w-[4.5rem] shrink-0 text-xs text-accent">Best WPA</dt>
                      <dd className="flex min-w-0 flex-1 items-center gap-2">
                        <ItemIcon item={itemOf.get(c.best[0])} size={22} />
                        <span className="min-w-0 truncate">{same ? "Same item" : itemOf.get(c.best[0])?.name}</span>
                        <span className="ml-auto"><Wpa v={c.best[1]} /></span>
                      </dd>
                    </div>
                  ) : null}
                </dl>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
