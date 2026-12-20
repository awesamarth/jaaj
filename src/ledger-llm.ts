// Freeze Claude's and GPT's predictions on the same 20 open cases into their own hashed ledger.
// Never touches the Jev ledger. usage: bun src/ledger-llm.ts
import { existsSync } from "node:fs";
import { p } from "./lib/util";

const JEV = await Bun.file(p("ledger/ot2026-sealed-2026-12-19.json")).json();
const MODELS = [
  { id: "claude-opus-5-5", label: "Claude Opus 5.5", via: "Claude Code CLI 2.1.351, effort high, all tools disabled" },
  { id: "gpt-6.2-sol", label: "GPT-6.2", via: "Codex CLI 0.178.0, reasoning effort high, read-only sandbox, no network" },
];
const entries = [];
for (const j of JEV.predictions) {
  const id = `us-2026-${j.docket}`;
  const models: Record<string, unknown> = {};
  for (const m of MODELS) {
    const r = await Bun.file(p(`data/runs/llm/${m.id}/live/${id}.json`)).json();
    models[m.id] = {
      prediction: r.p_petitioner >= 0.5 ? "petitioner" : "respondent",
      p_petitioner: r.p_petitioner,
      justices: r.justices,
      reason: r.reason,
      predicted_at: r.predicted_at,
    };
  }
  entries.push({ docket: j.docket, case: j.case, argued: j.argued, petitioner: j.petitioner, respondent: j.respondent, models });
}
const ledger = {
  title: "Jev v. The Court — Claude and GPT predictions on the same 20 undecided cases, U.S. Supreme Court October Term 2026",
  models: MODELS,
  method:
    "Each model read the same facts, question presented and oral-argument transcript Jev read (same 24k-token cap), with no tools, no internet and no access to any decision, and returned p_petitioner and a probability for each justice. prediction = petitioner if p_petitioner >= 0.5.",
  sealed_at: new Date().toISOString(),
  predictions: entries,
};
const body = JSON.stringify(ledger, null, 2) + "\n";
const hash = new Bun.CryptoHasher("sha256").update(body).digest("hex");
const day = ledger.sealed_at.slice(0, 10);
const name = `ot2026-claude-gpt-${day}`;
if (existsSync(p(`ledger/${name}.json`))) throw new Error(`ledger/${name}.json exists; refusing to overwrite`);
await Bun.write(p(`ledger/${name}.json`), body);
await Bun.write(p(`ledger/${name}.sha256`), `${hash}  ${name}.json\n`);
console.log(`${entries.length} cases sealed -> ledger/${name}.json\nsha256 ${hash}`);
