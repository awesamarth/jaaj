import { useEffect, useState } from "react";
import type { SiteIndex, CaseDetail, CaseSummary, CountrySummary } from "../../../src/lib/site-types";
export type { SiteIndex, CaseDetail, CaseSummary, CountrySummary } from "../../../src/lib/site-types";
export type { LiveCase, CalibrationBin, JusticeScore } from "../../../src/lib/site-types";
export type { Side, Country } from "../../../src/lib/types";

export type DataSource = "real" | "mock";

export async function loadIndex(): Promise<{ index: SiteIndex; source: DataSource }> {
  const r = await fetch("/data/index.json", { cache: "no-store" });
  if (!r.ok) throw new Error(`index.json: HTTP ${r.status}`);
  const source = (r.headers.get("X-Data-Source") as DataSource) ?? "real";
  return { index: (await r.json()) as SiteIndex, source };
}

const caseCache = new Map<string, Promise<CaseDetail>>();
export function loadCase(id: string): Promise<CaseDetail> {
  let p = caseCache.get(id);
  if (!p) {
    p = fetch(`/data/cases/${encodeURIComponent(id)}.json`, { cache: "no-store" }).then((r) => {
      if (!r.ok) throw new Error(`case ${id}: HTTP ${r.status}`);
      return r.json() as Promise<CaseDetail>;
    });
    p.catch(() => caseCache.delete(id));
    caseCache.set(id, p);
  }
  return p;
}

export function useCase(id: string | null) {
  const [state, setState] = useState<{ id: string | null; data: CaseDetail | null; error: string | null }>({
    id: null,
    data: null,
    error: null,
  });
  useEffect(() => {
    if (!id) return;
    let live = true;
    loadCase(id)
      .then((d) => live && setState({ id, data: d, error: null }))
      .catch((e) => live && setState({ id, data: null, error: String(e?.message ?? e) }));
    return () => {
      live = false;
    };
  }, [id]);
  // keep showing the previous case until the next one has loaded, so the page never collapses mid-scroll
  if (state.id === id) return state;
  return { id, data: state.data, error: null, stale: true };
}

export function allCases(index: SiteIndex): CaseSummary[] {
  return index.countries.flatMap((c) => c.cases ?? []);
}
export function country(index: SiteIndex, c: "us" | "in"): CountrySummary | undefined {
  return index.countries.find((x) => x.country === c);
}

// ───── curated picks for the replay ─────
const LANDMARK_DOCKETS = new Set([
  "19-1392", "20-843", "22-451", "23-939", "20-1199", "17-1618", "16-402", "21-476", "23-477", "24-656", "24-1287", "17-965",
  "16-1466", "18-9526", "18-422", "22-506", "23-719",
]);
/** True baselines (not Jev variants): e.g. "Always petitioner". */
export function isJevVariant(label: string) {
  return /^jev\b/i.test(label.trim());
}
export function alwaysBaseline(c: CountrySummary) {
  return c.baselines.find((b) => /always/i.test(b.label)) ?? c.baselines.find((b) => !isJevVariant(b.label));
}
export function cleanTerms(c: CountrySummary | undefined): Set<number> {
  return new Set(c?.clean?.terms ?? []);
}

export function curated(index: SiteIndex) {
  const usC = country(index, "us");
  const us = usC?.cases ?? [];
  const ind = country(index, "in")?.cases ?? [];
  const decided = us.filter((c) => c.truth);
  const ct = cleanTerms(usC);
  const fresh = decided
    .filter((c) => ct.has(c.term))
    .sort((a, b) => b.swing + b.flips * 0.04 - (a.swing + a.flips * 0.04))
    .slice(0, 12);
  const flips = [...decided].sort((a, b) => b.flips - a.flips || b.swing - a.swing).slice(0, 10);
  const close = decided
    .filter((c) => c.split && /^5\s*[-–]\s*4$/.test(c.split))
    .sort((a, b) => b.swing - a.swing)
    .slice(0, 10);
  const misses = decided.filter((c) => c.correct === false).sort((a, b) => b.surprise - a.surprise).slice(0, 10);
  const landmarks = decided.filter((c) => LANDMARK_DOCKETS.has(c.docket)).sort((a, b) => b.term - a.term);
  const india = ind.filter((c) => c.truth).sort((a, b) => b.swing - a.swing).slice(0, 10);
  const groups: { key: string; label: string; cases: CaseSummary[] }[] = [
    { key: "fresh", label: "Recent cases", cases: fresh },
    { key: "landmarks", label: "Landmarks", cases: landmarks },
    { key: "flips", label: "Biggest swings", cases: flips },
    { key: "close", label: "Closest votes", cases: close },
    { key: "misses", label: "Biggest misses", cases: misses },
    { key: "india", label: "India", cases: india },
  ];
  return groups.filter((g) => g.cases.length > 0);
}

export function defaultCaseId(index: SiteIndex): string | null {
  const usC = country(index, "us");
  const us = usC?.cases ?? [];
  const decided = us.filter((c) => c.truth && c.spark.length >= 6);
  const ct = cleanTerms(usC);
  // the best demo: a case Jev can't have memorized, called correctly, with a real change of mind and a confident finish
  const score = (c: CaseSummary) => c.swing + Math.min(c.flips, 4) * 0.04 + Math.abs(c.pFinal - 0.5) * 0.6 + (LANDMARK_DOCKETS.has(c.docket) ? 0.15 : 0);
  const pool = decided.filter((c) => c.correct && c.flips > 0 && (ct.size ? ct.has(c.term) : true));
  const best = (pool.length ? pool : decided.filter((c) => c.correct)).sort((a, b) => score(b) - score(a))[0];
  return best?.id ?? allCases(index)[0]?.id ?? null;
}
