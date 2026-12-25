"use client";
import { useMemo, useState } from "react";
import { leadBucket, score, timeBucket } from "@/lib/advise";
import type { HeroFile } from "@/lib/types";
import { DEFAULT_BAND, DEFAULT_WINDOW, fmt } from "@/lib/site";
import { ItemIcon, Wpa } from "./bits";
import type { Ctx } from "./Explorer";

interface MPlayer {
  account_id: number; player_slot: number; team: number; hero_id: number; net_worth: number;
  items: { game_time_s: number; item_id: number }[];
  stats: { time_stamp_s: number; net_worth: number }[];
}
interface MInfo { match_id: number; duration_s: number; winning_team: number; players: MPlayer[] }

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

function teamNetWorth(players: MPlayer[], team: number, t: number) {
  return players.filter((p) => p.team === team).reduce((sum, p) => {
    const snap = [...p.stats].reverse().find((s) => s.time_stamp_s <= t);
    return sum + (snap?.net_worth ?? 0);
  }, 0);
}

export default function Review({ ctx }: { ctx: Ctx }) {
  const items = useMemo(() => new Map(ctx.items.map((i) => [i.id, i])), [ctx.items]);
  const heroName = (id: number) => ctx.heroes.find((h) => h.id === id)?.name ?? `Hero ${id}`;
  const [id, setId] = useState("");
  const [match, setMatch] = useState<MInfo | null>(null);
  const [slot, setSlot] = useState<number | null>(null);
  const [file, setFile] = useState<HeroFile | null>(null);
  const [status, setStatus] = useState("");

  async function load(e: React.FormEvent) {
    e.preventDefault();
    const clean = id.trim().replace(/\D/g, "");
    if (!clean) return setStatus("Enter a numeric match ID.");
    setStatus("Loading match…"); setMatch(null); setSlot(null); setFile(null);
    try {
      const r = await fetch(`https://api.deadlock-api.com/v1/matches/${clean}/metadata`);
      if (!r.ok) throw new Error(r.status === 404 ? "Match not found. Very recent matches can take a few hours to appear." : `Could not load the match (error ${r.status}).`);
      setMatch((await r.json()).match_info as MInfo);
      setStatus("");
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Could not load the match.");
    }
  }

  async function pick(p: MPlayer) {
    setSlot(p.player_slot); setFile(null);
    const r = await fetch(`/data/w${DEFAULT_WINDOW}/${DEFAULT_BAND}/h${p.hero_id}.json`);
    setFile(r.ok ? await r.json() : null);
    if (!r.ok) setStatus(`No item data for ${heroName(p.hero_id)} yet.`);
  }

  const player = match?.players.find((p) => p.player_slot === slot);
  const rows = useMemo(() => {
    if (!match || !player || !file) return [];
    const enemies = match.players.filter((p) => p.team !== player.team).map((p) => p.hero_id);
    const names = { tb: ctx.timeLabels, wb: ctx.wpLabels, hero: heroName };
    return player.items.flatMap((buy) => {
      const item = items.get(buy.item_id);
      const row = file.items.find((r) => r.i === buy.item_id);
      if (!item || !row) return [];
      const sit = {
        tb: timeBucket(buy.game_time_s),
        wb: leadBucket(teamNetWorth(match.players, player.team, buy.game_time_s), teamNetWorth(match.players, 1 - player.team, buy.game_time_s)),
        enemies,
      };
      const mine = score(row, sit, names);
      const best = file.items
        .filter((r) => items.get(r.i)?.tier === item.tier && r.pick >= 1)
        .map((r) => score(r, sit, names))
        .sort((a, b) => b.score - a.score)[0];
      return [{ buy, item, mine, best, gap: best ? best.score - mine.score : 0, sit }];
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [match, player, file, items]);
  const total = rows.reduce((s, r) => s + r.mine.score, 0);
  const worst = [...rows].sort((a, b) => b.gap - a.gap).slice(0, 3).filter((r) => r.gap > 0.3);

  return (
    <div className="space-y-6">
      <form onSubmit={load} className="flex flex-wrap items-center gap-3">
        <label className="sr-only" htmlFor="mid">Match ID</label>
        <input id="mid" inputMode="numeric" placeholder="Match ID, e.g. 159246996" value={id} onChange={(e) => setId(e.target.value)} className="w-64" />
        <button className="rounded-md bg-accent px-4 py-1.5 text-sm font-medium text-bg hover:brightness-110">Load match</button>
        {status ? <span role="status" className="text-sm text-muted">{status}</span> : null}
      </form>
      {match ? (
        <div className="grid gap-3 md:grid-cols-2">
          {[0, 1].map((team) => (
            <div key={team} className="card p-3">
              <h2 className="mb-2 text-sm font-semibold">
                Team {team + 1} <span className={match.winning_team === team ? "text-pos" : "text-neg"}>{match.winning_team === team ? "won" : "lost"}</span>
              </h2>
              <div className="flex flex-wrap gap-1.5">
                {match.players.filter((p) => p.team === team).map((p) => (
                  <button key={p.player_slot} onClick={() => pick(p)} aria-pressed={slot === p.player_slot}
                    className={`rounded border px-2.5 py-1 text-sm ${slot === p.player_slot ? "border-accent bg-accent/15" : "border-line text-muted hover:text-ink"}`}>
                    {heroName(p.hero_id)}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : null}
      {player && file && rows.length ? (
        <>
          <div className="card grid gap-4 p-4 sm:grid-cols-3">
            <div>
              <div className="text-xs text-muted">{heroName(player.hero_id)}: sum of item WPA</div>
              <Wpa v={total} className="text-2xl" />
              <div className="text-xs text-muted">Items share credit, so read this as a direction, not a total.</div>
            </div>
            <div className="sm:col-span-2">
              <div className="mb-1 text-xs text-muted">Biggest missed upgrades</div>
              {worst.length ? (
                <ul className="space-y-1 text-sm">
                  {worst.map((r) => (
                    <li key={`${r.buy.item_id}-${r.buy.game_time_s}`}>
                      At {clock(r.buy.game_time_s)}: {r.item.name} ({fmt(r.mine.score)}) where {items.get(r.best.row.i)?.name} scores {fmt(r.best.score)}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm">No purchase was far from the top option at its price.</p>
              )}
            </div>
          </div>
          <div className="card overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="text-left text-xs text-muted">
                  <th className="px-3 py-2 font-medium">Time</th>
                  <th className="px-3 py-2 font-medium">Bought</th>
                  <th className="px-3 py-2 font-medium">Situation</th>
                  <th className="px-3 py-2 text-right font-medium">WPA</th>
                  <th className="px-3 py-2 font-medium">Top option at this price</th>
                  <th className="px-3 py-2 text-right font-medium">Gap</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={`${r.buy.item_id}-${r.buy.game_time_s}`} className="border-t border-line/70">
                    <td className="num px-3 py-1.5 text-muted">{clock(r.buy.game_time_s)}</td>
                    <td className="px-3 py-1.5"><span className="flex items-center gap-2"><ItemIcon item={r.item} size={24} />{r.item.name}</span></td>
                    <td className="px-3 py-1.5 text-muted">{ctx.wpLabels[r.sit.wb]}</td>
                    <td className="px-3 py-1.5 text-right"><Wpa v={r.mine.score} /></td>
                    <td className="px-3 py-1.5">
                      {r.best && r.best.row.i !== r.buy.item_id ? (
                        <span className="flex items-center gap-2"><ItemIcon item={items.get(r.best.row.i)} size={24} />{items.get(r.best.row.i)?.name}</span>
                      ) : (
                        <span className="text-pos">You bought it</span>
                      )}
                    </td>
                    <td className="num px-3 py-1.5 text-right text-muted">{r.gap > 0.05 ? fmt(-r.gap) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-muted">
            Game situation here is estimated from team net worth at the last snapshot, which is coarser than the model
            behind the WPA numbers. Gaps under about half a point are within noise.
          </p>
        </>
      ) : null}
    </div>
  );
}
