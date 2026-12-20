// Turn cases + Jev runs into the site's data (data/site/index.json + data/site/cases/*.json).
// usage: bun src/export.ts
import { Glob } from "bun";
import { MODEL } from "./lib/jev";
import type {
  CalibrationBin,
  CaseDetail,
  CaseSummary,
  CountrySummary,
  JusticeScore,
  LiveCase,
  SiteIndex,
} from "./lib/site-types";
import type { CaseFile, Country, RunFile, Side, Turn } from "./lib/types";
import { p, readJson, writeJson } from "./lib/util";

const OUT = p("data/site");
const mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN);
const r4 = (x: number) => Math.round(x * 1e4) / 1e4;
const clamp = (x: number) => Math.min(1 - 1e-6, Math.max(1e-6, x));

async function load(country: Country) {
  const out: { c: CaseFile; r: RunFile }[] = [];
  const dir = p(`data/cases/${country}`);
  if (!(await Bun.file(dir).exists().catch(() => false)) && !(await dirExists(dir))) return out;
  for await (const f of new Glob("*.json").scan(dir)) {
    const c = await readJson<CaseFile>(`${dir}/${f}`);
    const r = await readJson<RunFile>(p(`data/runs/${MODEL}/${country}/${f}`));
    if (c && r && r.steps.length === c.chunks.length + 1) out.push({ c, r });
  }
  out.sort((a, b) => b.c.term - a.c.term || a.c.id.localeCompare(b.c.id));
  return out;
}
async function dirExists(d: string) {
  try {
    for await (const _ of new Glob("*").scan(d)) return true;
  } catch {}
  return false;
}

const yOf = (s: Side) => (s === "petitioner" ? 1 : 0);
const brier = (ps: number[], ys: number[]) => mean(ps.map((q, i) => (q - ys[i]!) ** 2));
const logLoss = (ps: number[], ys: number[]) =>
  mean(ps.map((q, i) => -(ys[i]! * Math.log(clamp(q)) + (1 - ys[i]!) * Math.log(1 - clamp(q)))));
function auc(ps: number[], ys: number[]) {
  let s = 0, n = 0;
  ps.forEach((a, i) => { if (ys[i] !== 1) return; ps.forEach((b, j) => { if (ys[j] !== 0) return; n++; s += a > b ? 1 : a === b ? 0.5 : 0; }); });
  return n ? s / n : NaN;
}
const acc = (ps: number[], ys: number[]) => mean(ps.map((q, i) => ((q >= 0.5 ? 1 : 0) === ys[i] ? 1 : 0)));

function calibration(ps: number[], ys: number[], nb = 10): CalibrationBin[] {
  const bins: CalibrationBin[] = [];
  for (let b = 0; b < nb; b++) {
    const lo = b / nb,
      hi = (b + 1) / nb;
    const idx = ps.map((q, i) => i).filter((i) => ps[i]! >= lo && (b === nb - 1 ? ps[i]! <= hi : ps[i]! < hi));
    if (!idx.length) continue;
    bins.push({
      lo,
      hi,
      n: idx.length,
      meanPred: r4(mean(idx.map((i) => ps[i]!))),
      fracPos: r4(mean(idx.map((i) => ys[i]!))),
    });
  }
  return bins;
}

const trim = (s: string, n = 320) => (s.length > n ? s.slice(0, n).replace(/\s+\S*$/, "") + " …" : s);
function excerpt(turns: Turn[]): CaseDetail["steps"][number]["excerpt"] {
  if (!turns.length) return [];
  if (turns.every((t) => t.role === "record")) {
    return turns.slice(0, 2).map((t) => ({ speaker: t.speaker, role: t.role, side: t.side ?? null, text: trim(t.text, 420) }));
  }
  const wc = (t: Turn) => t.text.split(/\s+/).length;
  const pick = new Set<number>();
  // the most substantial justice question + the answer to it, and the longest advocate turn
  let bj = -1;
  turns.forEach((t, i) => {
    if (t.role === "justice" && (bj < 0 || wc(t) > wc(turns[bj]!))) bj = i;
  });
  if (bj >= 0) {
    pick.add(bj);
    if (bj + 1 < turns.length) pick.add(bj + 1);
  }
  let ba = -1;
  turns.forEach((t, i) => {
    if (t.role === "advocate" && !pick.has(i) && (ba < 0 || wc(t) > wc(turns[ba]!))) ba = i;
  });
  if (ba >= 0 && pick.size < 3) pick.add(ba);
  if (!pick.size) pick.add(0);
  return [...pick]
    .sort((a, b) => a - b)
    .map((i) => turns[i]!)
    .map((t) => ({ speaker: t.speaker.replace(/\s*\(.*\)$/, ""), role: t.role, side: t.side ?? null, text: trim(t.text) }));
}

