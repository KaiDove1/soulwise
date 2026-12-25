import type { Metadata } from "next";
import Explorer from "@/components/Explorer";
import { getCtx } from "@/lib/ctx";
import { getHeroFile } from "@/lib/data";
import { DEFAULT_BAND, DEFAULT_WINDOW } from "@/lib/site";

export const metadata: Metadata = {
  title: "All items by win probability added",
  description: "Every Deadlock shop item ranked by matched win probability added across all heroes.",
};

export default function ItemsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">All items</h1>
        <p className="max-w-3xl text-sm text-muted">
          Across every hero. Each purchase is still compared only with same-price purchases on the same hero, so a
          strong item on a few heroes shows up here without being diluted by who tends to buy it.
        </p>
      </div>
      <Explorer heroId={0} initial={getHeroFile(DEFAULT_WINDOW, DEFAULT_BAND, 0)} ctx={getCtx()} />
    </div>
  );
}
