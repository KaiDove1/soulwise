import type { Metadata } from "next";
import Advisor from "@/components/Advisor";
import { getCtx } from "@/lib/ctx";

export const metadata: Metadata = {
  title: "Buy advisor",
  description: "Pick your hero, souls, game state and the enemy team. See which Deadlock item adds the most win probability right now.",
};

export default function Page() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">What should I buy now?</h1>
        <p className="max-w-3xl text-sm text-muted">
          Tell us the situation. Items at your price are ranked by win probability added for this hero, adjusted for
          timing, whether you are ahead or behind, and who you are playing against.
        </p>
      </div>
      <Advisor ctx={getCtx()} />
    </div>
  );
}
