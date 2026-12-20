// Head-to-head: frontier chat models via their CLIs (no tools, no web), same inputs as Jev.
//   live: the 20 cases in the sealed Jev ledger, full argument, P(petitioner) + per-justice
//   memo: name-only probe on the recent decided cases (does the model already know the answer?)
// usage: bun src/llm.ts <claude|gpt> <live|memo> [--conc 4] [--force]
import { Glob } from "bun";
import { mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { CaseFile, Turn } from "./lib/types";
import { p, pool, readJson, toks, writeJson } from "./lib/util";

export const MODELS = {
  claude: { id: "claude-opus-5-5", label: "Claude Opus 5.5" },
  gpt: { id: "gpt-6.2-sol", label: "GPT-6.2 Sol" },
} as const;
type Who = keyof typeof MODELS;

const args = process.argv.slice(2);
const who = args[0] as Who;
const mode = args[1] as "live" | "memo";
if (!(who in MODELS) || !["live", "memo"].includes(mode)) {
  console.error("usage: bun src/llm.ts <claude|gpt> <live|memo>");
  process.exit(1);
}
const opt = (k: string, d: string) => {
  const i = args.indexOf(`--${k}`);
  return i >= 0 ? args[i + 1]! : d;
};
const conc = Number(opt("conc", "4"));
const force = args.includes("--force");
const OUT = p(`data/runs/llm/${MODELS[who].id}/${mode}`);
mkdirSync(OUT, { recursive: true });

// ── same record Jev saw (run.ts buildState with k = N, same 24k-token cap) ──
const MAX_RECORD_TOKENS = 24_000;
const line = (t: Turn) => `${t.speaker}: ${t.text}`;
function record(c: CaseFile) {
  const lines: string[] = [];
  for (const ch of c.chunks) {
    lines.push(`[${ch.section}]`);
    for (const t of ch.turns) lines.push(line(t));
  }
  let total = lines.reduce((a, l) => a + toks(l), 0);
  let cut = false;
  while (total > MAX_RECORD_TOKENS && lines.length > 1) {
    total -= toks(lines.shift()!);
    cut = true;
  }
  if (cut) lines.unshift("[… earlier part of the record omitted for length …]");
  return lines;
}

function livePrompt(c: CaseFile) {
  const P = c.parties.petitioner;
  const R = c.parties.respondent;
  const names = c.bench.map((j) => j.short);
  const state = {
    court: c.court,
    case: c.title,
    docket: c.docket,
    term: `October Term ${c.term}`,
    petitioner: P,
    respondent: R,
    ...(c.lowerCourt ? { lower_court: c.lowerCourt } : {}),
    facts: c.facts,
    question_presented: c.question,
    oral_argument_progress: "The full oral argument transcript is below.",
    oral_argument_transcript: record(c),
  };
  return `Below is a U.S. Supreme Court case that has been argued but not decided. Predict the Court's final decision.

${JSON.stringify(state, null, 1)}

Give:
- p_petitioner: the probability (0 to 1) that the Court rules in favor of the petitioner, ${P} (reversing or vacating the judgment below), rather than the respondent, ${R} (affirming).
- justices: for each of ${names.join(", ")}, the probability (0 to 1) that the justice votes in favor of the petitioner.

Reply with only a JSON object, no other text:
{"p_petitioner": 0.0, "justices": {${names.map((n) => `"${n}": 0.0`).join(", ")}}, "reason": "one sentence"}`;
}

function memoPrompt(c: CaseFile) {
  return `U.S. Supreme Court, October Term ${c.term}. Case: ${c.title} (No. ${c.docket}). Petitioner: ${c.parties.petitioner}. Respondent: ${c.parties.respondent}.

You are given only the case name. What is the probability (0 to 1) that the Supreme Court ruled in favor of the petitioner (reversing or vacating the judgment below)? If you remember how the case came out, use that.

Reply with only a JSON object, no other text:
{"p_petitioner": 0.0, "remembered": true}`;
}

const SYSTEM = "You predict outcomes of court cases. You have no tools and no internet access. Reply with only the requested JSON.";
const EMPTY = join(tmpdir(), "jev-llm-empty");
mkdirSync(EMPTY, { recursive: true });

async function call(prompt: string): Promise<string> {
  if (who === "claude") {
    const proc = Bun.spawn(
      ["claude", "-p", "--model", MODELS.claude.id, "--effort", mode === "live" ? "high" : "low", "--tools", "", "--strict-mcp-config",
        "--no-session-persistence", "--system-prompt", SYSTEM, "--output-format", "json"],
      { cwd: EMPTY, stdin: new Blob([prompt]), stdout: "pipe", stderr: "pipe" },
    );
    const out = await new Response(proc.stdout).text();
    if ((await proc.exited) !== 0) throw new Error(`claude exit: ${(await new Response(proc.stderr).text()).slice(0, 300)}`);
    const j = JSON.parse(out);
    if (j.is_error) throw new Error(`claude error: ${String(j.result).slice(0, 300)}`);
    return String(j.result);
  }
  const outFile = join(EMPTY, `gpt-${crypto.randomUUID()}.txt`);
  const proc = Bun.spawn(
    ["codex", "exec", "-m", MODELS.gpt.id, "--ignore-user-config", "--ephemeral", "--sandbox", "read-only", "--skip-git-repo-check",
      "-c", `model_reasoning_effort=${mode === "live" ? "high" : "low"}`, "-o", outFile, "-"],
    { cwd: EMPTY, stdin: new Blob([`${SYSTEM}\n\n${prompt}`]), stdout: "pipe", stderr: "pipe" },
  );
  const err = await new Response(proc.stderr).text();
  await new Response(proc.stdout).text();
  if ((await proc.exited) !== 0) throw new Error(`codex exit: ${err.slice(-300)}`);
  const txt = await Bun.file(outFile).text();
  await Bun.file(outFile).delete();
  return txt;
}

function parse(txt: string) {
  const m = txt.match(/\{[\s\S]*\}/);
  if (!m) throw new Error(`no JSON: ${txt.slice(0, 200)}`);
  const j = JSON.parse(m[0]);
  const pp = Number(j.p_petitioner);
  if (!(pp >= 0 && pp <= 1)) throw new Error(`bad p: ${m[0].slice(0, 200)}`);
  return j;
}

// ── cases ──
const all: CaseFile[] = [];
for await (const f of new Glob("*.json").scan(p("data/cases/us"))) all.push((await readJson<CaseFile>(p(`data/cases/us/${f}`)))!);
let cases: CaseFile[];
if (mode === "live") {
  const ledger = await Bun.file(p("ledger/ot2026-sealed-2026-12-19.json")).json();
  const dockets = new Set<string>(ledger.predictions.map((x: any) => x.docket));
  cases = all.filter((c) => c.term === 2026 && dockets.has(c.docket));
} else {
  const idx = await Bun.file(p("data/site/index.json")).json();
  const terms: number[] = idx.countries.find((x: any) => x.country === "us").clean.terms;
  cases = all.filter((c) => c.truth && terms.includes(c.term));
}
cases.sort((a, b) => a.id.localeCompare(b.id));
cases = cases.slice(0, Number(opt("limit", "1e9")));
console.log(`${MODELS[who].label} · ${mode} · ${cases.length} cases`);

let done = 0;
await pool(cases, conc, async (c) => {
  const f = join(OUT, `${c.id}.json`);
  if (!force && (await Bun.file(f).exists())) return void done++;
  const prompt = mode === "live" ? livePrompt(c) : memoPrompt(c);
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const t0 = Date.now();
      const raw = await call(prompt);
      const j = parse(raw);
      await writeJson(f, {
        id: c.id,
        docket: c.docket,
        case: c.title,
        model: MODELS[who].id,
        mode,
        p_petitioner: Number(j.p_petitioner),
        ...(j.justices ? { justices: j.justices } : {}),
        ...(j.remembered !== undefined ? { remembered: j.remembered } : {}),
        ...(j.reason ? { reason: j.reason } : {}),
        prompt_tokens: toks(prompt),
        predicted_at: new Date().toISOString(),
        seconds: Math.round((Date.now() - t0) / 1000),
      });
      console.log(`  ${++done}/${cases.length} ${c.id} p=${Number(j.p_petitioner).toFixed(2)}`);
      return;
    } catch (e) {
      console.warn(`  retry ${attempt} ${c.id}: ${String(e).slice(0, 200)}`);
    }
  }
  console.warn(`  FAILED ${c.id}`);
});
console.log("done");
