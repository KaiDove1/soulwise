/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { getCards, getMeta } from "@/lib/data";
import { compact, DEFAULT_BAND, DEFAULT_WINDOW, slug } from "@/lib/site";
import { ItemIcon, Wpa } from "@/components/bits";

export default function Home() {
  const meta = getMeta();
  const cards = getCards(DEFAULT_WINDOW, DEFAULT_BAND);
  const items = new Map(meta.items.map((i) => [i.id, i]));
  const heroes = new Map(meta.heroes.map((h) => [h.id, h]));
  const w = meta.windows.find((x) => x.days === DEFAULT_WINDOW) ?? meta.windows[0];
  const sorted = [...cards].sort((a, b) => (heroes.get(a.id)?.name ?? "").localeCompare(heroes.get(b.id)?.name ?? ""));
  return (
    <div className="space-y-10">
      <section className="max-w-3xl space-y-4">
        <h1 className="text-3xl font-semibold tracking-tight md:text-4xl">Find the items that actually win.</h1>
        <p className="text-lg leading-relaxed text-muted">
          Item win rates mostly tell you who was already winning. Win Probability Added (WPA) asks a better question:
          on your hero, in your situation, how much more often do you win with this item than with something else at
          the same price?
        </p>
        <p className="text-sm text-muted">
          Based on {compact(w.matches)} matches and {compact(w.purchases)} purchases from {w.from} to {w.to}.{" "}
          <Link href="/method" className="underline hover:text-ink">How it works and how we check it</Link>.
        </p>
        <div className="flex flex-wrap gap-3 pt-1 text-sm">
          <Link href="/advisor" className="rounded-md bg-accent px-4 py-2 font-medium text-bg hover:brightness-110">What should I buy now?</Link>
          <Link href="/review" className="rounded-md border border-line px-4 py-2 hover:bg-raised">Review my match</Link>
        </div>
      </section>
      <section>
        <h2 className="mb-1 text-xl font-semibold">Heroes</h2>
        <p className="mb-4 text-sm text-muted">
          For each hero: the most-bought 3,200+ soul item next to the one with the highest WPA.
        </p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {sorted.map((c) => {
            const h = heroes.get(c.id);
            if (!h) return null;
            const same = c.pop && c.best && c.pop[0] === c.best[0];
            return (
              <Link key={c.id} href={`/hero/${c.id}-${slug(h.name)}`} className="card block p-3 hover:border-accent/60">
                <div className="mb-3 flex items-center gap-3">
                  {h.img ? <img src={h.img} alt="" width={36} height={36} className="rounded" loading="lazy" /> : null}
                  <div>
                    <div className="font-medium">{h.name}</div>
                    <div className="num text-xs text-muted">{c.wr?.toFixed(1)}% win rate · {compact(c.matches)} matches</div>
                  </div>
                </div>
                <dl className="space-y-1.5 text-sm">
                  {c.pop ? (
                    <div className="flex items-center gap-2">
                      <dt className="w-24 shrink-0 text-xs text-muted">Most built</dt>
                      <dd className="flex min-w-0 flex-1 items-center gap-2">
                        <ItemIcon item={items.get(c.pop[0])} size={22} />
                        <span className="truncate">{items.get(c.pop[0])?.name}</span>
                        <span className="ml-auto"><Wpa v={c.pop[1]} /></span>
                      </dd>
                    </div>
                  ) : null}
                  {c.best ? (
                    <div className="flex items-center gap-2">
                      <dt className="w-24 shrink-0 text-xs text-accent">Highest WPA</dt>
                      <dd className="flex min-w-0 flex-1 items-center gap-2">
                        <ItemIcon item={items.get(c.best[0])} size={22} />
                        <span className="truncate">{same ? "Same item" : items.get(c.best[0])?.name}</span>
                        <span className="ml-auto"><Wpa v={c.best[1]} /></span>
                      </dd>
                    </div>
                  ) : null}
                </dl>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}
