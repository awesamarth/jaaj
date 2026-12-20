// Shared Jev Noul scoring (cached on disk) for leak detection.
import { ask, noulOf } from "../lib/jev";
import { p, readJson, toks, writeJson } from "../lib/util";

export const LEAK_Q =
  "This text states or clearly reveals the Supreme Court of India's final decision in this case (for example, that the appeal was allowed or dismissed by the Supreme Court).";
export const REASON_Q =
  "This text contains the Supreme Court of India's own analysis, findings, or evaluation of the merits or of the parties' arguments in this case (as opposed to only facts, procedural history, lower-court decisions, and the parties' own submissions).";

const CACHE = p("data/raw/india/leak-cache.json");
export type Score = { leak: number; reason: number };
const cache: Record<string, Score> = (await readJson(CACHE)) ?? {};
let dirty = 0;
const keyOf = (s: string) => Bun.hash(s).toString(36);

export async function score(text: string): Promise<Score> {
  const k = keyOf(text);
  if (cache[k]) return cache[k]!;
  const r = await ask(
    { source: "Excerpt from the case record of an Indian Supreme Court case", text },
    { leak: { type: "noul", instructions: LEAK_Q }, reason: { type: "noul", instructions: REASON_Q } },
    { longContext: toks(text) > 12_000 },
  );
  const s = { leak: noulOf(r.answers.leak), reason: noulOf(r.answers.reason) };
  cache[k] = s;
  if (++dirty % 50 === 0) await saveCache();
  return s;
}
export const saveCache = () => writeJson(CACHE, cache);
