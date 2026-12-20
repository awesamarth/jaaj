// User-facing wording helpers. All prose follows notes/copy.md.
import type { CountrySummary } from "./data";

/** U.S. terms start in October and rule by June, so a term's rulings come out the following year. */
export function yearDecided(term: number, country: "us" | "in" | string) {
  return country === "us" ? term + 1 : term;
}

/** "2024 and 2025 terms" / "2024 term" */
export function termsPhrase(terms: number[]) {
  const t = [...new Set(terms)].sort();
  if (!t.length) return "";
  if (t.length === 1) return `${t[0]} term`;
  return `${t.slice(0, -1).join(", ")} and ${t[t.length - 1]} terms`;
}

const WORDS = [
  "zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten",
  "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty",
];
export function numberWord(n: number, capital = false) {
  const w = n >= 0 && n <= 20 ? WORDS[n]! : String(n);
  return capital ? w.charAt(0).toUpperCase() + w.slice(1) : w;
}

/** Map export labels to the copy-deck bar labels. */
export function baselineLabel(label: string, s: Pick<CountrySummary, "sideNames">) {
  const pet = s.sideNames.petitioner.toLowerCase();
  const l = label.toLowerCase();
  if (/always/.test(l)) return `Always pick the ${pet}`;
  if (/facts only/.test(l)) return "Jev, facts only";
  if (/name only/.test(l)) return "Jev, case name only";
  if (/noul/.test(l)) return "Jev, yes/no question only";
  if (/choice/.test(l)) return "Jev, two-option question only";
  if (/bench|tally|justice/.test(l)) return "Jev, majority of its justice calls";
  return label.replace(/^Jev\s*·\s*/i, "Jev, ").replace(/\s*\(.*\)$/, "");
}

export function subsetLabel(label: string) {
  const l = label.toLowerCase();
  if (/both/.test(l)) return "Both sides' arguments";
  if (/facts only|no counsel/.test(l)) return "Facts only";
  if (/appellant/.test(l)) return "Appellant's arguments only";
  if (/respondent/.test(l)) return "Respondent's arguments only";
  return label;
}

/** Section name for the replay track: Facts · Petitioner · Amicus · Respondent · Rebuttal · Reargument */
export function sectionLabel(section: string) {
  const t = section.toLowerCase().trim();
  if (/^re-?argument/.test(t)) return "Reargument";
  if (t.startsWith("facts") || t.startsWith("before") || t.startsWith("background")) return "Facts";
  if (t.includes("rebuttal")) return "Rebuttal";
  if (t.includes("amicus") || t.includes("united states")) return "Amicus";
  if (t.startsWith("petitioner")) return "Petitioner";
  if (t.startsWith("appellant")) return "Appellant";
  if (t.startsWith("respondent")) return "Respondent";
  if (t.startsWith("analysis") || t.startsWith("discussion")) return "Discussion";
  return section.charAt(0).toUpperCase() + section.slice(1);
}

export const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
