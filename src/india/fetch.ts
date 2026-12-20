// India dataset: fetch metadata (parquet) + sampled judgment PDFs from the AWS open data bucket,
// convert to text with pdftotext. Cached + resumable.
//
//   bun src/india/fetch.ts            # parquet + sample + PDFs + txt
//   bun src/india/fetch.ts --dry      # only parquet + sample
import { parquetReadObjects } from "hyparquet";
import { mkdir } from "node:fs/promises";
import { p, pool, writeJson, stripHtml } from "../lib/util";

export const BUCKET = "https://indian-supreme-court-judgments.s3.amazonaws.com";
export const YEARS = [2026, 2025, 2024, 2023];
const RAW = p("data/raw/india");

// Per-year caps after filtering (2026 = all usable). Weighted toward most recent.
const CAPS: Record<number, number> = { 2026: Infinity, 2025: 70, 2024: 15, 2023: 15 };
const SEED = 20261220;

export type Label = "petitioner" | "respondent";
export interface MetaRow {
  path: string;
  year: number;
  title: string;
  petitioner: string;
  respondent: string;
  judge: string;
  author_judge: string | null;
  coram: string[]; // full bench from raw_html
  authorStar: string | null;
  citation: string;
  case_id: string;
  cnr: string;
  caseNo: string | null; // from raw_html "Case No"
  bench: string | null;
  decision_date: string; // DD-MM-YYYY
  decidedAt: string; // ISO
  disposal_nature: string;
  winner: Label;
  pdfKey: string;
}

export function labelOf(d: string): Label | null {
  const s = d.trim().toLowerCase();
  if (s === "appeal(s) allowed" || s === "case allowed") return "petitioner";
  if (s === "dismissed" || s === "rejected") return "respondent";
  return null; // partly allowed, disposed off, blank, directions, withdrawn, etc.
}

function parseHtml(html: string) {
  const coramM = html.match(/Coram\s*:\s*([\s\S]*?)<\/strong>/i);
  let coram: string[] = [];
  let authorStar: string | null = null;
  if (coramM) {
    const raw = coramM[1]!;
    // names separated by commas; author marked with <sup>*</sup>
    const parts = raw.split(",").map((x) => x.trim());
    for (const part of parts) {
      const isAuthor = /<sup/i.test(part);
      const name = stripHtml(part.replace(/<sup[\s\S]*?<\/sup>/gi, "")).replace(/\*/g, "").trim();
      if (!name) continue;
      coram.push(name);
      if (isAuthor) authorStar = name;
    }
  }
  const caseNo = html.match(/Case No\s*:\s*<\/span>\s*<font[^>]*>\s*([^<]+)</i)?.[1]?.trim() ?? null;
  const bench = html.match(/Bench\s*:\s*<\/span>\s*<font[^>]*>\s*([^<]+)</i)?.[1]?.trim() ?? null;
  return { coram, authorStar, caseNo, bench };
}

async function getParquet(y: number) {
  const f = `${RAW}/parquet/${y}.parquet`;
  if (!(await Bun.file(f).exists())) {
    const res = await fetch(`${BUCKET}/metadata/parquet/year=${y}/metadata.parquet`);
    if (!res.ok) throw new Error(`parquet ${y}: ${res.status}`);
    await Bun.write(f, await res.arrayBuffer());
  }
  return parquetReadObjects({ file: await Bun.file(f).arrayBuffer() });
}

// deterministic PRNG shuffle
function mulberry32(a: number) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function shuffle<T>(xs: T[], seed: number) {
  const r = mulberry32(seed), a = [...xs];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j]!, a[i]!]; }
  return a;
}

