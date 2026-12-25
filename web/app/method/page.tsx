import type { Metadata } from "next";
import { getMeta } from "@/lib/data";
import { SITE_NAME } from "@/lib/site";

export const metadata: Metadata = { title: "Method and validation", description: "How win probability added is computed and the checks it has to pass." };

const pct = (x: number, d = 1) => `${(x * 100).toFixed(d)}%`;

export default function Method() {
  const meta = getMeta();
  const v = meta.validation ?? {};
  const rel = v.reliability ?? [];
  return (
    <div className="prose-body">
      <h1 className="mb-4 text-3xl font-semibold tracking-tight">Method and validation</h1>
      <p>
        An item&apos;s win rate mixes two things: what the item does, and who buys it. Expensive items are bought by
        players who are already ahead, so they look strong. Catch-up items look weak. {SITE_NAME} separates the two.
      </p>

      <h2>1. A win-probability model</h2>
      <p>
        For every shop purchase we rebuild the game state one second earlier: game time, both teams&apos; net worth and
        levels at the last snapshot, the exact value of every inventory, deaths, players currently dead, objectives
        lost, mid-boss claims, both drafts, the buyer&apos;s own hero and wealth, the price being paid, and the match rank.
        A gradient-boosted model turns that state into the buyer&apos;s chance of winning. The buyer&apos;s specific item is
        never an input.
      </p>
      <p>
        Matches are split in two halves. The model that scores a match was trained only on the other half, so every
        prediction is out of sample.
      </p>

      <h2>2. Residuals</h2>
      <p>
        Each purchase gets a residual: 1 if the buyer won, 0 if not, minus the predicted chance. Averaged over many
        purchases, this is the &quot;raw gap&quot; column. It matches the definition used by Coachless for League of Legends.
      </p>

      <h2>3. Matched comparison (the WPA shown)</h2>
      <p>
        The headline number compares each purchase only with other items of the same price, bought on the same hero,
        in the same purchase-time bucket and the same pre-buy win-chance bucket. So WPA answers: at this moment, with
        these souls, was this the better buy? An item almost everyone buys will sit near zero, because there is little
        else to compare it with.
      </p>

      <h2>4. Shrinkage and ranges</h2>
      <p>
        Small samples are pulled toward better-measured averages: item, then item on a hero, then item on a hero in a
        situation. Every number carries a 95% range. On the all-heroes page the range is widened for teammates
        who buy the same item in one match{v.design_effect ? ` (variance factor ${v.design_effect.toFixed(2)})` : ""}.
        &quot;Helps&quot; and &quot;Hurts&quot; need two things: a range that excludes zero and an effect of at least half a
        percentage point. With millions of purchases almost everything is statistically detectable, so size matters
        too. Matchup shifts against single enemy heroes are small on average and are shown only when the evidence
        is strong.
      </p>

      <h2>5. What it is not</h2>
      <ul>
        <li>It is an association after adjusting for game state, not proof of cause. Players choose situational items for reasons the model cannot see, which favours situational items.</li>
        <li>Items bought together share credit. WPAs of several items do not add up.</li>
        <li>Net-worth snapshots arrive every 3 to 5 minutes, so the state between them is estimated from purchases and events.</li>
      </ul>

      <h2>Validation</h2>
      {v.model ? (
        <>
          <p>
            Checked on {v.model.purchases.toLocaleString()} out-of-sample purchases
            {v.days?.length ? ` from ${v.days[0]} to ${v.days[v.days.length - 1]}` : ""}.
          </p>
          <div className="card my-4 grid max-w-3xl grid-cols-2 gap-4 p-4 sm:grid-cols-4">
            {[
              ["Accuracy", pct(v.model.accuracy)],
              ["Calibration error", pct(v.model.ece, 2)],
              ["Log loss", v.model.log_loss.toFixed(3)],
              ["Brier score", v.model.brier.toFixed(3)],
            ].map(([k, val]) => (
              <div key={k}>
                <div className="text-xs text-muted">{k}</div>
                <div className="num text-xl">{val}</div>
              </div>
            ))}
          </div>
          <h2>Calibration</h2>
          <p>When the model says 70%, buyers should win about 70% of the time. Points on the diagonal mean it does.</p>
          <svg viewBox="0 0 320 320" className="my-3 w-full max-w-sm" role="img" aria-label="Reliability curve: predicted versus actual win rate">
            <rect x="40" y="10" width="270" height="270" fill="none" stroke="var(--color-line)" />
            <line x1="40" y1="280" x2="310" y2="10" stroke="var(--color-line)" strokeDasharray="4 4" />
            <polyline fill="none" stroke="var(--color-accent)" strokeWidth="2"
              points={rel.map(([p, w]) => `${40 + p * 270},${280 - w * 270}`).join(" ")} />
            {rel.map(([p, w], k) => <circle key={k} cx={40 + p * 270} cy={280 - w * 270} r="2.5" fill="var(--color-accent)" />)}
            <text x="175" y="308" textAnchor="middle" fontSize="11" fill="var(--color-muted)">Predicted win chance</text>
            <text x="14" y="145" textAnchor="middle" fontSize="11" fill="var(--color-muted)" transform="rotate(-90 14 145)">Actual win rate</text>
            {[0, 0.5, 1].map((t) => (
              <g key={t}>
                <text x={40 + t * 270} y="293" textAnchor="middle" fontSize="10" fill="var(--color-muted)">{t * 100}%</text>
                <text x="35" y={283 - t * 270} textAnchor="end" fontSize="10" fill="var(--color-muted)">{t * 100}%</text>
              </g>
            ))}
          </svg>
          <h2>Accuracy by game minute</h2>
          <p>The bar to beat is the simplest rule: the richer team wins.</p>
          <div className="card my-3 max-w-2xl overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-muted">
                  <th className="px-3 py-2 font-medium">Minute</th>
                  <th className="px-3 py-2 text-right font-medium">Model</th>
                  <th className="px-3 py-2 text-right font-medium">Richer team wins</th>
                  <th className="px-3 py-2 text-right font-medium">Calibration error</th>
                  <th className="px-3 py-2 text-right font-medium">Purchases</th>
                </tr>
              </thead>
              <tbody>
                {(v.by_minute ?? []).map((r) => (
                  <tr key={r.minute} className="border-t border-line/70">
                    <td className="px-3 py-1.5">{r.minute}{r.minute >= 40 ? "+" : `–${r.minute + 5}`}</td>
                    <td className="num px-3 py-1.5 text-right">{pct(r.accuracy)}</td>
                    <td className="num px-3 py-1.5 text-right text-muted">{pct(r.richer_team)}</td>
                    <td className="num px-3 py-1.5 text-right text-muted">{pct(r.ece, 2)}</td>
                    <td className="num px-3 py-1.5 text-right text-muted">{r.n.toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <h2>Checks against fooling ourselves</h2>
          <ul>
            {v.tier_residual ? (
              <li>
                <strong>Price control.</strong> Ignoring which item was bought, the average residual by price should be zero.
                Measured: {v.tier_residual.filter((t) => t.tier > 0).map((t) => `tier ${t.tier}: ${t.mean_pp > 0 ? "+" : ""}${t.mean_pp.toFixed(2)}`).join(", ")} points.
              </li>
            ) : null}
            {v.placebo ? (
              <li>
                <strong>Placebo.</strong> Shuffling item labels inside each comparison group should erase every effect.
                Real items spread {v.placebo.real_sd_pp.toFixed(2)} points; shuffled items spread {v.placebo.placebo_sd_pp.toFixed(2)}.
                {" "}{pct(v.placebo.placebo_share_abs_z_gt_2, 0)} of shuffled items look significant by chance (5% expected),
                against {pct(v.placebo.real_share_abs_z_gt_2, 0)} of real ones.
              </li>
            ) : null}
            {v.split_half ? (
              <li>
                <strong>Repeatability.</strong> Splitting matches into two random halves and computing WPA separately gives a
                correlation of {v.split_half.pearson.toFixed(2)} across {v.split_half.items} items.
              </li>
            ) : null}
            {v.external ? (
              <li>
                <strong>Independent implementation.</strong> Rank agreement with deadlock-api.com&apos;s own experimental item WPA:
                {" "}{v.external.spearman.toFixed(2)} across {v.external.items} items.
              </li>
            ) : null}
          </ul>
        </>
      ) : (
        <p className="text-muted">Validation results will appear here after the next model retrain.</p>
      )}

      <h2>Data</h2>
      <p>
        Match data comes from the community-run <a className="underline" href="https://deadlock-api.com">deadlock-api.com</a>.
        Only standard 6v6 matches are used (ranked and unranked), with no abandons. Rank filters use ranked matches,
        because unranked matches carry no rank. We store summary counts only, never account identifiers.
      </p>
    </div>
  );
}
