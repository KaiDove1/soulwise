import type { Metadata } from "next";
import Review from "@/components/Review";
import { getCtx } from "@/lib/ctx";

export const metadata: Metadata = {
  title: "Match review",
  description: "Enter a Deadlock match ID and see what each item purchase was worth, and what the stronger buy would have been.",
};

export default function Page() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Match review</h1>
        <p className="max-w-3xl text-sm text-muted">
          Enter a match ID, pick a player, and see each purchase next to the best alternative at the same price for
          that hero, time and game state. No login. The match is fetched from deadlock-api.com by your browser.
        </p>
      </div>
      <Review ctx={getCtx()} />
    </div>
  );
}