export async function loadAllMeta() {
  const stats: Record<string, any> = {};
  const usable: MetaRow[] = [];
  for (const y of YEARS) {
    const rows = await getParquet(y);
    const st = { rows: rows.length, usable: 0, allowed: 0, dismissed: 0, dropped: {} as Record<string, number> };
    for (const r of rows as any[]) {
      const d = String(r.disposal_nature ?? "");
      const w = labelOf(d);
      if (!w || !r.path) { st.dropped[d || "(blank)"] = (st.dropped[d || "(blank)"] ?? 0) + 1; continue; }
      const h = parseHtml(String(r.raw_html ?? ""));
      const [dd, mm, yyyy] = String(r.decision_date).split("-");
      usable.push({
        path: r.path, year: Number(r.year ?? y), title: r.title, petitioner: r.petitioner, respondent: r.respondent,
        judge: r.judge, author_judge: r.author_judge, coram: h.coram.length ? h.coram : [r.judge].filter(Boolean),
        authorStar: h.authorStar, citation: r.citation, case_id: r.case_id, cnr: r.cnr, caseNo: h.caseNo, bench: h.bench,
        decision_date: r.decision_date, decidedAt: `${yyyy}-${mm}-${dd}`, disposal_nature: d, winner: w,
        pdfKey: `data/pdf/year=${y}/english/${r.path}_EN.pdf`,
      });
      st.usable++; w === "petitioner" ? st.allowed++ : st.dismissed++;
    }
    stats[y] = st;
  }
  return { usable, stats };
}

export async function sample() {
  const { usable, stats } = await loadAllMeta();
  const picked: MetaRow[] = [];
  for (const y of YEARS) {
    const ys = shuffle(usable.filter((r) => r.year === y), SEED + y);
    picked.push(...ys.slice(0, CAPS[y] === Infinity ? ys.length : CAPS[y]));
  }
  await writeJson(`${RAW}/sample.json`, picked, true);
  await writeJson(`${RAW}/fetch-stats.json`, { stats, sampled: picked.length }, true);
  return { picked, stats };
}

async function download(r: MetaRow) {
  const pdf = `${RAW}/pdf/${r.path}_EN.pdf`;
  const txt = `${RAW}/txt/${r.path}_EN.txt`;
  if (!(await Bun.file(pdf).exists()) || (await Bun.file(pdf).size) < 1000) {
    for (let a = 0; ; a++) {
      try {
        const res = await fetch(`${BUCKET}/${r.pdfKey}`, { headers: { "User-Agent": "jev-v-court research (polite)" } });
        if (!res.ok) throw new Error(`${res.status} ${r.pdfKey}`);
        const buf = await res.arrayBuffer();
        if (!new TextDecoder().decode(buf.slice(0, 5)).startsWith("%PDF")) throw new Error("not a pdf");
        await Bun.write(pdf, buf);
        break;
      } catch (e) {
        if (a >= 3) { console.error("FAIL", r.path, String(e)); return false; }
        await Bun.sleep(2000 * (a + 1));
      }
    }
    await Bun.sleep(300);
  }
  if (!(await Bun.file(txt).exists())) {
    const pr = Bun.spawnSync(["pdftotext", "-layout", "-enc", "UTF-8", pdf, txt]);
    if (pr.exitCode !== 0) { console.error("pdftotext fail", r.path); return false; }
  }
  return true;
}

if (import.meta.main) {
  await mkdir(`${RAW}/pdf`, { recursive: true });
  await mkdir(`${RAW}/txt`, { recursive: true });
  const { picked, stats } = await sample();
  for (const [y, s] of Object.entries(stats)) console.log(y, JSON.stringify(s));
  const byYear: Record<number, number> = {};
  for (const r of picked) byYear[r.year] = (byYear[r.year] ?? 0) + 1;
  console.log("sampled", picked.length, byYear, "allowed", picked.filter((r) => r.winner === "petitioner").length);
  if (process.argv.includes("--dry")) process.exit(0);
  let ok = 0, done = 0;
  await pool(picked, 3, async (r) => {
    if (await download(r)) ok++;
    if (++done % 25 === 0) console.log(`${done}/${picked.length}`);
  });
  console.log("downloaded ok", ok, "/", picked.length);
}
