import { getMeta } from "./data";
import type { Ctx } from "@/components/Explorer";

export function getCtx(): Ctx {
  const m = getMeta();
  return { heroes: m.heroes.map(({ id, name, img }) => ({ id, name, img })), items: m.items, windows: m.windows, bands: m.bands, timeLabels: m.time_labels, wpLabels: m.wp_labels };
}
