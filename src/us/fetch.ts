// Download Oyez case lists, case details and oral-argument transcripts (cached, polite).
// usage: bun src/us/fetch.ts [fromTerm=2015] [toTerm=2026]
import { cachedJson, p } from "../lib/util";

const from = Number(process.argv[2] ?? 2015);
const to = Number(process.argv[3] ?? 2026);
const RAW = p("data/raw/oyez");

for (let term = to; term >= from; term--) {
  // always refresh the current term's list (new arguments / decisions)
  const listPath = `${RAW}/list-${term}.json`;
  if (term >= 2026) await Bun.file(listPath).delete().catch(() => {});
  const list = await cachedJson<any[]>(`https://api.oyez.org/cases?per_page=0&filter=term:${term}`, listPath);
  const argued = list.filter((c) => (c.timeline ?? []).some((t: any) => t?.event === "Argued"));
  console.log(`term ${term}: ${list.length} cases, ${argued.length} argued`);
  let nT = 0;
  for (const c of argued) {
    const docket = String(c.docket_number).trim();
    const detailPath = `${RAW}/case/${term}/${docket}.json`;
    if (term >= 2026) await Bun.file(detailPath).delete().catch(() => {});
    let detail: any;
    try {
      detail = await cachedJson<any>(c.href, detailPath);
    } catch (e) {
      console.warn("  detail failed", docket, String(e));
      continue;
    }
    for (const a of detail.oral_argument_audio ?? []) {
      const id = String(a.href).split("/").pop();
      try {
        const t = await cachedJson<any>(a.href, `${RAW}/audio/${id}.json`);
        if (t?.transcript?.sections?.length) nT++;
      } catch (e) {
        console.warn("  transcript failed", docket, id, String(e));
      }
    }
  }
  console.log(`  -> ${nT} transcripts`);
}
console.log("done");
