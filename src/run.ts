// Feed cases to Jev chunk by chunk (verdict hidden), record P(petitioner) at every step.
// usage: bun src/run.ts <us|in> [--terms 2023,2024] [--limit N] [--ids a,b] [--conc 8] [--force] [--live]
import { Glob } from "bun";
import { ask, MODEL, noulOf, probOf, usage, type Question } from "./lib/jev";
import type { CaseFile, RunFile, StepResult, Turn } from "./lib/types";
import { p, pool, readJson, toks, writeJson } from "./lib/util";

const args = process.argv.slice(2);
const country = (args[0] ?? "us") as "us" | "in";
const opt = (k: string) => {
  const i = args.indexOf(`--${k}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const flag = (k: string) => args.includes(`--${k}`);
const terms = opt("terms")?.split(",").map(Number);
const ids = opt("ids")?.split(",");
const limit = Number(opt("limit") ?? 1e9);
const conc = Number(opt("conc") ?? 8);
const force = flag("force");
const liveOnly = flag("live");
const noJustices = flag("no-justices");

const CASES = p(`data/cases/${country}`);
const RUNS = p(`data/runs/${MODEL}/${country}`);
const MAX_RECORD_TOKENS = 24_000; // keep each question well under Jev's 32k per-question limit

// ───────── state & questions ─────────
function speakerLine(t: Turn): string {
  if (t.role === "record") return t.speaker && t.speaker !== "Record" ? `${t.speaker}: ${t.text}` : t.text;
  return `${t.speaker}: ${t.text}`;
}

export function buildState(c: CaseFile, k: number): { state: any; truncated: boolean; tokens: number } {
  const N = c.chunks.length;
  const lines: string[] = [];
  for (const ch of c.chunks.slice(0, k)) {
    lines.push(`[${ch.section}]`);
    for (const t of ch.turns) lines.push(speakerLine(t));
  }
  // drop oldest lines if over budget (keeps the most recent exchanges)
  let truncated = false;
  let total = lines.reduce((a, l) => a + toks(l), 0);
  while (total > MAX_RECORD_TOKENS && lines.length > 1) {
    total -= toks(lines.shift()!);
    truncated = true;
  }
  if (truncated) lines.unshift("[… earlier part of the record omitted for length …]");

  const us = c.country === "us";
  const state: any = {
    court: c.court,
    case: c.title,
    docket: c.docket,
    ...(us ? { term: `October Term ${c.term}` } : { year: c.term }),
    [c.parties.petitionerLabel.toLowerCase()]: c.parties.petitioner,
    [c.parties.respondentLabel.toLowerCase()]: c.parties.respondent,
    ...(c.lowerCourt ? { lower_court: c.lowerCourt } : {}),
    facts: c.facts,
    question_presented: c.question,
  };
  if (us) {
    state.oral_argument_progress =
      k === 0
        ? "Oral argument has not been heard yet. Only the facts and the question presented are known."
        : k === N
          ? "The full oral argument transcript is below."
          : `Oral argument transcript so far (part ${k} of ${N}); the argument continues after this.`;
    if (k > 0) state.oral_argument_transcript = lines;
  } else {
    state.record_progress =
      k === 0
        ? "Only the basic case information is known."
        : k === N
          ? "The full pre-decision record (facts and submissions of counsel) is below."
          : `Record so far (part ${k} of ${N}); more of the record follows.`;
    if (k > 0) state.record = lines;
  }
  const tokens = toks(JSON.stringify(state));
  return { state, truncated, tokens };
}

export function buildQuestions(c: CaseFile, withJustices: boolean): Record<string, Question> {
  const P = c.parties.petitionerLabel.toLowerCase();
  const R = c.parties.respondentLabel.toLowerCase();
  const pet = c.parties.petitioner;
  const res = c.parties.respondent;
  const us = c.country === "us";
  const petWin = us
    ? `The Court rules in favor of the ${P}, ${pet}: the judgment below is reversed or vacated.`
    : `The Court allows the ${P === "appellant" ? "appeal" : "petition"}, in favor of the ${P}, ${pet}.`;
  const resWin = us
    ? `The Court rules in favor of the ${R}, ${res}: the judgment below is affirmed.`
    : `The Court dismisses the ${P === "appellant" ? "appeal" : "petition"}, in favor of the ${R}, ${res}.`;
  const instr = `Predict the ${us ? "Supreme Court's" : "Supreme Court of India's"} final decision in this case.`;
  const q: Record<string, Question> = {
    noul: {
      type: "noul",
      instructions: us
        ? `The Supreme Court will rule in favor of the ${P}, ${pet} (reversing or vacating the judgment below).`
        : `The Supreme Court of India will allow this ${P === "appellant" ? "appeal" : "petition"}, ruling in favor of the ${P}, ${pet}.`,
    },
    fwd: { type: "choice", instructions: instr, criteria: { petitioner: petWin, respondent: resWin } },
    rev: { type: "choice", instructions: instr, criteria: { respondent: resWin, petitioner: petWin } },
  };
  if (withJustices && us) {
    c.bench.forEach((j, i) => {
      q[`j${i}`] = {
        type: "noul",
        instructions: `Justice ${j.short} will vote in favor of the ${P}, ${pet} (to reverse or vacate the judgment below).`,
      };
    });
  }
  return q;
}

function memoState(c: CaseFile) {
  return {
    court: c.court,
    case: c.title,
    docket: c.docket,
    ...(c.country === "us" ? { term: `October Term ${c.term}` } : { year: c.term }),
  };
}

// ───────── main ─────────
const files: string[] = [];
for await (const f of new Glob("*.json").scan(CASES)) files.push(f);
files.sort();
let cases: CaseFile[] = [];
for (const f of files) {
  const c = (await readJson<CaseFile>(`${CASES}/${f}`))!;
  if (terms && !terms.includes(c.term)) continue;
  if (ids && !ids.includes(c.id)) continue;
  if (liveOnly && c.truth) continue;
  cases.push(c);
}
cases = cases.slice(0, limit);

type Job = { c: CaseFile; k: number } | { c: CaseFile; memo: true };
const todo: CaseFile[] = [];
for (const c of cases) {
  const r = await readJson<RunFile>(`${RUNS}/${c.id}.json`);
  if (!force && r && r.steps.length === c.chunks.length + 1 && r.memo) continue;
  todo.push(c);
}
console.log(`${country}: ${cases.length} cases selected, ${todo.length} to run (model ${MODEL}, conc ${conc})`);

const results = new Map<string, { steps: (StepResult | null)[]; memo?: RunFile["memo"]; left: number }>();
const jobs: Job[] = [];
for (const c of todo) {
  results.set(c.id, { steps: new Array(c.chunks.length + 1).fill(null), left: c.chunks.length + 2 });
  for (let k = 0; k <= c.chunks.length; k++) jobs.push({ c, k });
  jobs.push({ c, memo: true });
}

let done = 0,
  failed = 0;
const t0 = Date.now();
await pool(jobs, conc, async (job) => {
  const c = job.c;
  const slot = results.get(c.id)!;
  try {
    if ("memo" in job) {
      const q = buildQuestions(c, false);
      const r = await ask(memoState(c), q);
      const pN = noulOf(r.answers.noul),
        pF = probOf(r.answers.fwd, "petitioner"),
        pR = probOf(r.answers.rev, "petitioner");
      slot.memo = { pNoul: pN, pFwd: pF, pRev: pR, p: (pN + (pF + pR) / 2) / 2 };
    } else {
      const k = job.k;
      const { state, truncated, tokens } = buildState(c, k);
      const q = buildQuestions(c, !noJustices);
      const r = await ask(state, q);
      const pN = noulOf(r.answers.noul),
        pF = probOf(r.answers.fwd, "petitioner"),
        pR = probOf(r.answers.rev, "petitioner");
      const justices: Record<string, number> = {};
      c.bench.forEach((j, i) => {
        const a = r.answers[`j${i}`];
        if (a) justices[j.id] = noulOf(a);
      });
      const ch = k === 0 ? null : c.chunks[k - 1]!;
      slot.steps[k] = {
        idx: k,
        label: ch ? ch.label : "Facts",
        section: ch ? ch.section : "Before argument",
        pNoul: pN,
        pFwd: pF,
        pRev: pR,
        p: (pN + (pF + pR) / 2) / 2,
        justices: Object.keys(justices).length ? justices : undefined,
        tokens: r.usage?.input_tokens ?? tokens,
        truncated: truncated || undefined,
      };
    }
  } catch (e) {
    failed++;
    console.warn(`  fail ${c.id} ${"memo" in job ? "memo" : job.k}: ${String(e).slice(0, 200)}`);
  }
  slot.left--;
  if (slot.left === 0 && slot.steps.every(Boolean)) {
    const run: RunFile = {
      id: c.id,
      model: MODEL,
      createdAt: new Date().toISOString(),
      steps: slot.steps as StepResult[],
      memo: slot.memo,
    };
    await writeJson(`${RUNS}/${c.id}.json`, run);
    done++;
    if (done % 10 === 0 || done === todo.length) {
      const u = usage();
      console.log(
        `  ${done}/${todo.length} cases · ${u.calls} calls · ${(u.tokens / 1e6).toFixed(1)}M tok · $${u.usd.toFixed(3)} · ${((Date.now() - t0) / 1000).toFixed(0)}s`,
      );
    }
  }
});
console.log("finished", { done, failed, ...usage() });
