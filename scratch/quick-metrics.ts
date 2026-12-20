import { Glob } from "bun";
const C = process.env.C ?? "us";
const M = "jev-1.16.0";
const terms = process.argv.slice(2).map(Number);
const rows: any[] = [];
for await (const f of new Glob("*.json").scan(`data/cases/${C}`)) {
  const c = await Bun.file(`data/cases/${C}/${f}`).json();
  if (!c.truth || (terms.length && !terms.includes(c.term))) continue;
  const rf = Bun.file(`data/runs/${M}/${C}/${f}`); if (!(await rf.exists())) continue;
  rows.push({ c, r: await rf.json() });
}
const y = rows.map(x => x.c.truth.winner === "petitioner" ? 1 : 0);
const m = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length;
const acc = (ps: number[]) => m(ps.map((p, i) => (p >= .5 ? 1 : 0) === y[i] ? 1 : 0));
const br = (ps: number[]) => m(ps.map((p, i) => (p - y[i]) ** 2));
const L = (f: (x: any) => number) => rows.map(f);
const show = (name: string, ps: number[]) => console.log(name.padEnd(22), "acc", acc(ps).toFixed(3), "brier", br(ps).toFixed(3), "meanP", m(ps).toFixed(2));
console.log("n", rows.length, "base rate pet", m(y).toFixed(3));
show("final p", L(x => x.r.steps.at(-1).p));
show("final noul", L(x => x.r.steps.at(-1).pNoul));
show("final choice", L(x => (x.r.steps.at(-1).pFwd + x.r.steps.at(-1).pRev) / 2));
show("final fwd", L(x => x.r.steps.at(-1).pFwd));
show("final rev", L(x => x.r.steps.at(-1).pRev));
show("prior p", L(x => x.r.steps[0].p));
show("memo", L(x => x.r.memo.p));
show("max-step mean p", L(x => m(x.r.steps.slice(1).map((s: any) => s.p))));
// justices
let jn = 0, jc = 0;
for (const x of rows) { const js = x.r.steps.at(-1).justices ?? {}; for (const [id, p] of Object.entries<number>(js)) { const v = x.c.truth.votes?.[id]; if (!v) continue; jn++; if ((p >= .5 ? "petitioner" : "respondent") === v) jc++; } }
console.log("justice votes acc", (jc / jn).toFixed(3), "n", jn);