function summarize(c: CaseFile, r: RunFile): CaseSummary {
  const spark = r.steps.map((s) => r4(s.p));
  const pFinal = spark[spark.length - 1]!;
  let flips = 0;
  for (let i = 1; i < spark.length; i++) if (spark[i - 1]! >= 0.5 !== spark[i]! >= 0.5) flips++;
  const truth = c.truth?.winner ?? null;
  return {
    id: c.id,
    country: c.country,
    title: c.title,
    term: c.term,
    docket: c.docket,
    truth,
    split: c.truth?.split,
    pPrior: spark[0]!,
    pFinal,
    correct: truth ? (pFinal >= 0.5 ? "petitioner" : "respondent") === truth : null,
    swing: r4(Math.max(...spark) - Math.min(...spark)),
    flips,
    spark,
    surprise: truth ? r4(Math.abs(yOf(truth) - pFinal)) : 0,
  };
}

const sideNamesFor = (country: Country) =>
  country === "us" ? { petitioner: "Petitioner", respondent: "Respondent" } : { petitioner: "Appellant", respondent: "Respondent" };

function countrySummary(country: Country, rows: { c: CaseFile; r: RunFile }[]): CountrySummary | null {
  const dec = rows.filter((x) => x.c.truth);
  if (!dec.length) return null;
  const ys = dec.map((x) => yOf(x.c.truth!.winner));
  const final = dec.map((x) => x.r.steps[x.r.steps.length - 1]!.p);
  const prior = dec.map((x) => x.r.steps[0]!.p);
  const base = mean(ys);
  const baselines: CountrySummary["baselines"] = [
    {
      label: `Always ${base >= 0.5 ? sideNamesFor(country).petitioner.toLowerCase() : "respondent"}`,
      accuracy: r4(Math.max(base, 1 - base)),
      brier: r4(brier(ys.map(() => base), ys)),
    },
    { label: "Jev · facts only (before argument)", accuracy: r4(acc(prior, ys)), brier: r4(brier(prior, ys)) },
  ];
  const memoRows = dec.filter((x) => x.r.memo && Number.isFinite(x.r.memo.p));
  if (memoRows.length) {
    const mp = memoRows.map((x) => x.r.memo!.p),
      my = memoRows.map((x) => yOf(x.c.truth!.winner));
    baselines.push({ label: "Jev · case name only (memory probe)", accuracy: r4(acc(mp, my)), brier: r4(brier(mp, my)) });
  }
  // variants of the final read
  const noulF = dec.map((x) => x.r.steps.at(-1)!.pNoul);
  const choiceF = dec.map((x) => (x.r.steps.at(-1)!.pFwd + x.r.steps.at(-1)!.pRev) / 2);
  baselines.push({ label: "Jev · Noul only (full argument)", accuracy: r4(acc(noulF, ys)), brier: r4(brier(noulF, ys)) });
  baselines.push({ label: "Jev · Choice only (full argument)", accuracy: r4(acc(choiceF, ys)), brier: r4(brier(choiceF, ys)) });
  if (country === "us") {
    // bench tally: majority of per-justice predictions
    const tallyRows = dec.filter((x) => x.r.steps.at(-1)!.justices);
    if (tallyRows.length) {
      const tp = tallyRows.map((x) => {
        const js = Object.values(x.r.steps.at(-1)!.justices!);
        return js.filter((v) => v >= 0.5).length / js.length;
      });
      baselines.push({
        label: "Jev · bench tally (per-justice votes)",
        accuracy: r4(acc(tp.map((v) => (v > 0.5 ? 1 : v < 0.5 ? 0 : 0.5)), tallyRows.map((x) => yOf(x.c.truth!.winner)))),
      });
    }
  }

  // progress through the argument
  const progress: CountrySummary["progress"] = [];
  for (let k = 0; k <= 10; k++) {
    const x = k / 10;
    const ps = dec.map((d) => d.r.steps[Math.round(x * (d.r.steps.length - 1))]!.p);
    progress.push({ x, accuracy: r4(acc(ps, ys)), brier: r4(brier(ps, ys)) });
  }

  // by term
  const terms = [...new Set(dec.map((d) => d.c.term))].sort();
  const byTerm = terms.map((t) => {
    const sub = dec.filter((d) => d.c.term === t);
    const sy = sub.map((d) => yOf(d.c.truth!.winner));
    const sb = mean(sy);
    return {
      term: t,
      n: sub.length,
      accuracy: r4(acc(sub.map((d) => d.r.steps.at(-1)!.p), sy)),
      baseline: r4(Math.max(sb, 1 - sb)),
    };
  });

  // justices
  let justices: JusticeScore[] | undefined;
  if (country === "us") {
    const m = new Map<string, { name: string; short: string; ps: number[]; ys: number[] }>();
    for (const d of dec) {
      const js = d.r.steps.at(-1)!.justices ?? {};
      for (const j of d.c.bench) {
        const vote = d.c.truth!.votes?.[j.id];
        if (!vote || js[j.id] === undefined) continue;
        if (!m.has(j.id)) m.set(j.id, { name: j.name, short: j.short, ps: [], ys: [] });
        const e = m.get(j.id)!;
        e.ps.push(js[j.id]!);
        e.ys.push(yOf(vote));
      }
    }
    justices = [...m.entries()]
      .filter(([, e]) => e.ps.length >= 15)
      .map(([id, e]) => ({
        id,
        name: e.name,
        short: e.short,
        n: e.ps.length,
        accuracy: r4(acc(e.ps, e.ys)),
        brier: r4(brier(e.ps, e.ys)),
        petRate: r4(mean(e.ys)),
      }))
      .sort((a, b) => b.accuracy - a.accuracy);
  }

  const memo = terms
    .map((t) => {
      const sub = memoRows.filter((d) => d.c.term === t);
      return { term: t, n: sub.length, accuracy: r4(acc(sub.map((d) => d.r.memo!.p), sub.map((d) => yOf(d.c.truth!.winner)))) };
    })
    .filter((x) => x.n);

  // clean subset: US terms ≥ 2024 (name-only probe at/below chance there)
  let clean: CountrySummary["clean"];
  if (country === "us") {
    const ct = terms.filter((t) => t >= 2024);
    const sub = dec.filter((d) => ct.includes(d.c.term));
    if (sub.length) {
      const sy = sub.map((d) => yOf(d.c.truth!.winner));
      const sb = mean(sy);
      clean = {
        label: ct.length > 1 ? `OT${ct[0]}–OT${ct.at(-1)}` : `OT${ct[0]}`,
        terms: ct,
        n: sub.length,
        accuracy: r4(acc(sub.map((d) => d.r.steps.at(-1)!.p), sy)),
        brier: r4(brier(sub.map((d) => d.r.steps.at(-1)!.p), sy)),
        baseline: r4(Math.max(sb, 1 - sb)),
        prior: r4(acc(sub.map((d) => d.r.steps[0]!.p), sy)),
        memo: r4(acc(sub.map((d) => d.r.memo?.p ?? 0.5), sy)),
        auc: r4(auc(sub.map((d) => d.r.steps.at(-1)!.p), sy)),
        aucPrior: r4(auc(sub.map((d) => d.r.steps[0]!.p), sy)),
      };
    }
  }
  let subsets: CountrySummary["subsets"];
  if (country === "in") {
    const groups: Record<string, { c: CaseFile; r: RunFile }[]> = {};
    for (const d of dec) {
      const s = (d.c.meta.leakFlags ?? []).find((f) => f.startsWith("submissions="))?.split("=")[1] ?? "unknown";
      (groups[s] ??= []).push(d);
    }
    const LABEL: Record<string, string> = {
      both: "Both sides' arguments in the record",
      none: "Facts only (no counsel submissions)",
      "petitioner-only": "Only the appellant's arguments",
      "respondent-only": "Only the respondent's arguments",
    };
    subsets = Object.entries(groups)
      .map(([k, sub]) => {
        const sy = sub.map((d) => yOf(d.c.truth!.winner));
        const sb = mean(sy);
        return { label: LABEL[k] ?? k, n: sub.length, accuracy: r4(acc(sub.map((d) => d.r.steps.at(-1)!.p), sy)), baseline: r4(Math.max(sb, 1 - sb)) };
      })
      .sort((a, b) => b.n - a.n);
  }

  const memoByYear: CountrySummary["memoByYear"] = [];
  if (country === "us") {
    const byY = new Map<number, { c: CaseFile; r: RunFile }[]>();
    for (const d of memoRows) {
      const yr = Number(d.c.truth!.decidedAt?.slice(0, 4));
      if (!yr) continue;
      (byY.get(yr) ?? byY.set(yr, []).get(yr)!).push(d);
    }
    for (const [year, sub] of [...byY.entries()].sort((a, b) => a[0] - b[0])) {
      if (sub.length < 5) continue;
      const sy = sub.map((d) => yOf(d.c.truth!.winner));
      const mp = sub.map((d) => d.r.memo!.p);
      memoByYear.push({
        year,
        n: sub.length,
        accuracy: r4(acc(mp, sy)),
        confident: r4(mean(mp.map((q, i) => (Math.abs(q - 0.5) > 0.25 && (q >= 0.5 ? 1 : 0) === sy[i] ? 1 : 0)))),
      });
    }
  }

  return {
    country,
    clean,
    memoByYear: memoByYear.length ? memoByYear : undefined,
    subsets,
    name: country === "us" ? "U.S. Supreme Court" : "Supreme Court of India",
    sideNames: sideNamesFor(country),
    n: dec.length,
    accuracy: r4(acc(final, ys)),
    baselines,
    brier: r4(brier(final, ys)),
    auc: r4(auc(final, ys)),
    aucPrior: r4(auc(prior, ys)),
    logLoss: r4(logLoss(final, ys)),
    calibration: calibration(final, ys),
    progress,
    byTerm,
    justices,
    memo: memo.length ? memo : undefined,
    cases: dec.map((d) => summarize(d.c, d.r)),
  };
}

