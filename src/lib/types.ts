// ───────────────────────────── Data contract ─────────────────────────────
// Normalized case format shared by the US (SCOTUS) and India pipelines.
// Everything in a CaseFile EXCEPT `truth` may be shown to Jev.

export type Country = "us" | "in";
export type Side = "petitioner" | "respondent";

export interface Turn {
  speaker: string; // display name, e.g. "Justice Kagan", "Paul D. Clement"
  role: "justice" | "advocate" | "record"; // "record" = narrative text (India judgments)
  side?: Side | "amicus" | null; // which side an advocate argues for
  text: string;
}

export interface Chunk {
  idx: number; // 1-based (step 0 = facts only, no chunk)
  section: string; // e.g. "Petitioner argument", "Respondent argument", "Rebuttal", "Facts", "Submissions"
  label: string; // short label for the chart, e.g. "Pet. 2/4"
  turns: Turn[];
}

export interface Justice {
  id: string; // stable id, e.g. "elena_kagan"
  name: string; // "Elena Kagan"
  short: string; // "Kagan"
}

export interface CaseFile {
  id: string; // "us-2023-22-451" | "in-2025_1_81_92"
  country: Country;
  term: number; // US: OT year. India: decision year
  docket: string;
  title: string; // "Loper Bright Enterprises v. Raimondo"
  court: string;
  parties: {
    petitioner: string;
    respondent: string;
    petitionerLabel: string; // "Petitioner" | "Appellant"
    respondentLabel: string; // "Respondent"
  };
  facts: string; // neutral pre-decision facts (leak-checked)
  question: string; // question presented
  lowerCourt?: string;
  bench: Justice[]; // justices/judges who heard it (may be empty)
  chunks: Chunk[];
  meta: { argued?: string; source: string; url?: string; leakFlags?: string[] };
  truth: Truth | null; // null => undecided (live prediction)
}

export interface Truth {
  winner: Side;
  votes?: Record<string, Side>; // justice id -> side they voted for
  split?: string; // "6-3"
  disposition?: string; // "reversed", "affirmed", "Appeal(s) allowed"...
  decidedAt?: string; // ISO date
}

// ───────────────────────────── Jev run output ─────────────────────────────

export interface StepResult {
  idx: number; // 0 = facts only
  label: string;
  section: string;
  pNoul: number; // Noul: P(petitioner wins)
  pFwd: number; // Choice P(petitioner), petitioner listed first
  pRev: number; // Choice P(petitioner), respondent listed first
  p: number; // headline belief = mean(pNoul, (pFwd+pRev)/2)
  justices?: Record<string, number>; // justice id -> P(votes for petitioner)
  tokens: number;
  truncated?: boolean;
}

export interface RunFile {
  id: string;
  model: string;
  createdAt: string;
  steps: StepResult[];
  memo?: { pNoul: number; pFwd: number; pRev: number; p: number }; // name-only probe
}
