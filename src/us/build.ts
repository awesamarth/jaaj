// Build normalized, leak-stripped CaseFiles from cached Oyez + SCDB.
// usage: bun src/us/build.ts [fromTerm=2015] [toTerm=2026]
import { Glob } from "bun";
import type { CaseFile, Chunk, Justice, Side, Truth, Turn } from "../lib/types";
import { p, readJson, stripHtml, writeJson } from "../lib/util";

const from = Number(process.argv[2] ?? 2015);
const to = Number(process.argv[3] ?? 2026);
const RAW = p("data/raw/oyez");
const OUT = p("data/cases/us");

// ───────── SCDB ─────────
function parseCsv(text: string): Record<string, string>[] {
  const lines = text.split(/\r?\n/).filter(Boolean);
  const parse = (l: string) => {
    const out: string[] = [];
    let cur = "",
      q = false;
    for (const ch of l) {
      if (ch === '"') q = !q;
      else if (ch === "," && !q) {
        out.push(cur);
        cur = "";
      } else cur += ch;
    }
    out.push(cur);
    return out;
  };
  const h = parse(lines[0]!);
  return lines.slice(1).map((l) => {
    const r = parse(l);
    return Object.fromEntries(h.map((k, i) => [k, r[i] ?? ""]));
  });
}
const scdbCases = parseCsv(await Bun.file(p("data/raw/scdb/SCDB_2026_01_caseCentered_Citation.csv")).text());
const scdbJust = parseCsv(await Bun.file(p("data/raw/scdb/SCDB_2026_01_justiceCentered_Citation.csv")).text());
const normDocket = (d: string) => d.trim().toUpperCase().replace(/\s+/g, "");
const caseByKey = new Map<string, Record<string, string>>();
for (const r of scdbCases) {
  const k = `${r.term}|${normDocket(r.docket!)}`;
  if (!caseByKey.has(k)) caseByKey.set(k, r);
}
const justByCase = new Map<string, Record<string, string>[]>();
for (const r of scdbJust) {
  if (+r.term! < from - 1) continue;
  const k = r.caseId!;
  if (!justByCase.has(k)) justByCase.set(k, []);
  const arr = justByCase.get(k)!;
  if (!arr.some((x) => x.justiceName === r.justiceName)) arr.push(r);
}
const SCDB_TO_OYEZ: Record<string, string> = {
  JGRoberts: "john_g_roberts_jr",
  CThomas: "clarence_thomas",
  SAAlito: "samuel_a_alito_jr",
  SSotomayor: "sonia_sotomayor",
  EKagan: "elena_kagan",
  NMGorsuch: "neil_gorsuch",
  BMKavanaugh: "brett_m_kavanaugh",
  ACBarrett: "amy_coney_barrett",
  KBJackson: "ketanji_brown_jackson",
  RBGinsburg: "ruth_bader_ginsburg",
  SGBreyer: "stephen_g_breyer",
  AMKennedy: "anthony_m_kennedy",
  AScalia: "antonin_scalia",
};
const DISPOSITION: Record<string, string> = {
  "1": "stay/petition granted",
  "2": "affirmed",
  "3": "reversed",
  "4": "reversed and remanded",
  "5": "vacated and remanded",
  "6": "affirmed and reversed in part",
  "7": "affirmed and reversed in part and remanded",
  "8": "vacated",
  "9": "petition denied or appeal dismissed",
  "10": "certification to or from a lower court",
  "11": "no disposition",
};
const usDate = (s: string) => {
  const [m, d, y] = s.split("/").map(Number);
  return m && d && y ? new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10) : undefined;
};

// ───────── helpers ─────────
const shortName = (name: string) => {
  const base = name.replace(/,?\s+(Jr|Sr|II|III)\.?$/i, "").trim();
  return base.split(/\s+/).pop()!;
};
const justiceLabel = (sp: any) => {
  const chief = (sp.roles ?? []).some((r: any) => /chief/i.test(r.role_title ?? ""));
  return `${chief ? "Chief Justice" : "Justice"} ${shortName(sp.name)}`;
};
function advocateSide(desc: string | null | undefined): Side | "amicus" | null {
  const d = (desc ?? "").toLowerCase();
  if (!d) return null;
  if (/support(ing)?\s+(the\s+)?(petitioner|appellant|plaintiff)/.test(d)) return "petitioner";
  if (/support(ing)?\s+(the\s+)?(respondent|appellee|defendant)/.test(d)) return "respondent";
  if (/amicus|neither party/.test(d)) return "amicus";
  if (/for (the )?(petitioner|appellant|plaintiff)/.test(d)) return "petitioner";
  if (/for (the )?(respondent|appellee|defendant)/.test(d)) return "respondent";
  return null;
}
// remove sentences in facts that report the Supreme Court's own outcome
const LEAK_RE =
  /\b(the (U\.S\. )?Supreme Court|the justices) (held|ruled|reversed|affirmed|vacated|sided)\b|\bin a [5-9]-[0-4] (decision|ruling|majority)\b|\bmajority opinion\b|\bwrote for the (Court|majority)\b|\bopinion of the Court\b/;
