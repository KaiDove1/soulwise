// Server-side readers for the pipeline JSON in public/data.
import { readFileSync } from "node:fs";
import path from "node:path";
import type { HeroCard, HeroFile, Meta } from "./types";

const root = path.join(process.cwd(), "public", "data");
const read = <T,>(p: string): T => JSON.parse(readFileSync(path.join(root, p), "utf8")) as T;

let meta: Meta | undefined;
export const getMeta = () => (meta ??= read<Meta>("meta.json"));
export const getHeroFile = (w: number, band: string, hero: number) => {
  try {
    return read<HeroFile>(`w${w}/${band}/h${hero}.json`);
  } catch {
    return null;
  }
};
export const getCards = (w: number, band: string) => read<HeroCard[]>(`w${w}/${band}/heroes.json`);