function detail(c: CaseFile, r: RunFile): CaseDetail {
  const s = summarize(c, r);
  const last = r.steps.at(-1)!;
  return {
    ...s,
    court: c.court,
    petitioner: c.parties.petitioner,
    respondent: c.parties.respondent,
    sideNames: { petitioner: c.parties.petitionerLabel, respondent: c.parties.respondentLabel },
    facts: c.facts,
    question: c.question,
    disposition: c.truth?.disposition,
    decidedAt: c.truth?.decidedAt,
    argued: c.meta.argued,
    url: c.meta.url,
    bench: c.bench.map((j) => {
      const vote = c.truth?.votes?.[j.id];
      const pf = last.justices?.[j.id];
      return {
        ...j,
        vote,
        pFinal: pf === undefined ? undefined : r4(pf),
        correct: vote && pf !== undefined ? (pf >= 0.5 ? "petitioner" : "respondent") === vote : null,
      };
    }),
    steps: r.steps.map((st) => ({
      idx: st.idx,
      label: st.idx === 0 ? "Facts" : c.chunks[st.idx - 1]!.label,
      section: st.idx === 0 ? "Before argument" : c.chunks[st.idx - 1]!.section,
      p: r4(st.p),
      pNoul: r4(st.pNoul),
      pChoice: r4((st.pFwd + st.pRev) / 2),
      justices: st.justices ? Object.fromEntries(Object.entries(st.justices).map(([k, v]) => [k, r4(v)])) : undefined,
      excerpt: st.idx === 0 ? [] : excerpt(c.chunks[st.idx - 1]!.turns),
    })),
    memoP: r.memo ? r4(r.memo.p) : undefined,
  };
}

