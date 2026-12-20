import { ask } from "../src/lib/jev";
const c = await Bun.file("data/cases/us/us-2026-25-352.json").json();
const mod = await import("../src/lib/types");
const lines: string[] = [];
for (const ch of c.chunks) for (const t of ch.turns) lines.push(`${t.speaker}: ${t.text}`);
const state = { court: c.court, case: c.title, petitioner: c.parties.petitioner, respondent: c.parties.respondent, facts: c.facts, question_presented: c.question, oral_argument_transcript: lines };
const pet = c.parties.petitioner;
const q3: any = {
  noul: { type: "noul", instructions: `The Supreme Court will rule in favor of the petitioner, ${pet}.` },
  fwd: { type: "choice", instructions: "Predict the Supreme Court's final decision.", criteria: { petitioner: "for petitioner", respondent: "for respondent" } },
};
const q12: any = { ...q3 };
c.bench.forEach((j: any, i: number) => q12["j" + i] = { type: "noul", instructions: `Justice ${j.short} will vote in favor of the petitioner, ${pet}.` });
let t = performance.now(); const a = await ask(state, q3); console.log("2q", a.usage, Math.round(performance.now() - t) + "ms", JSON.stringify(a.answers));
t = performance.now(); const b = await ask(state, q12); console.log("11q", b.usage, Math.round(performance.now() - t) + "ms", JSON.stringify(b.answers));
console.log("est tokens", Math.ceil(JSON.stringify(state).length / 4));
