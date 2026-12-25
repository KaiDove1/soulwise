/* eslint-disable @next/next/no-img-element */
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Explorer from "@/components/Explorer";
import { getCtx } from "@/lib/ctx";
import { getHeroFile, getMeta } from "@/lib/data";
import { DEFAULT_BAND, DEFAULT_WINDOW, slug } from "@/lib/site";

type Props = { params: Promise<{ id: string }> };
const heroOf = (id: string) => getMeta().heroes.find((h) => h.id === parseInt(id, 10));

export function generateStaticParams() {
  return getMeta().heroes.map((h) => ({ id: `${h.id}-${slug(h.name)}` }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const h = heroOf((await params).id);
  return h
    ? { title: `${h.name} build and item WPA`, description: `Best items for ${h.name} in Deadlock ranked by win probability added, with most-built comparisons at every price.` }
    : {};
}

export default async function HeroPage({ params }: Props) {
  const h = heroOf((await params).id);
  if (!h) notFound();
  const initial = getHeroFile(DEFAULT_WINDOW, DEFAULT_BAND, h.id);
  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        {h.img ? <img src={h.img} alt="" width={52} height={52} className="rounded-md" /> : null}
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{h.name} items</h1>
          <p className="text-sm text-muted">Most built versus highest win probability added, at each price.</p>
        </div>
      </div>
      <Explorer heroId={h.id} initial={initial} ctx={getCtx()} />
    </div>
  );
}