// ───────── other models (Claude / GPT via CLI, src/llm.ts) ─────────
const RIVALS = [
  { model: "claude-opus-5-5", label: "Claude Opus 5.5" },
  { model: "gpt-6.2-sol", label: "GPT-6.2 Sol" },
];
async function rivalP(model: string, mode: "live" | "memo", id: string): Promise<number | null> {
  const r = await readJson<{ p_petitioner: number }>(p(`data/runs/llm/${model}/${mode}/${id}.json`));
  return r ? r.p_petitioner : null;
}

// ───────── main ─────────
const countries: CountrySummary[] = [];
const live: LiveCase[] = [];
let tokens = 0,
  calls = 0,
  ncases = 0;
for (const country of ["us", "in"] as Country[]) {
  const rows = await load(country);
  for (const { c, r } of rows) {
    tokens += r.steps.reduce((a, s) => a + s.tokens, 0);
    calls += r.steps.length + (r.memo ? 1 : 0);
    ncases++;
    await writeJson(`${OUT}/cases/${c.id}.json`, detail(c, r));
    if (!c.truth && country === "us") {
      const last = r.steps.at(-1)!;
      const pf = r4(last.p);
      live.push({
        id: c.id,
        title: c.title,
        docket: c.docket,
        argued: c.meta.argued,
        pFinal: pf,
        predicted: pf >= 0.5 ? "petitioner" : "respondent",
        confidence: r4(Math.abs(pf - 0.5) * 2),
        spark: r.steps.map((s) => r4(s.p)),
        justices: c.bench.map((j) => ({ id: j.id, short: j.short, p: r4(last.justices?.[j.id] ?? NaN) })),
        predictedAt: r.createdAt,
        rivals: (
          await Promise.all(RIVALS.map(async (m) => ({ ...m, p: await rivalP(m.model, "live", c.id) })))
        ).filter((x): x is { model: string; label: string; p: number } => x.p !== null),
      });
    }
  }
  const s = countrySummary(country, rows);
  if (s?.clean) {
    // name-only probe on the same clean cases: Jev vs other models
    const sub = rows.filter(({ c }) => c.truth && s.clean!.terms.includes(c.term));
    const score = async (get: (id: string, r: RunFile) => Promise<number | null>) => {
      let n = 0, ok = 0, sure = 0;
      for (const { c, r } of sub) {
        const q = await get(c.id, r);
        if (q === null) continue;
        const right = (q >= 0.5) === (c.truth!.winner === "petitioner");
        n++;
        if (right) ok++;
        if (right && Math.abs(q - 0.5) > 0.25) sure++;
      }
      return { n, accuracy: r4(ok / (n || 1)), confident: r4(sure / (n || 1)) };
    };
    const out: NonNullable<CountrySummary["rivalsMemo"]> = [
      { model: MODEL, label: "Jev", ...(await score(async (_id, r) => r.memo?.p ?? null)) },
    ];
    for (const m of RIVALS) {
      const x = await score((id) => rivalP(m.model, "memo", id));
      if (x.n) out.push({ ...m, ...x });
    }
    if (out.length > 1) s.rivalsMemo = out;
  }
  if (s) countries.push(s);
  console.log(country, rows.length, "cases", s ? `acc=${s.accuracy} brier=${s.brier} n=${s.n}` : "(no decided)");
}
live.sort((a, b) => (a.argued ?? "").localeCompare(b.argued ?? ""));
const index: SiteIndex = {
  generatedAt: new Date().toISOString(),
  model: MODEL,
  totals: { cases: ncases, jevCalls: calls, tokens, usd: r4((tokens / 1e6) * 0.021) },
  countries,
  live,
};
await writeJson(`${OUT}/index.json`, index);
console.log("live:", live.length, "totals:", index.totals);
