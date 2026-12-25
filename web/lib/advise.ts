import type { ItemRow } from "./types";

export interface Situation {
  tb: number | null;      // purchase-time bucket
  wb: number | null;      // pre-buy win-chance bucket
  enemies: number[];
}
export interface Scored {
  row: ItemRow;
  score: number;
  parts: { label: string; delta: number }[];
}

/** Situation-adjusted WPA: the hero-item estimate plus shifts for timing, game state and enemy heroes.
 *  Shifts are added together, which is an approximation; each one is already shrunk toward zero. */
export function score(row: ItemRow, s: Situation, names: { tb: string[]; wb: string[]; hero: (id: number) => string }): Scored {
  let total = row.b;
  const parts: Scored["parts"] = [];
  const add = (label: string, delta: number) => {
    total += delta;
    if (Math.abs(delta) >= 0.05) parts.push({ label, delta });
  };
  if (s.wb != null && row.wb[s.wb]) add(`when ${names.wb[s.wb].toLowerCase()}`, row.wb[s.wb]![0] - row.b);
  if (s.tb != null && row.tb[s.tb]) add(`at ${names.tb[s.tb]} min`, row.tb[s.tb]![0] - row.b);
  for (const e of s.enemies) {
    const hit = row.vs.find((v) => v[0] === e);
    if (hit) add(`vs ${names.hero(e)}`, hit[1]);
  }
  return { row, score: total, parts };
}

export const timeBucket = (seconds: number) => [300, 600, 900, 1200, 1800].filter((e) => seconds >= e).length;

/** Rough game-state bucket from the two teams' net worth. Not the model: a stand-in the browser can compute. */
export function leadBucket(own: number, enemy: number) {
  const lead = (own - enemy) / Math.max(own + enemy, 1);
  return lead < -0.06 ? 0 : lead < -0.02 ? 1 : lead <= 0.02 ? 2 : lead <= 0.06 ? 3 : 4;
}