function stripLeaks(text: string, flags: string[], what: string): string {
  const sents = text.split(/(?<!\bv\.)(?<!\b[A-Z]\.)(?<!\b(?:U\.S|Inc|Co|No|Corp|Jr|Mr|Ms|Dr|St)\.)(?<=[.!?])\s+(?=[A-Z“"])/);
  const kept = sents.filter((s) => {
    // sentences citing another case (precedent) are context, not this case's outcome
    if (LEAK_RE.test(s) && !/\bv\.\s|\d+ U\.S\. \d+|\bIn [A-Z][\w.]+,/.test(s)) {
      flags.push(`${what}: dropped "${s.slice(0, 120)}"`);
      return false;
    }
    return true;
  });
  return kept.join(" ");
}

const SECTION_NAMES: Record<string, string> = {
  petitioner: "Petitioner argument",
  respondent: "Respondent argument",
  amicus: "Amicus argument (U.S. or other)",
  unknown: "Argument",
};
const SHORT: Record<string, string> = { petitioner: "Pet.", respondent: "Resp.", amicus: "Amicus", unknown: "Arg." };

function chunkSections(sections: { side: string; turns: Turn[]; arg: number }[], targetChunks = 12): Chunk[] {
  const words = (t: Turn) => t.text.split(/\s+/).length;
  const total = sections.reduce((a, s) => a + s.turns.reduce((b, t) => b + words(t), 0), 0);
  const target = Math.max(450, total / targetChunks);
  const chunks: Chunk[] = [];
  let sawRespondent = false;
  let curArg = -1;
  const multi = new Set(sections.map((s) => s.arg)).size > 1;
  for (const s of sections) {
    if (!s.turns.length) continue;
    if (s.arg !== curArg) {
      curArg = s.arg;
      sawRespondent = false;
    }
    const pre = multi && s.arg > 0 ? "Rearg. " : "";
    const isRebuttal = s.side === "petitioner" && sawRespondent;
    if (s.side === "respondent") sawRespondent = true;
    const sw = s.turns.reduce((b, t) => b + words(t), 0);
    const n = Math.max(1, Math.round(sw / target));
    const per = sw / n;
    const parts: Turn[][] = [[]];
    let acc = 0;
    for (const t of s.turns) {
      parts[parts.length - 1]!.push(t);
      acc += words(t);
      if (acc >= per * parts.length && parts.length < n) parts.push([]);
    }
    const real = parts.filter((x) => x.length);
    real.forEach((turns, i) => {
      const section = (multi && s.arg > 0 ? "Reargument · " : "") + (isRebuttal ? "Rebuttal" : SECTION_NAMES[s.side] ?? "Argument");
      const short = pre + (isRebuttal ? "Rebuttal" : SHORT[s.side] ?? "Arg.");
      chunks.push({
        idx: chunks.length + 1,
        section,
        label: real.length > 1 ? `${short} ${i + 1}/${real.length}` : short,
        turns,
      });
    });
  }
  return chunks;
}

// ───────── main ─────────
let built = 0,
  skipped: Record<string, number> = {};
const skip = (why: string) => (skipped[why] = (skipped[why] ?? 0) + 1);

for (let term = from; term <= to; term++) {
  const list = await readJson<any[]>(`${RAW}/list-${term}.json`);
  if (!list) continue;
  for (const item of list) {
    const docket = String(item.docket_number ?? "").trim();
    const c = await readJson<any>(`${RAW}/case/${term}/${docket}.json`);
    if (!c) {
      skip("no detail");
      continue;
    }
    const flags: string[] = [];
    // advocates
    const advSide = new Map<number, Side | "amicus" | null>();
    const advDesc = new Map<number, string>();
    for (const a of c.advocates ?? []) {
      if (!a?.advocate) continue;
      advSide.set(a.advocate.ID, advocateSide(a.advocate_description));
      advDesc.set(a.advocate.ID, a.advocate_description ?? "");
    }
    // transcripts
    const sections: { side: string; turns: Turn[]; arg: number }[] = [];
    // Oyez lists audio newest-first sometimes; order arguments chronologically by title date
    const audios = [...(c.oral_argument_audio ?? [])].sort(
      (x: any, y: any) => Date.parse(String(x.title).replace(/^.*-\s*/, "")) - Date.parse(String(y.title).replace(/^.*-\s*/, "")),
    );
    for (const [argIdx, a] of audios.entries()) {
      const id = String(a.href).split("/").pop();
      const t = await readJson<any>(`${RAW}/audio/${id}.json`);
      for (const sec of t?.transcript?.sections ?? []) {
        const turns: Turn[] = [];
        const sideVotes: Record<string, number> = {};
        for (const tu of sec.turns ?? []) {
          const sp = tu.speaker;
          const text = (tu.text_blocks ?? [])
            .map((b: any) => b.text)
            .join(" ")
            .replace(/\s+/g, " ")
            .trim();
          if (!text || !sp) continue;
          if (sp.roles && sp.roles.length) {
            turns.push({ speaker: justiceLabel(sp), role: "justice", text });
          } else {
            const side = advSide.get(sp.ID) ?? null;
            const desc = advDesc.get(sp.ID);
            const w = text.split(/\s+/).length;
            const kind = /amicus/i.test(desc ?? "") ? "amicus" : (side ?? "unknown");
            sideVotes[kind] = (sideVotes[kind] ?? 0) + w;
            turns.push({
              speaker: desc ? `${sp.name} (${desc.replace(/^for /i, "for ")})` : sp.name,
              role: "advocate",
              side,
              text,
            });
          }
        }
        const side = Object.entries(sideVotes).sort((x, y) => y[1] - x[1])[0]?.[0] ?? "unknown";
        if (turns.length) sections.push({ side, turns, arg: argIdx });
      }
    }
    const nWords = sections.reduce((a, s) => a + s.turns.reduce((b, t) => b + t.text.split(/\s+/).length, 0), 0);
    if (nWords < 1500) {
      skip("no/short transcript");
      continue;
    }
    const chunks = chunkSections(sections);

    // bench
    const members: any[] = c.heard_by?.[0]?.members ?? c.decided_by?.members ?? [];
    const bench: Justice[] = members.map((m) => ({ id: m.identifier, name: m.name, short: shortName(m.name) }));

    // truth
    let truth: Truth | null = null;
    const sc = caseByKey.get(`${term}|${normDocket(docket)}`);
    if (sc) {
      if (sc.partyWinning === "2" || sc.partyWinning === "") {
        skip("scdb unclear winner");
        continue;
      }
      const winner: Side = sc.partyWinning === "1" ? "petitioner" : "respondent";
      const loser: Side = winner === "petitioner" ? "respondent" : "petitioner";
      const votes: Record<string, Side> = {};
      for (const j of justByCase.get(sc.caseId!) ?? []) {
        const id = SCDB_TO_OYEZ[j.justiceName!];
        if (!id || !j.majority) continue;
        votes[id] = j.majority === "2" ? winner : loser;
      }
      truth = {
        winner,
        votes,
        split: sc.majVotes ? `${sc.majVotes}-${sc.minVotes}` : undefined,
        disposition: DISPOSITION[sc.caseDisposition!] ?? undefined,
        decidedAt: usDate(sc.dateDecision!),
      };
    } else if (term < 2025) {
      skip("not in scdb");
      continue;
    } else if ((c.decisions ?? []).length) {
      // decided but not yet in SCDB: use Oyez winning_party
      const d = c.decisions[0];
      const wp = String(d.winning_party ?? "").toLowerCase();
      const fp = String(c.first_party ?? "").toLowerCase();
      const spn = String(c.second_party ?? "").toLowerCase();
      let winner: Side | null = null;
      if (wp && fp.includes(wp) && !spn.includes(wp)) winner = "petitioner";
      else if (wp && spn.includes(wp) && !fp.includes(wp)) winner = "respondent";
      if (!winner) {
        skip("oyez unclear winner");
        continue;
      }
      const loser: Side = winner === "petitioner" ? "respondent" : "petitioner";
      const votes: Record<string, Side> = {};
      for (const v of d.votes ?? []) if (v.member?.identifier) votes[v.member.identifier] = v.vote === "majority" ? winner : loser;
      const dec = (c.timeline ?? []).find((t: any) => t?.event === "Decided")?.dates?.[0];
      truth = {
        winner,
        votes,
        split: `${d.majority_vote}-${d.minority_vote}`,
        decidedAt: dec ? new Date(dec * 1000).toISOString().slice(0, 10) : undefined,
      };
    } else if (term < 2026) {
      skip("undecided old term");
      continue;
    }

    const argued = (c.timeline ?? []).find((t: any) => t?.event === "Argued")?.dates?.[0];
    const facts = stripLeaks(stripHtml(c.facts_of_the_case), flags, "facts");
    const question = stripLeaks(stripHtml(c.question), flags, "question");
    const cf: CaseFile = {
      id: `us-${term}-${docket}`,
      country: "us",
      term,
      docket,
      title: c.name,
      court: "Supreme Court of the United States",
      parties: {
        petitioner: c.first_party ?? "",
        respondent: c.second_party ?? "",
        petitionerLabel: c.first_party_label ?? "Petitioner",
        respondentLabel: c.second_party_label ?? "Respondent",
      },
      facts,
      question,
      lowerCourt: c.lower_court?.name ?? undefined,
      bench,
      chunks,
      meta: {
        argued: argued ? new Date(argued * 1000).toISOString().slice(0, 10) : undefined,
        source: "Oyez (transcripts) + Supreme Court Database 2026 r01 (outcomes)",
        url: c.justia_url ?? `https://www.oyez.org/cases/${term}/${docket}`,
        leakFlags: flags.length ? flags : undefined,
      },
      truth,
    };
    await writeJson(`${OUT}/${cf.id}.json`, cf);
    built++;
  }
}
console.log({ built, skipped });
