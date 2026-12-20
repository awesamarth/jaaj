# Jev v. The Court

We hide the verdict, let **Jev** (TypeSafe's calibrated decision model, `jev-1.16.0`) read a real case piece by piece, record what it believes after every piece, then unseal the real decision and compare.

- **US**: U.S. Supreme Court oral-argument transcripts (Oyez) → outcomes + every justice's vote (Supreme Court Database 2026 r01, terms ≤ 2025).
- **India**: Supreme Court of India judgments (AWS Open Data, CC-BY-4.0), stripped down to facts + counsel submissions, leak-checked.
- **Live**: argued-but-undecided OT2026 SCOTUS cases. Predictions sealed in `ledger/` with a SHA-256 hash before the Court rules.

## Run it

```sh
bun install
bun run site                  # http://localhost:3000  (tmux session "jevcourt" keeps it running)

# pipeline (all cached + resumable)
bun src/us/fetch.ts 2015 2026 # download Oyez lists, case JSON, transcripts  -> data/raw/oyez
bun src/us/build.ts 2015 2026 # normalize + strip leaks + join SCDB          -> data/cases/us
bun src/india/fetch.ts && bun src/india/build.ts && bun src/india/leakcheck.ts   -> data/cases/in
bun src/run.ts us             # Jev, chunk by chunk                          -> data/runs/jev-1.16.0/us
bun src/run.ts in
bun src/export.ts             # metrics + site data                          -> data/site
bun src/ledger.ts             # seal live predictions                        -> ledger/
```

`.env` holds `TYPESAFE_API_KEY` (copied from ~/.jevdrive/config.json, never printed, git-ignored).

## How Jev is asked

For each case with N transcript chunks we make N+1 independent calls (Jev is stateless):
step 0 = facts + question presented only; step k = facts + question + transcript through chunk k
(transcript capped at ~24k tokens, oldest lines dropped first if needed). Each call asks, over one shared state:

| id | type | question |
|---|---|---|
| `noul` | Noul | "The Supreme Court will rule in favor of the petitioner, X (reversing or vacating the judgment below)." |
| `fwd` | Choice | petitioner / respondent (petitioner listed first) |
| `rev` | Choice | respondent / petitioner (order flipped, cancels position bias) |
| `j0..j8` | Noul | "Justice K will vote in favor of the petitioner, X …" (one per justice) |

Headline belief **p = mean(Noul, mean(fwd, rev))**, fixed before looking at any results.
Memory probe: same questions with only case name + docket + term (no facts, no transcript).

Jev bills the shared state once, so the 12 questions cost almost nothing extra: a full case ≈ 150–200k tokens ≈ $0.004.

## Deploy

Live at https://jaaj.awesamarth.dev (Cloudflare Worker `jaaj`, assets only, custom domain set in `cloudflare.config.ts`).

```sh
bun src/export.ts        # if data changed
bun site/build.ts        # -> dist/ (app + data + ledger, ledger hashes re-checked)
bunx cf deploy dist
```

## Claude / GPT head-to-head

`bun src/llm.ts <claude|gpt> <live|memo>` runs Claude Opus 5.5 (`claude -p`) and GPT-6.2 (`codex exec`) with no tools or internet on the same transcripts Jev read. `src/ledger-llm.ts` sealed their calls on the 20 open cases in `ledger/ot2026-claude-gpt-2026-12-20.json` (SHA-256 `b650052193f3bcac70628bf1199a6a25f588ca7e79ed8459f524aec433dc599a`). The Jev ledger is untouched.
