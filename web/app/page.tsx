import Link from "next/link";
import { getCards, getMeta } from "@/lib/data";
import { compact, DEFAULT_BAND, DEFAULT_WINDOW } from "@/lib/site";
import HeroGrid from "@/components/HeroGrid";

export default function Home() {
  const meta = getMeta();
  const cards = getCards(DEFAULT_WINDOW, DEFAULT_BAND);
  const w = meta.windows.find((x) => x.days === DEFAULT_WINDOW) ?? meta.windows[0];
  return (
    <div className="space-y-10">
      <section className="mx-auto max-w-2xl space-y-5 pb-2 pt-6 text-center lg:pt-12">
        <h1 className="display text-5xl md:text-6xl">Find the items that actually win.</h1>
        <p className="text-lg leading-relaxed text-soft">
          Win rates mostly show who was already ahead.{" "}
          <Link href="/method" className="font-semibold text-pos hover:underline">Win Probability Added</Link> shows how
          much an item changes your chance of winning, on your hero, at the same price.
        </p>
        <div className="flex flex-wrap justify-center gap-2 pt-1">
          <Link href="/advisor" className="rounded-xl bg-accent px-5 py-2.5 font-bold text-bg transition-[filter] hover:brightness-110 active:brightness-95">What should I buy now?</Link>
          <Link href="/review" className="chip px-5 py-2.5 font-semibold transition-colors hover:border-edge">Review my match</Link>
        </div>
        <p className="num text-xs text-muted">
          {compact(w.matches)} matches and {compact(w.purchases)} purchases, {w.from} to {w.to}
        </p>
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
