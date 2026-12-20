// Print a built India case in readable form:  bun src/india/show.ts in-2026_1_424_438 [--truth]
import type { CaseFile } from "../lib/types";
import { p } from "../lib/util";

const id = process.argv[2]!;
let f = Bun.file(p(`data/cases/in/${id}.json`));
if (!(await f.exists())) f = Bun.file(p(`data/cases/in-excluded/${id}.json`));
const c = (await f.json()) as CaseFile;
console.log(`# ${c.title}  [${c.id}]  ${c.docket}`);
console.log(`bench: ${c.bench.map((j) => j.name).join(", ")} | lower: ${c.lowerCourt ?? "-"}`);
console.log(`FACTS: ${c.facts}\nQUESTION: ${c.question}`);
for (const ch of c.chunks) {
  console.log(`\n=== ${ch.idx}. ${ch.label} (${ch.section})`);
  for (const t of ch.turns) console.log(`[${t.speaker}${t.side ? "/" + t.side : ""}] ${t.text}`);
}
if (process.argv.includes("--truth")) console.log("\nTRUTH:", c.truth, c.meta.leakFlags);
