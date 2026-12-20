// Build normalized CaseFiles (data/cases/in/<id>.json) from fetched India judgments.
//   bun src/india/build.ts
import { mkdir, readdir, rm } from "node:fs/promises";
import type { CaseFile, Chunk, Justice, Turn } from "../lib/types";
import { p, pool, writeJson } from "../lib/util";
import { score, saveCache } from "./jevscore";
import { BUCKET, type MetaRow } from "./fetch";
import { extract, splitSentences, type KeptPara } from "./extract";

const RAW = p("data/raw/india");
const OUT = p("data/cases/in");
const MIN_WORDS = 250;

const words = (s: string) => (s.match(/\S+/g) ?? []).length;

const SMALL = new Set(["of", "and", "the", "in", "for", "to", "at", "on", "by", "v.", "vs", "&", "an", "a"]);
export function titleCase(s: string) {
  return s
    .toLowerCase()
    .split(/(\s+)/)
    .map((w, i) => {
      if (/^\s+$/.test(w) || (i > 0 && SMALL.has(w))) return w;
      // initials like j.k. / m/s
      return w.replace(/(^|[.\-/(@'’])([a-z])/g, (_, a, b) => a + b.toUpperCase());
    })
    .join("");
}

function justice(name: string): Justice {
  const nm = titleCase(name.replace(/\s+/g, " ").trim());
  const parts = nm.split(" ").filter((x) => !/\.$/.test(x) || x.length > 3);
  const short = parts[parts.length - 1] ?? nm;
  return { id: nm.toLowerCase().replace(/[^a-z]+/g, "_").replace(/^_|_$/g, ""), name: nm, short };
}

function sectionOf(k: KeptPara, petLabel: string) {
  if (k.phase === "background") return "Background";
  if (k.phase === "facts") return "Facts";
  if (k.side === "petitioner") return `${petLabel}'s submissions`;
  if (k.side === "respondent") return "Respondent's submissions";
  return "Submissions";
}
const SHORT: Record<string, string> = {
  Background: "Bkgd",
  Facts: "Facts",
  "Appellant's submissions": "App.",
  "Petitioner's submissions": "Pet.",
  "Respondent's submissions": "Resp.",
  Submissions: "Subm.",
};

interface Unit { section: string; turn: Turn; w: number }

function makeChunks(kept: KeptPara[], petLabel: string): Chunk[] {
  // units = paragraphs as turns; merge consecutive paragraphs of same speaker into one turn later
  const units: Unit[] = kept.map((k) => {
    const section = sectionOf(k, petLabel);
    const turn: Turn = k.side
      ? { speaker: k.side === "petitioner" ? `Counsel for the ${petLabel.toLowerCase()}` : "Counsel for the respondent", role: "advocate", side: k.side, text: k.text }
      : { speaker: "Record", role: "record", side: null, text: k.text };
    return { section, turn, w: words(k.text) };
  });
  // small background -> facts
  const bgW = units.filter((u) => u.section === "Background").reduce((a, u) => a + u.w, 0);
  if (bgW < 80 || !units.some((u) => u.section === "Facts")) for (const u of units) if (u.section === "Background") u.section = "Facts";
  // group contiguous sections
  type Group = { section: string; units: Unit[]; w: number };
  let groups: Group[] = [];
  for (const u of units) {
    const g = groups[groups.length - 1];
    if (g && g.section === u.section) { g.units.push(u); g.w += u.w; }
    else groups.push({ section: u.section, units: [u], w: u.w });
  }
  // tiny unattributed "Submissions" groups (<40w) merge into previous group
  groups = groups.reduce<Group[]>((acc, g) => {
    const prev = acc[acc.length - 1];
    if (prev && g.w < 40 && (g.section === "Submissions" || g.section === "Background")) { prev.units.push(...g.units.map((u) => ({ ...u, section: prev.section }))); prev.w += g.w; }
    else acc.push(g);
    return acc;
  }, []);
  const W = groups.reduce((a, g) => a + g.w, 0);
  const n = Math.max(4, Math.min(10, Math.round(W / 350)));
  const per = W / n;
  const k = groups.map((g) => Math.max(1, Math.round(g.w / per)));
  const sum = () => k.reduce((a, b) => a + b, 0);
  while (sum() > 10) { const i = k.indexOf(Math.max(...k)); if (k[i]! <= 1) break; k[i]!--; }
  // if too many groups even at 1 each, merge smallest adjacent same-kind groups
  while (k.length > 10) {
    let best = 0, bw = Infinity;
    for (let i = 0; i < groups.length - 1; i++) { const w = groups[i]!.w + groups[i + 1]!.w; if (w < bw) { bw = w; best = i; } }
    const a = groups[best]!, b = groups[best + 1]!;
    a.units.push(...b.units); a.w += b.w;
    if (a.section !== b.section) a.section = /submission/i.test(a.section) && /submission/i.test(b.section) ? "Submissions" : a.section;
    groups.splice(best + 1, 1); k.splice(best + 1, 1);
  }
  while (sum() < 4) { let i = 0; for (let j = 0; j < groups.length; j++) if (groups[j]!.w / k[j]! > groups[i]!.w / k[i]!) i = j; k[i]!++; }

  const chunks: Chunk[] = [];
  groups.forEach((g, gi) => {
    const parts = k[gi]!;
    // ensure at least `parts` units: split the longest unit in half (by sentences, else by words)
    const us = [...g.units];
    while (us.length < parts) {
      let li = 0;
      us.forEach((u, i) => { if (u.w > us[li]!.w) li = i; });
      const u = us[li]!;
      const sents = splitSentences(u.turn.text);
      let a: string, b: string;
      if (sents.length > 1) {
        let acc = 0, cut = 1;
        for (let i = 0; i < sents.length - 1; i++) { acc += words(sents[i]!); if (acc >= u.w / 2) { cut = i + 1; break; } cut = i + 1; }
        a = sents.slice(0, cut).join(" "); b = sents.slice(cut).join(" ");
      } else {
        const ws = u.turn.text.split(/\s+/);
        if (ws.length < 2) break;
        a = ws.slice(0, ws.length >> 1).join(" "); b = ws.slice(ws.length >> 1).join(" ");
      }
      us.splice(li, 1, { ...u, turn: { ...u.turn, text: a }, w: words(a) }, { ...u, turn: { ...u.turn, text: b }, w: words(b) });
    }
    // contiguous partition into exactly `parts` non-empty buckets, balancing words
    const buckets: Unit[][] = [];
    let i = 0, consumed = 0;
    for (let bi = 0; bi < parts && i < us.length; bi++) {
      const remB = parts - bi;
      const target = (g.w - consumed) / remB;
      const bucket: Unit[] = [];
      let w = 0;
      while (i < us.length && (bucket.length === 0 || (us.length - i > remB - 1 && w + us[i]!.w / 2 <= target))) { bucket.push(us[i]!); w += us[i]!.w; i++; }
      if (bi === parts - 1) while (i < us.length) { bucket.push(us[i]!); w += us[i]!.w; i++; }
      buckets.push(bucket);
      consumed += w;
    }
    buckets.forEach((b, bi) => {
      const turns: Turn[] = [];
      for (const u of b) {
        const last = turns[turns.length - 1];
        if (last && last.speaker === u.turn.speaker) last.text += "\n\n" + u.turn.text;
        else turns.push({ ...u.turn });
      }
      chunks.push({ idx: 0, section: g.section, label: `${SHORT[g.section] ?? g.section} ${bi + 1}/${buckets.length}`, turns });
    });
  });
  chunks.forEach((c, i) => (c.idx = i + 1));
  return chunks;
}

function parseCaption(caption: string | null) {
  if (!caption) return { juris: null, caseType: null, from: null, lowerCourt: null, impugnedDate: null };
  const c = caption.replace(/\s+/g, " ");
  const juris = /^([A-Z][A-Z \-]+JURISDICTION)\s*:?/.exec(c)?.[1] ?? null;
  const rest = juris ? c.slice(c.indexOf(juris) + juris.length).replace(/^\s*:\s*/, "") : c;
  const caseType = /^([A-Za-z.() ]+?)\s+(?:\(?(?:Diary\s+)?No|Nos)\.?/.exec(rest)?.[1]?.trim() ?? null;
  const fm = /\b(From the (?:final |impugned )?(?:Judgment|Order|Judgement)[^]*?)(?=\s+(?:With|And|WITH)\s+[A-Z][a-z]+ [A-Za-z]+ No|$)/.exec(rest);
  const from = fm?.[1]?.trim() ?? (/(Under Article\s+\d+[^.]*)/i.exec(rest)?.[1] ?? null);
  const lc = /dated\s+[\d.\-\/]+\s+of\s+the\s+(.+?)\s+in\s+[A-Z]/i.exec(rest)?.[1] ?? /of the\s+((?:[A-Z][\w.&,'’-]*\s+){0,8}(?:High Court|Tribunal|Commission|Appellate Tribunal|Court)[\w ,.]*?)(?:\s+in\s|\s*$)/.exec(rest)?.[1] ?? null;
  const impugnedDate = /dated\s+([\d.\-\/]+)/i.exec(rest)?.[1] ?? null;
  return { juris, caseType, from, lowerCourt: lc?.trim() ?? null, impugnedDate };
}

const LEAKY_Q = /\b(?:held|holding|allowed|dismissed|set aside|quashed|upheld|affirmed|answer(?:ed)? in|we|our|court held|rightly|wrongly|erred|erroneous(?:ly)?|grave|serious(?:ly)?|manifest(?:ly)?|patent(?:ly)?|gross(?:ly)?|egregious|fell in(?:to)? (?:\w+ )?error|committed (?:an? )?(?:\w+ )?error|perverse|arbitrar\w*|unjust\w*|mechanical(?:ly)?|without (?:any )?jurisdiction|illegal(?:ly)?|unsustainable|untenable|failed to)\b/i;

export type Scorer = (text: string) => Promise<{ leak: number; reason: number }>;
const T = 0.5;

export async function buildCase(r: MetaRow, raw: string, scorer?: Scorer): Promise<{ cf?: CaseFile; skip?: string; info?: any }> {
  const e = extract(raw, { petitioner: r.petitioner, respondent: r.respondent });
  if (e.skip) return { skip: e.skip, info: { boundary: e.boundary } };
  // Jev-assisted refinement: drop prologue paragraphs that editorialise, cut at the first paragraph that is the
  // court's own analysis (missed by the regex boundary), drop paragraphs that state an outcome.
  const refine: string[] = [];
  if (scorer) {
    const scores = await pool(e.kept, 6, (k) => scorer(k.advocate ? `Counsel for the ${k.side === "petitioner" ? "appellant/petitioner" : "respondent"}: ${k.text}` : k.text));
    const kept: KeptPara[] = [];
    for (let i = 0; i < e.kept.length; i++) {
      const k = e.kept[i]!, s = scores[i]!;
      if (s.reason >= T) {
        if (i < 2 && k.phase !== "submissions") { refine.push(`drop-prologue#${i} r=${s.reason.toFixed(2)}: ${k.text.slice(0, 120)}`); continue; }
        refine.push(`truncate@${i}/${e.kept.length} r=${s.reason.toFixed(2)}: ${k.text.slice(0, 120)}`);
        break;
      }
      if (s.leak >= T) { refine.push(`drop-leak#${i} l=${s.leak.toFixed(2)}: ${k.text.slice(0, 120)}`); continue; }
      kept.push(k);
    }
    e.kept = kept;
  }
  const W = e.kept.reduce((a, k) => a + words(k.text), 0);
  if (W < MIN_WORDS) return { skip: `too little text (${W} words)${refine.length ? " after Jev refine" : ""}`, info: { boundary: e.boundary, refine } };
  const factW = e.kept.filter((k) => k.phase !== "submissions").reduce((a, k) => a + words(k.text), 0);
  if (factW < 80) return { skip: `too little facts (${factW} words)` };

  const cap = parseCaption(e.caption);
  const allText = e.kept.map((k) => k.text).join(" ");
  const nApp = (allText.match(/\bappellants?\b/gi) ?? []).length;
  const nPet = (allText.match(/\bpetitioners?\b/gi) ?? []).length;
  const isPetition = cap.caseType ? /petition/i.test(cap.caseType) && !/appeal/i.test(cap.caseType) : nPet > nApp;
  const petLabel = isPetition ? "Petitioner" : "Appellant";

  const titleLine = e.titleLine && / v(?:s)?\.? /.test(e.titleLine) && e.titleLine.length < 300 ? e.titleLine : null;
  const fixCase = (x: string) => (x.replace(/[^A-Za-z]/g, "").length > 4 && x.replace(/\sv\.\s/g, " V. ") === x.replace(/\sv\.\s/g, " V. ").toUpperCase() ? titleCase(x).replace(/\bV\.\s/g, "v. ") : x);
  const title = titleLine ? fixCase(titleLine) : titleCase(r.title.replace(/\s+versus\s+/i, " v. "));
  const [pt, rt] = titleLine ? fixCase(titleLine).split(/\s+v(?:s)?\.?\s+/, 2) : [titleCase(r.petitioner), titleCase(r.respondent)];

  const docket = e.docketLine ?? r.caseNo ?? r.case_id;
  const facts = [
    `${docket} before the Supreme Court of India${cap.juris ? ` (${titleCase(cap.juris)})` : ""}.`,
    cap.from ? `${cap.from.replace(/\s+/g, " ").replace(/\.$/, "")}.` : null,
    `${petLabel}: ${(pt ?? titleCase(r.petitioner)).replace(/\.$/, "")}. Respondent: ${(rt ?? titleCase(r.respondent)).replace(/\.$/, "")}.`,
  ].filter(Boolean).join(" ");

  let question = `Should the Supreme Court allow this ${isPetition ? "petition" : "appeal"}?`;
  const issue = e.issue ? e.issue.split(/\s[–—]\s/)[0]!.replace(/^[\s:;,.–-]+/, "").replace(/\s*:\s*$/, "").trim() : null;
  const issueSents = issue ? splitSentences(issue) : [];
  const issue1 = issueSents.length > 1 ? (issueSents[0]!.length < 60 ? issueSents.slice(0, 2) : issueSents.slice(0, 1)).join(" ") : issue;
  if (issue1 && issue1.length >= 30 && issue1.length <= 700 && !LEAKY_Q.test(issue1)) question = issue1.replace(/^Issues? (?:arose|for consideration)?:?\s*/i, "").replace(/^\w/, (c) => c.toUpperCase());

  const chunks = makeChunks(e.kept, petLabel);
  const hasP = e.kept.some((k) => k.side === "petitioner"), hasR = e.kept.some((k) => k.side === "respondent");
  const subm = hasP && hasR ? "both" : hasP ? "petitioner-only" : hasR ? "respondent-only" : "none";
  const cf: CaseFile = {
    id: `in-${r.path}`,
    country: "in",
    term: Number(r.decidedAt.slice(0, 4)),
    docket,
    title,
    court: "Supreme Court of India",
    parties: { petitioner: pt ?? titleCase(r.petitioner), respondent: rt ?? titleCase(r.respondent), petitionerLabel: petLabel, respondentLabel: "Respondent" },
    facts,
    question,
    ...(cap.lowerCourt ? { lowerCourt: cap.lowerCourt } : {}),
    bench: (e.benchNames.length >= r.coram.length ? e.benchNames : r.coram).map(justice),
    chunks,
    meta: { source: "AWS Open Data: Indian Supreme Court Judgments (CC-BY-4.0)", url: `${BUCKET}/${r.pdfKey}`, leakFlags: [`submissions=${subm}`] },
    truth: { winner: r.winner, disposition: r.disposal_nature, decidedAt: r.decidedAt },
  };
  return {
    cf,
    info: {
      words: W,
      chunks: chunks.length,
      format: e.format,
      boundary: e.boundary,
      dropped: e.droppedSentences,
      refine,
      sections: [...new Set(chunks.map((c) => c.section))],
      hasPetSubm: e.kept.some((k) => k.side === "petitioner"),
      hasRespSubm: e.kept.some((k) => k.side === "respondent"),
    },
  };
}

if (import.meta.main) {
  const sample = (await Bun.file(`${RAW}/sample.json`).json()) as MetaRow[];
  await rm(OUT, { recursive: true, force: true });
  await rm(p("data/cases/in-excluded"), { recursive: true, force: true });
  await mkdir(OUT, { recursive: true });
  const useJev = !process.argv.includes("--no-jev");
  const report: any[] = [];
  const skipCounts: Record<string, number> = {};
  let built = 0;
  for (const r of sample) {
    const f = Bun.file(`${RAW}/txt/${r.path}_EN.txt`);
    if (!(await f.exists())) { skipCounts["missing txt"] = (skipCounts["missing txt"] ?? 0) + 1; continue; }
    const res = await buildCase(r, await f.text(), useJev ? score : undefined);
    if (res.skip) {
      const key = res.skip.replace(/\s*\(.*$/, "");
      skipCounts[key] = (skipCounts[key] ?? 0) + 1;
      report.push({ id: `in-${r.path}`, skip: res.skip, boundary: res.info?.boundary?.reason });
      continue;
    }
    await writeJson(`${OUT}/${res.cf!.id}.json`, res.cf, true);
    report.push({ id: res.cf!.id, year: r.year, winner: r.winner, ...res.info });
    built++;
  }
  await saveCache();
  await writeJson(`${RAW}/build-report.json`, { built, skipCounts, cases: report }, true);
  console.log({ sampled: sample.length, built, skipCounts });
}
