import { Glob } from "bun";
const rows: any[] = [];
for await (const f of new Glob("*.json").scan("data/cases/us")) {
  const c = await Bun.file(`data/cases/us/${f}`).json(); if (!c.truth) continue;
  const r = await Bun.file(`data/runs/jev-1.16.0/us/${f}`).json();
  rows.push({ term: c.term, date: c.truth.decidedAt, y: c.truth.winner === "petitioner" ? 1 : 0, m: r.memo.p, f: r.steps.at(-1).p });
}
const stat = (xs: any[]) => { const n = xs.length, acc = xs.filter(x => (x.m >= .5 ? 1 : 0) === x.y).length / n, base = xs.filter(x => x.y).length / n;
  const conf = xs.reduce((s, x) => s + Math.abs(x.m - .5), 0) / n;
  // "confidently right": |p-0.5|>0.25 and right
  const cr = xs.filter(x => Math.abs(x.m - .5) > .25 && (x.m >= .5 ? 1 : 0) === x.y).length / n;
  return `n=${String(n).padStart(3)} nameOnly=${(acc*100).toFixed(0)}%  majority=${(Math.max(base,1-base)*100).toFixed(0)}%  edge=${((acc-Math.max(base,1-base))*100).toFixed(0).padStart(3)}  confidentRight=${(cr*100).toFixed(0)}%`; };
console.log("BY TERM"); for (const t of [...new Set(rows.map(r => r.term))].sort()) console.log(t, stat(rows.filter(r => r.term === t)));
console.log("\nBY DECISION DATE (half-years)");
const buckets: Record<string, any[]> = {};
for (const r of rows) if (r.date >= "2022-07") { const [y, m] = r.date.split("-"); const k = `${y}-${+m <= 6 ? "H1" : "H2"}`; (buckets[k] ??= []).push(r); }
for (const k of Object.keys(buckets).sort()) console.log(k, stat(buckets[k]));
