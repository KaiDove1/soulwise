export type Split = [est: number, sd: number, n: number] | null;
export type Vs = [enemy: number, delta: number, sd: number, n: number];

export interface ItemRow {
  i: number;      // item id
  n: number;      // purchases
  pick: number;   // purchases per 100 hero matches
  wr: number;     // buyers' win rate, %
  pre: number;    // average win probability just before buying, %
  a: number;      // win rate minus pre-buy win probability, points
  b: number;      // matched WPA, points (headline)
  lo: number;
  hi: number;
  v: -2 | -1 | 0 | 1 | 2;
  neff: number;
  mt: number;     // average purchase minute
  wb: Split[];    // by pre-buy win probability bucket
  tb: Split[];    // by purchase time bucket
  vs: Vs[];       // shift against specific enemy heroes
}

export interface HeroFile {
  hero: number;
  matches: number;
  wr: number | null;
  items: ItemRow[];
}

export interface HeroCard {
  id: number;
  matches: number;
  wr: number | null;
  pop: [item: number, b: number] | null;
  best: [item: number, b: number] | null;
}

export interface Hero {
  id: number; name: string; img: string; card?: string; bg?: string;
  role?: string; playstyle?: string; type?: string; tags?: string[]; gun?: string;
  complexity?: number | null; color?: string; health?: number | null; speed?: number | null;
}
export interface Item { id: number; name: string; tier: number; cost: number; slot: string; img: string; active: boolean }
export interface WindowMeta { days: number; from: string; to: string; n_days: number; matches: number; purchases: number }

export interface Validation {
  days?: string[];
  model?: { purchases: number; log_loss: number; brier: number; accuracy: number; ece: number };
  reliability?: [number, number, number][];
  by_minute?: { minute: number; n: number; accuracy: number; richer_team: number; ece: number }[];
  tier_residual?: { tier: number; n: number; mean_pp: number; se_pp: number }[];
  design_effect?: number;
  placebo?: { items: number; real_sd_pp: number; placebo_sd_pp: number; real_share_abs_z_gt_2: number; placebo_share_abs_z_gt_2: number };
  split_half?: { items: number; pearson: number };
  external?: { items: number; spearman: number };
}

export interface Meta {
  generated_at: string;
  windows: WindowMeta[];
  bands: Record<string, string>;
  time_labels: string[];
  wp_labels: string[];
  wp_edges: number[];
  heroes: Hero[];
  items: Item[];
  patches: { title: string; date: string; link: string }[];
  validation: Validation;
}

/** Per-enemy shifts for every item on one hero, in hundredths of a point. Arrays follow `enemies`. */
export interface VsFile {
  hero: number;
  enemies: number[];
  items: Record<string, [shift: (number | null)[], sd: (number | null)[]]>;
}
