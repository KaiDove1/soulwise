import Link from "next/link";
import { getCards, getMeta } from "@/lib/data";
import { compact, DEFAULT_BAND, DEFAULT_WINDOW, slug } from "@/lib/site";
import { Wpa } from "@/components/bits";
import HeroGrid from "@/components/HeroGrid";

export default function Home() {
  const meta = getMeta();
  const cards = getCards(DEFAULT_WINDOW, DEFAULT_BAND);
  const heroes = new Map(meta.heroes.map((h) => [h.id, h]));
  const items = new Map(meta.items.map((i) => [i.id, i]));
  // the five heroes whose most-built late item trails their best one by the widest margin
  const gaps = cards
    .filter((c) => c.pop && c.best && c.pop[0] !== c.best[0] && heroes.has(c.id))
    .sort((a, b) => b.best![1] - b.pop![1] - (a.best![1] - a.pop![1]))
    .slice(0, 5)
    .map((c) => ({ c, h: heroes.get(c.id)! }));
  const w = meta.windows.find((x) => x.days === DEFAULT_WINDOW) ?? meta.windows[0];
  return (
    <div className="space-y-10">
      <section className="grid items-center gap-8 pt-4 lg:grid-cols-[1.1fr_1fr] lg:gap-12 lg:pt-10">
        <div className="space-y-5">
          <h1 className="display text-5xl md:text-6xl">Find the items that actually win</h1>
          <p className="max-w-lg text-lg leading-relaxed text-soft">
            Win rates mostly show who was already ahead.{" "}
            <Link href="/method" className="font-medium text-pos hover:underline">Win Probability Added</Link> shows how
            much an item changes your chance of winning, on your hero, at the same price.
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            <Link href="/advisor" className="rounded-xl bg-accent px-5 py-3 font-semibold text-bg transition-[filter,scale] hover:brightness-110 active:scale-[0.98]">What should I buy now?</Link>
            <Link href="/review" className="chip px-5 py-3 font-medium transition-colors hover:border-edge">Review my match</Link>
          </div>
          <p className="num text-xs text-muted">
            {compact(w.matches)} matches and {compact(w.purchases)} purchases, {w.from} to {w.to}
          </p>
        </div>
        <div className="card overflow-hidden">
          <div className="flex items-baseline border-b border-line bg-raised/50 px-4 py-3">
            <h2 className="mr-auto font-medium">Where the popular build loses most</h2>
            <span className="text-xs text-muted">WPA, most built vs best</span>
          </div>
          <ul>
            {gaps.map(({ c, h }) => (
              <li key={c.id} className="border-t border-line first:border-t-0">
                <Link href={`/hero/${c.id}-${slug(h.name)}`} className="flex items-center gap-3 px-4 py-2 transition-colors hover:bg-raised">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {h.img ? <img src={h.img} alt="" width={36} height={36} className="rounded-lg" /> : null}
                  <span className="min-w-0 flex-1 leading-tight">
                    <span className="block font-medium">{h.name}</span>
                    <span className="block truncate text-xs text-muted">
                      {items.get(c.pop![0])?.name} instead of {items.get(c.best![0])?.name}
                    </span>
                  </span>
                  <Wpa v={c.pop![1]} className="text-xs" />
                  <Wpa v={c.best![1]} className="w-14 text-right text-base font-semibold" />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>
      <section>
        <h2 className="display mb-1 text-3xl">Heroes</h2>
        <p className="mb-4 text-sm text-muted">
          For each hero: the most-bought 3,200+ soul item next to the one with the highest WPA.
        </p>
        <HeroGrid cards={cards} heroes={meta.heroes} items={meta.items} />
      </section>
    </div>
  );
}
