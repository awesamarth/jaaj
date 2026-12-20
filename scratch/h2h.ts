import { Glob } from "bun";
const R = "data/runs";
const models = ["claude-opus-5-5", "gpt-6.2-sol"];
const truth = async (id: string) => (await Bun.file(`data/cases/us/${id}.json`).json()).truth;
// memo: name-only on clean set
console.log("NAME ONLY (119 recent decided cases)");
const ids: string[] = [];
for await (const f of new Glob("*.json").scan(`${R}/llm/${models[0]}/memo`)) ids.push(f.replace(".json", ""));
const rows: Record<string, { acc: number; conf: number; n: number; byYear: Record<string, [number, number, number]> }> = {};
for (const m of [...models, "jev"]) {
  let acc = 0, conf = 0, n = 0; const byYear: Record<string, [number, number, number]> = {};
  for (const id of ids) {
    const t = await truth(id);
    const p = m === "jev" ? (await Bun.file(`${R}/jev-1.16.0/us/${id}.json`).json()).memo.p : (await Bun.file(`${R}/llm/${m}/memo/${id}.json`).json()).p_petitioner;
    const y = t.winner === "petitioner" ? 1 : 0;
    const ok = (p >= 0.5 ? 1 : 0) === y ? 1 : 0;
    const c = ok && Math.abs(p - 0.5) > 0.25 ? 1 : 0;
    acc += ok; conf += c; n++;
    const yr = t.decidedAt.slice(0, 4); (byYear[yr] ??= [0, 0, 0]); byYear[yr][0]++; byYear[yr][1] += ok; byYear[yr][2] += c;
  }
  rows[m] = { acc: acc / n, conf: conf / n, n, byYear };
  console.log(m.padEnd(16), "acc", (100 * acc / n).toFixed(1), "sure&right", (100 * conf / n).toFixed(1), "n", n,
    Object.entries(byYear).sort().map(([y, [k, a, c]]) => `${y}: n=${k} acc=${Math.round(100 * a / k)} sure=${Math.round(100 * c / k)}`).join(" | "));
}
// live
console.log("\nOPEN CASES (20)");
const led = await Bun.file("ledger/ot2026-sealed-2026-12-19.json").json();
const lines: string[] = [];
let agreeAll = 0;
for (const pr of led.predictions) {
  const id = `us-2026-${pr.docket}`;
  const c = (await Bun.file(`${R}/llm/${models[0]}/live/${id}.json`).json());
  const g = (await Bun.file(`${R}/llm/${models[1]}/live/${id}.json`).json());
  const s = (p: number) => (p >= 0.5 ? "P" : "R");
  if (s(pr.p_petitioner) === s(c.p_petitioner) && s(c.p_petitioner) === s(g.p_petitioner)) agreeAll++;
  lines.push(`${pr.docket.padEnd(8)} jev ${pr.p_petitioner.toFixed(2)} claude ${c.p_petitioner.toFixed(2)} gpt ${g.p_petitioner.toFixed(2)}  ${pr.case.slice(0, 50)}`);
}
console.log(lines.join("\n"));
const pet = (m: string) => led.predictions.length;
console.log("all three agree on side:", agreeAll, "/ 20");
for (const m of models) {
  let ag = 0; let pp = 0;
  for (const pr of led.predictions) { const x = (await Bun.file(`${R}/llm/${m}/live/us-2026-${pr.docket}.json`).json()).p_petitioner; if ((x >= 0.5) === (pr.p_petitioner >= 0.5)) ag++; if (x >= 0.5) pp++; }
  console.log(m, "agrees with jev:", ag, "/20; picks petitioner:", pp);
}
console.log("jev picks petitioner:", led.predictions.filter((x: any) => x.p_petitioner >= 0.5).length);
