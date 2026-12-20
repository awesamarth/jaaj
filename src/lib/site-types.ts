// ───────────── Site data contract (what the website reads) ─────────────
// Written by src/export.ts into data/site/. The site fetches:
//   /data/index.json            -> SiteIndex
//   /data/cases/<id>.json       -> CaseDetail
// All probabilities are P(petitioner/appellant wins) in [0,1].

import type { Country, Side } from "./types";

export interface SiteIndex {
  generatedAt: string;
  model: string; // "jev-1.16.0"
  totals: { cases: number; jevCalls: number; tokens: number; usd: number };
  countries: CountrySummary[]; // us first, then in (if available)
  live: LiveCase[]; // argued-but-undecided SCOTUS cases: Jev's on-record predictions
}

export interface CountrySummary {
  country: Country;
  name: string; // "U.S. Supreme Court" | "Supreme Court of India"
  sideNames: { petitioner: string; respondent: string }; // "Petitioner"/"Respondent" or "Appellant"/"Respondent"
  n: number;
  accuracy: number; // Jev final (after full argument) vs real outcome
  baselines: { label: string; accuracy: number; brier?: number }[]; // e.g. "Always petitioner", "Facts only (Jev, before argument)", "Name only (memory probe)"
  brier: number; // Jev final Brier score (lower = better)
  auc?: number; // ROC AUC of final p (ranking quality, threshold-free)
  aucPrior?: number; // ROC AUC of facts-only p
  logLoss: number;
  calibration: CalibrationBin[]; // reliability diagram for final predictions
  // accuracy as the argument unfolds: x = fraction of argument seen (0 = facts only, 1 = full)
  progress: { x: number; accuracy: number; brier: number }[];
  byTerm: { term: number; n: number; accuracy: number; baseline: number }[];
  justices?: JusticeScore[]; // US only
  memo?: { term: number; n: number; accuracy: number }[]; // name-only probe accuracy per term
  // name-only probe by the year the ruling came out; confident = Jev gave >75% to the side that won
  memoByYear?: { year: number; n: number; accuracy: number; confident: number }[];
  // name-only probe on the clean set for Jev and other models; confident = >75% on the side that won
  rivalsMemo?: { model: string; label: string; n: number; accuracy: number; confident: number }[];
  // headline on cases beyond Jev's memory (terms where the name-only probe is at/below chance)
  clean?: {
    label: string; // "OT2024–OT2025"
    terms: number[];
    n: number;
    accuracy: number; // Jev, full argument
    brier: number;
    baseline: number; // always-majority-side accuracy on the same cases
    prior: number; // Jev facts-only accuracy on the same cases
    memo: number; // Jev name-only accuracy on the same cases
    auc?: number;
    aucPrior?: number;
  };
  // context: India only — accuracy split by whether counsel submissions were in the record
  subsets?: { label: string; n: number; accuracy: number; baseline: number }[];
  cases: CaseSummary[];
}

export interface CalibrationBin {
  lo: number;
  hi: number;
  n: number;
  meanPred: number; // mean predicted P(petitioner)
  fracPos: number; // observed fraction petitioner won
}

export interface JusticeScore {
  id: string;
  name: string;
  short: string;
  n: number;
  accuracy: number; // Jev's accuracy predicting this justice's vote
  brier: number;
  petRate: number; // how often the justice actually voted for petitioner
}

export interface CaseSummary {
  id: string;
  country: Country;
  title: string;
  term: number;
  docket: string;
  truth: Side | null; // null = undecided
  split?: string; // "5-4"
  pPrior: number; // Jev before any argument (facts + question only)
  pFinal: number; // Jev after full argument
  correct: boolean | null;
  swing: number; // max(p) - min(p) over the trajectory
  flips: number; // times the trajectory crossed 0.5
  spark: number[]; // p at each step (step 0..N)
  surprise: number; // |truthValue - pFinal| where truthValue = 1 if petitioner won (0..1, higher = Jev more wrong)
}

export interface LiveCase {
  id: string;
  title: string;
  docket: string;
  argued?: string; // ISO date
  pFinal: number;
  predicted: Side;
  confidence: number; // |pFinal-0.5|*2
  spark: number[];
  justices?: { id: string; short: string; p: number }[];
  predictedAt: string; // ISO timestamp the prediction was made
  // other models on the same transcript (sealed in their own ledger): p = P(petitioner)
  rivals?: { model: string; label: string; p: number }[];
}

export interface CaseDetail extends CaseSummary {
  court: string;
  petitioner: string;
  respondent: string;
  sideNames: { petitioner: string; respondent: string };
  facts: string;
  question: string;
  disposition?: string;
  decidedAt?: string;
  argued?: string;
  url?: string;
  bench: { id: string; name: string; short: string; vote?: Side; pFinal?: number; correct?: boolean | null }[];
  steps: {
    idx: number;
    label: string;
    section: string;
    p: number;
    pNoul: number;
    pChoice: number; // mean of both option orders
    justices?: Record<string, number>;
    // a few representative lines from this chunk for the "replay" view (trimmed text)
    excerpt: { speaker: string; role: "justice" | "advocate" | "record"; side?: Side | "amicus" | null; text: string }[];
  }[];
  memoP?: number; // name-only probe P(petitioner)
}
