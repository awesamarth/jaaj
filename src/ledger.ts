// Freeze Jev's predictions for undecided cases into a timestamped, hashed ledger.
// Tweet the SHA-256 now; anyone can verify the file later, after the Court rules.
// usage: bun src/ledger.ts
import { Glob } from "bun";
import { mkdir } from "node:fs/promises";
import { MODEL } from "./lib/jev";
import type { CaseFile, RunFile } from "./lib/types";
import { p, readJson } from "./lib/util";

const entries: any[] = [];
for await (const f of new Glob("*.json").scan(p("data/cases/us"))) {
  const c = (await readJson<CaseFile>(p(`data/cases/us/${f}`)))!;
  if (c.truth) continue;
  const r = await readJson<RunFile>(p(`data/runs/${MODEL}/us/${f}`));
  if (!r) continue;
  const last = r.steps.at(-1)!;
  const pf = Math.round(last.p * 1000) / 1000;
  entries.push({
    docket: c.docket,
    case: c.title,
    argued: c.meta.argued,
    petitioner: c.parties.petitioner,
    respondent: c.parties.respondent,
    prediction: pf >= 0.5 ? "petitioner" : "respondent",
    p_petitioner: pf,
    justices: Object.fromEntries(c.bench.map((j) => [j.short, Math.round((last.justices?.[j.id] ?? NaN) * 1000) / 1000])),
    predicted_at: r.createdAt,
  });
}
entries.sort((a, b) => a.docket.localeCompare(b.docket, "en", { numeric: true }));
const ledger = {
  title: "Jev v. The Court — sealed predictions, U.S. Supreme Court October Term 2026",
  model: MODEL,
  method:
    "Jev read the facts, question presented and full oral-argument transcript (Oyez), with no access to any decision. p_petitioner = mean(Noul, mean of Choice in both option orders).",
  sealed_at: new Date().toISOString(),
  predictions: entries,
};
const body = JSON.stringify(ledger, null, 2) + "\n";
const hash = new Bun.CryptoHasher("sha256").update(body).digest("hex");
const day = ledger.sealed_at.slice(0, 10);
await mkdir(p("ledger"), { recursive: true });
const file = p(`ledger/ot2026-sealed-${day}.json`);
await Bun.write(file, body);
await Bun.write(p(`ledger/ot2026-sealed-${day}.sha256`), `${hash}  ot2026-sealed-${day}.json\n`);
console.log(`${entries.length} predictions sealed -> ${file}\nsha256 ${hash}`);
