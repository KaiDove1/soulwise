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
      <section className="max-w-3xl space-y-4">
        <h1 className="display text-5xl uppercase md:text-6xl">Find the items that actually win.</h1>
        <p className="text-lg leading-relaxed text-ink/85">
          Item win rates mostly tell you who was already winning. Win Probability Added (WPA) asks a better question:
          on your hero, in your situation, how much more often do you win with this item than with something else at
          the same price?
        </p>
        <p className="text-sm text-muted">
          Based on {compact(w.matches)} matches and {compact(w.purchases)} purchases from {w.from} to {w.to}.{" "}
          <Link href="/method" className="underline hover:text-ink">How it works and how we check it</Link>.
        </p>
        <div className="flex flex-wrap gap-3 pt-1 text-sm">
          <Link href="/advisor" className="rounded-md bg-accent px-4 py-2.5 font-semibold text-bg transition-[filter] hover:brightness-110 active:brightness-95">What should I buy now?</Link>
          <Link href="/review" className="rounded-md border border-line px-4 py-2.5 transition-colors hover:border-muted hover:bg-raised">Review my match</Link>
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
