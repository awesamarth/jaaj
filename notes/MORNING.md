# Good morning — overnight results

Site: **http://localhost:3000** (tmux session `jevcourt`; restart with `tmux new -d -s jevcourt 'bun --hot site/server.ts'`).

## What ran
| | cases |
|---|---|
| U.S. Supreme Court, OT2015–OT2025 + 1 decided OT2026 | 664 |
| U.S. OT2026 live (argued, undecided) | 20 |
| Supreme Court of India, 2023–2026 | 221 |
| **Total** | **905** cases · **11,339** Jev calls · **106M** tokens · **≈ $2.23** |

Each case = facts + question presented, then the transcript fed in ~12 chunks; Jev asked after every chunk (Noul + Choice in both orders + one Noul per justice). Plus a "name-only" memory probe per case. Headline p = mean(Noul, mean(Choice fwd, Choice rev)) — fixed before looking at results.

## Results

### U.S. — the honest headline: cases beyond Jev's memory
The memory probe (case name only, no facts, no transcript) shows Jev **remembers older cases**: 84% right on OT2015, 81% on OT2018 from the name alone. On OT2024–25 the probe falls to chance (45%). So the clean test set is OT2024+:

| OT2024–OT2026 decided, n = 119 | accuracy |
|---|---|
| **Jev, after full oral argument** | **79.0%** (Brier 0.160) |
| Always "petitioner wins" | 67.2% |
| Jev, facts only (before argument) | 60.5% |
| Jev, case name only (memory probe) | 45.4% ← chance: not memorized |

Ranking quality (AUC, threshold-free) on the same 119: **0.59 from facts alone → 0.86 after the argument.** The argument is what Jev reads.

Calibration (all US): good, slightly underconfident — when Jev says 86%, it happens 91%.

Context (published, not re-run by us): Katz, Bommarito & Blackman 2017 ML model ≈ 70%; Ruger et al. 2004 legal experts ≈ 59%.

### U.S. — all terms (n = 664, partly memorized, treat as upper bound)
- Jev final 83.7%, Brier 0.120 · always-petitioner 66.9% · facts-only 75.9% · name-only 69.6%.
- Accuracy rises as Jev listens: 75.9% (facts) → 81.9% (30% through) → 83.7% (full argument).
- Noul alone 83.6% · Choice alone 82.8% · bench tally of per-justice predictions 81.5%.
- Per-justice vote prediction: 76.5% over 5,767 votes. Most predictable: **Jackson 87%**, Kennedy 80%, Gorsuch 80%. Least: **Thomas 73%, Alito 73%**, Kavanaugh 74%.

### India (n = 221, verdict stripped, leak-checked) — humbling
- Overall 67.4% vs 67.0% "always appellant" → **no better than the base rate**. Brier 0.202 vs 0.221 (slightly better probabilities).
- **But:** when both sides' counsel submissions are in the record (n = 57): **73.7% vs 63.2%**. With facts only (n = 139): 64.0% vs 68.4%.
- Story: *Jev needs to hear the argument* — same as the U.S. facts-only → full-argument jump.
- Jev's mean P(appellant) ≈ 0.50, while Indian SC appeals succeed 67% of the time — it doesn't know the court's base rate.
- Its *ranking* is good though: **AUC 0.79** (0.60 facts-only). Reliability curve is monotonic but every bin sits 15–20 pts too low (says 55% → appellants win 80%). So Jev reads Indian cases well; it's just pessimistic about appellants. (We did NOT re-threshold — that would be fitting on the test set.)

### Live: sealed OT2026 predictions
20 argued-but-undecided cases. File: `ledger/ot2026-sealed-2026-12-19.json`
**SHA-256 `8d2044c2e324ad92a6b403f26f6b11f7255f69356aea154010b7e768d6b61a51`** — tweet this hash now; when decisions drop (through June 2027) anyone can verify we didn't edit the predictions.
Strongest calls: Anderson v. Intel → respondent (12%), Hoffmann v. WBI → respondent (25%), Maxwell v. Dinis → petitioner (82%), Grand v. University Heights → petitioner (82%), Guerrero v. Johnson → petitioner (78%).
To update when decisions come: `bun src/us/fetch.ts 2026 2026 && bun src/us/build.ts 2026 2026 && bun src/export.ts` (do NOT re-run Jev on those cases — the sealed numbers are the prediction).

## Ready-to-post clips → `clips/` (~28 s, H.264, square 1080² / landscape 1920×1080 / portrait 1080×1350)
- `us-2025-24-539-*` Chiles v. Salazar — best one: 55% → 71%, Called it, 8/9 justices incl. Jackson's dissent.
- `us-2024-23-477-*` Skrmetti — 8/9 justices.
- `us-2025-24-109-*` Louisiana v. Callais — argument flips Jev to the right side (narrowly: 55%).
Render more: `bun site/tools/clip.ts <case-id> [--formats square,landscape,portrait]`. Any case deep-links: `http://localhost:3000/#case=<id>`.
Before posting publicly: set absolute `og:image` URL in `site/index.html` once there's a domain.

## Demo-clip candidates (all beyond Jev's memory)
- **Louisiana v. Callais** (OT2025, 6–3 respondent): Jev opens at 69% for Louisiana, the argument drags it under 50%, ends 45% → correct.
- **Chiles v. Salazar** (OT2025, 8–1 petitioner): climbs 55% → 71%; per-justice 8/9 right, calls **Jackson as a dissenter**.
- **United States v. Skrmetti** (OT2024, 6–3 respondent): 8/9 justices right; liberal trio at 85–88% vs conservatives 13–37%.
- Misses worth showing honestly: Oklahoma v. Castro-Huerta (Jev 93% wrong, 5–4), Haaland v. Brackeen (89% wrong).

## Draft thread
1. We hid the verdict from an AI and let it read real Supreme Court oral arguments, line by line. Then we unsealed the real decisions. [clip: Callais replay]
2. On cases it couldn't have memorized (OT2024–25): Jev called 79% right. Always-betting-petitioner gets 67%. Published ML models ~70%, legal experts ~59%.
3. How we know it's not memory: given only the case name, Jev is at chance (45%) on these. On 2015 cases it's 84% — it remembers those, so we don't count them.
4. It gets sharper as it listens: facts alone 61% → full argument 79%. [progress chart]
5. Per-justice: 77% of 5,767 votes. Easiest to read: Jackson (87%). Hardest: Thomas & Alito (73%).
6. India: verdicts stripped from 221 judgments. Facts only → base-rate. With both sides' arguments → 74% vs 63%.
7. Receipts: 20 undecided cases, predictions sealed tonight. SHA-256: 8d2044c2…b61a51. Check back in June.
8. Total cost of 11,339 Jev calls over 106M tokens: $2.23.

## Decisions left for you
- **Public URL / deploy**: site is local only. It's static data + Bun; can deploy anywhere (or `bun build` to static).
- **Claude/GPT baseline** on the clean 119 cases — needs an Anthropic/OpenAI API key; not run.
- **Hash tweet**: post the ledger hash ASAP so the receipts timestamp is public.
- Re-run the live set with a newer Jev model later? Keep the sealed file as the official prediction either way.

## Caveats
- Oyez "facts of the case" are written by Oyez editors (sometimes after the decision); we strip sentences that state the outcome, but subtle framing may remain — another reason to lead with OT2024+ and argument-driven gains.
- India: some cases contain interim orders (stay granted, "leave granted") that correlate with outcomes; India "question" is sometimes from the post-decision headnote (neutral wording only).
- Ties/unusual dispositions dropped (SCDB partyWinning = 2, 3 cases).
