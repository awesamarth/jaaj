// Leak check for built India cases. For every case, asks Jev (Noul) per chunk, on the step-0 header
// (facts + question), and on the whole text (if < ~25k tokens):
//   LEAK:   does the text reveal the Supreme Court's final decision?          (spec; exclude if >= 0.5)
//   REASON: does the text contain the Supreme Court's own analysis/findings?  (extra; exclude if >= REASON_T)
// plus a regex grep for verdict phrases. Failing cases are moved to data/cases/in-excluded/.
//   bun src/india/leakcheck.ts [--reason-threshold 0.5]
import { mkdir, readdir, rename } from "node:fs/promises";
import type { CaseFile, Chunk } from "../lib/types";
import { usage } from "../lib/jev";
import { p, pool, toks, writeJson } from "../lib/util";
import { score, saveCache, type Score } from "./jevscore";

const IN = p("data/cases/in");
const EX = p("data/cases/in-excluded");
const LEAK_T = 0.5;
const ai = process.argv.indexOf("--reason-threshold");
const REASON_T = ai > 0 ? Number(process.argv[ai + 1]) : 0.5;

export const VERDICT_RE =
  /Result of the case|Headnotes prepared|\bappeals? (?:is|are|stands?) (?:hereby |accordingly |partly )?(?:allowed|dismissed)|\bpetitions? (?:is|are|stands?) (?:hereby |accordingly )?(?:allowed|dismissed)|\bwe (?:hereby |accordingly |therefore )?(?:allow|dismiss)|\bno order as to costs/i;

const renderChunk = (c: Chunk) =>
  c.turns.map((t) => (t.role === "advocate" ? `${t.speaker}: ${t.text}` : t.text)).join("\n\n");
const header = (c: CaseFile) => `${c.title}\n${c.facts}\nQuestion: ${c.question}`;

if (import.meta.main) {
  await mkdir(EX, { recursive: true });
  const files = (await readdir(IN)).filter((f) => f.endsWith(".json"));
  const cases = await Promise.all(files.map(async (f) => (await Bun.file(`${IN}/${f}`).json()) as CaseFile));
  type Item = { ci: number; kind: string; text: string };
  const items: Item[] = [];
  cases.forEach((c, ci) => {
    items.push({ ci, kind: "header", text: header(c) });
    c.chunks.forEach((ch) => items.push({ ci, kind: `chunk${ch.idx}`, text: renderChunk(ch) }));
    const whole = [header(c), ...c.chunks.map(renderChunk)].join("\n\n");
    if (toks(whole) < 25_000) items.push({ ci, kind: "whole", text: whole });
  });
  console.log(`cases ${cases.length}, Jev items ${items.length}`);
  let done = 0;
  const scores = await pool(items, 6, async (it) => {
    let s: Score;
    try { s = await score(it.text); } catch (e) { console.error("jev fail", cases[it.ci]!.id, it.kind, String(e).slice(0, 200)); s = { leak: NaN, reason: NaN }; }
    if (++done % 200 === 0) console.log(`${done}/${items.length}`);
    return s;
  });
  await saveCache();

  const summary: any[] = [];
  let kept = 0, excluded = 0;
  for (let ci = 0; ci < cases.length; ci++) {
    const c = cases[ci]!;
    const mine = items.map((it, i) => ({ ...it, s: scores[i]! })).filter((x) => x.ci === ci);
    const parts = mine.filter((x) => x.kind !== "whole");
    const whole = mine.find((x) => x.kind === "whole");
    const maxBy = (key: keyof Score) => parts.reduce((a, x) => (x.s[key] > a.s[key] ? x : a), parts[0]!);
    const ml = maxBy("leak"), mr = maxBy("reason");
    const allText = [header(c), ...c.chunks.map(renderChunk)].join("\n");
    const rx = VERDICT_RE.exec(allText);
    const failedCalls = mine.filter((x) => Number.isNaN(x.s.leak)).length;
    const reasons: string[] = [];
    if (ml.s.leak >= LEAK_T) reasons.push(`leak ${ml.s.leak.toFixed(2)} in ${ml.kind}`);
    if (whole && whole.s.leak >= LEAK_T) reasons.push(`leak ${whole.s.leak.toFixed(2)} on whole text`);
    if (mr.s.reason >= REASON_T) reasons.push(`court-reasoning ${mr.s.reason.toFixed(2)} in ${mr.kind}`);
    if (rx) reasons.push(`regex: "${rx[0]}"`);
    if (failedCalls) reasons.push(`${failedCalls} Jev calls failed`);
    c.meta.leakFlags = [
      ...(c.meta.leakFlags ?? []).filter((f) => f.startsWith("submissions=")),
      `leakMax=${ml.s.leak.toFixed(3)}@${ml.kind}`,
      `leakWhole=${whole ? whole.s.leak.toFixed(3) : "n/a"}`,
      `reasonMax=${mr.s.reason.toFixed(3)}@${mr.kind}`,
      `reasonWhole=${whole ? whole.s.reason.toFixed(3) : "n/a"}`,
      `regex=${rx ? rx[0] : "none"}`,
      ...reasons.map((r) => `EXCLUDED: ${r}`),
    ];
    const src = `${IN}/${c.id}.json`;
    if (reasons.length) {
      await writeJson(src, c, true);
      await rename(src, `${EX}/${c.id}.json`);
      excluded++;
    } else {
      await writeJson(src, c, true);
      kept++;
    }
    summary.push({ id: c.id, winner: c.truth?.winner, leakMax: ml.s.leak, leakWhole: whole?.s.leak ?? null, reasonMax: mr.s.reason, reasonWhole: whole?.s.reason ?? null, regex: rx?.[0] ?? null, excluded: reasons });
  }
  await writeJson(p("data/raw/india/leakcheck.json"), { LEAK_T, REASON_T, kept, excluded, cases: summary }, true);
  console.log({ kept, excluded, usage: usage() });
}
