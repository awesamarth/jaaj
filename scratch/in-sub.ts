import { Glob } from "bun";
const g: Record<string, { p: number; y: number }[]> = {};
for await (const f of new Glob("*.json").scan("data/cases/in")) {
  const c = await Bun.file(`data/cases/in/${f}`).json();
  const r = await Bun.file(`data/runs/jev-1.16.0/in/${f}`).json();
  const sub = (c.meta.leakFlags ?? []).map(String).find((s: string) => s.startsWith("submissions="))?.split("=")[1] ?? "?";
  (g[sub] ??= []).push({ p: r.steps.at(-1).p, y: c.truth.winner === "petitioner" ? 1 : 0 });
}
for (const [k, v] of Object.entries(g)) {
  const acc = v.filter(x => (x.p >= .5 ? 1 : 0) === x.y).length / v.length, base = v.filter(x => x.y).length / v.length;
  console.log(k.padEnd(16), "n", v.length, "acc", acc.toFixed(3), "base", Math.max(base, 1 - base).toFixed(3));
}
