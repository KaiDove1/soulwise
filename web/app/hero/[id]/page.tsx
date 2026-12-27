/* eslint-disable @next/next/no-img-element */
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import Explorer from "@/components/Explorer";
import { ItemIcon, Wpa } from "@/components/bits";
import { getCtx } from "@/lib/ctx";
import { getHeroFile, getMeta } from "@/lib/data";
import { compact, DEFAULT_BAND, DEFAULT_WINDOW, slug } from "@/lib/site";

type Props = { params: Promise<{ id: string }> };
const heroOf = (id: string) => getMeta().heroes.find((h) => h.id === parseInt(id, 10));
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function generateStaticParams() {
  return getMeta().heroes.map((h) => ({ id: `${h.id}-${slug(h.name)}` }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const h = heroOf((await params).id);
  return h
    ? { title: `${h.name} build and item WPA`, description: `Best items for ${h.name} in Deadlock ranked by win probability added, with most-built comparisons at every price.` }
    : {};
}

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-[5.5rem]">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="num mt-0.5 text-xl font-bold leading-none">{children}</dd>
    </div>
  );
}

export default async function HeroPage({ params }: Props) {
  const meta = getMeta();
  const h = heroOf((await params).id);
  if (!h) notFound();
  const initial = getHeroFile(DEFAULT_WINDOW, DEFAULT_BAND, h.id);
  const tint = h.color || "var(--color-accent)";
  const items = new Map(meta.items.map((i) => [i.id, i]));
  // the standout pick: best WPA among items this hero actually buys
  const best = initial ? [...initial.items].filter((r) => r.pick >= 5 && (items.get(r.i)?.tier ?? 0) >= 3).sort((a, b) => b.b - a.b)[0] : undefined;
  const sorted = [...meta.heroes].sort((a, b) => a.name.localeCompare(b.name));
  const at = sorted.findIndex((x) => x.id === h.id);
  const prev = sorted[(at - 1 + sorted.length) % sorted.length];
  const next = sorted[(at + 1) % sorted.length];
  const wr = initial?.wr;
  return (
    <div>
      {/* character art behind the top of the page, fading into the page colour */}
      {h.bg || h.card ? (
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[620px] overflow-hidden lg:left-[232px]">
          <img src={h.bg || h.card} alt="" className="h-full w-full object-cover object-[70%_20%] opacity-55" />
          <div className="absolute inset-0" style={{ background: `linear-gradient(90deg, var(--color-bg) 0%, color-mix(in oklab, var(--color-bg) 82%, transparent) 38%, color-mix(in oklab, var(--color-bg) 25%, transparent) 100%)` }} />
          <div className="absolute inset-x-0 bottom-0 h-72 bg-gradient-to-b from-transparent to-[var(--color-bg)]" />
          <div className="absolute inset-0 mix-blend-soft-light" style={{ background: tint, opacity: 0.18 }} />
          {h.card ? (
            <img src={h.card} alt="" className="absolute right-[3%] top-12 hidden h-[500px] w-auto md:block"
              style={{ maskImage: "linear-gradient(to bottom, black 55%, transparent 96%)", WebkitMaskImage: "linear-gradient(to bottom, black 55%, transparent 96%)" }} />
          ) : null}
        </div>
      ) : null}

      <header className="pb-8 pt-2 lg:pb-10 lg:pt-6">
        <nav aria-label="Other heroes" className="mb-6 flex items-center gap-2 text-xs text-soft">
          <Link href="/" className="hover:text-ink hover:underline">Heroes</Link>
          <span aria-hidden="true" className="text-muted">/</span>
          <span className="text-ink">{h.name}</span>
          <span className="ml-auto flex gap-1.5">
            <Link href={`/hero/${prev.id}-${slug(prev.name)}`} className="chip bg-surface/80 px-2.5 py-1.5 transition-colors hover:border-edge" aria-label={`Previous hero: ${prev.name}`}>
              <span aria-hidden="true">‹</span> {prev.name}
            </Link>
            <Link href={`/hero/${next.id}-${slug(next.name)}`} className="chip bg-surface/80 px-2.5 py-1.5 transition-colors hover:border-edge" aria-label={`Next hero: ${next.name}`}>
              {next.name} <span aria-hidden="true">›</span>
            </Link>
          </span>
        </nav>

        <div className="max-w-xl md:max-w-[56%]">
          <div className="mb-3 flex flex-wrap items-center gap-1.5 text-xs font-semibold">
            {h.type ? (
              <span className="rounded-md px-2 py-1 text-bg" style={{ background: tint }}>{cap(h.type)}</span>
            ) : null}
            {[h.gun, ...(h.tags ?? [])].filter(Boolean).map((t) => (
              <span key={t} className="rounded-md border border-white/15 bg-black/35 px-2 py-1 text-soft backdrop-blur-sm">{t}</span>
            ))}
          </div>
          <h1 className="display text-6xl md:text-7xl">{h.name}</h1>
          {h.role ? <p className="mt-3 text-lg font-semibold" style={{ color: `color-mix(in oklab, ${tint} 55%, white)` }}>{h.role}</p> : null}
          {h.playstyle ? <p className="mt-2 leading-relaxed text-soft">{h.playstyle}</p> : null}
        </div>

        <dl className="mt-7 flex flex-wrap items-end gap-x-8 gap-y-4">
          {wr != null ? (
            <Stat label="Win rate">
              <span className={wr >= 51 ? "text-pos" : wr <= 49 ? "text-neg" : ""}>{wr.toFixed(1)}%</span>
            </Stat>
          ) : null}
          {initial ? <Stat label="Matches">{compact(initial.matches)}</Stat> : null}
          {h.health ? <Stat label="Base health">{Math.round(h.health)}</Stat> : null}
          {h.complexity ? (
            <Stat label="Complexity">
              <span className="flex gap-1 pt-1.5" role="img" aria-label={`${h.complexity} of 3`}>
                {[1, 2, 3].map((k) => (
                  <span key={k} className="h-2 w-6 rounded-full" style={{ background: k <= (h.complexity ?? 0) ? tint : "var(--color-edge)" }} />
                ))}
              </span>
            </Stat>
          ) : null}
          {best ? (
            <div className="flex items-center gap-3 rounded-xl border border-pos/30 bg-[color-mix(in_oklab,var(--color-pos)_9%,var(--color-surface))] px-3 py-2">
              <ItemIcon item={items.get(best.i)} size={36} />
              <div className="leading-tight">
                <div className="text-xs text-soft">Standout pick</div>
                <div className="font-bold">{items.get(best.i)?.name}</div>
              </div>
              <Wpa v={best.b} className="pl-2 text-2xl font-bold" />
            </div>
          ) : null}
        </dl>
      </header>

      <Explorer heroId={h.id} initial={initial} ctx={getCtx()} />
    </div>
  );
}
