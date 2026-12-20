import { useEffect, useMemo, useState } from "react";
import type { LiveCase } from "../lib/data";
import { fmtDate, fmtTime, pct, shortParty } from "../lib/util";
import { FOLIO, SectionHead, Seat, Sparkline } from "./ui";

const SENIORITY = [
  "john_g_roberts_jr", "clarence_thomas", "samuel_a_alito_jr", "sonia_sotomayor", "elena_kagan", "neil_gorsuch",
  "brett_m_kavanaugh", "amy_coney_barrett", "ketanji_brown_jackson",
];

export function Live(props: { live: LiveCase[] }) {
  const live = useMemo(() => [...props.live].sort((a, b) => (b.argued ?? b.predictedAt).localeCompare(a.argued ?? a.predictedAt)), [props.live]);
  const [all, setAll] = useState(false);
  const [ledger, setLedger] = useState<{ file: string; sha256: string; sealedAt?: string; count?: number }[]>([]);
  useEffect(() => {
    fetch("/ledger/index.json", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : []))
      .then((x) => Array.isArray(x) && setLedger(x))
      .catch(() => {});
  }, []);
  const LIMIT = 6;
  const shown = all ? live : live.slice(0, LIMIT);
  const jevLedger = ledger.find((l) => l.file.startsWith("ot2026-sealed"));
  const rivalNames = live[0]?.rivals?.map((r) => r.label) ?? [];
  const agreeAll = live.filter((c) => (c.rivals ?? []).every((r) => (r.p >= 0.5) === (c.pFinal >= 0.5))).length;
  const earliest = live.reduce<string | null>((m, c) => (!m || c.predictedAt < m ? c.predictedAt : m), null);
  return (
    <section className="section live" id="record">
      <div className="wrap">
        <SectionHead
          folio={FOLIO.record!}
          kicker="Open Calls"
          title={
            rivalNames.length
              ? `Jev, Claude and GPT on ${live.length} cases the Court hasn't decided`
              : `Jev's calls on ${live.length} cases the Court hasn't decided`
          }
          dek={`The Court heard these cases this term and hasn't ruled on them. Jev's calls were saved${earliest ? ` on ${fmtDate(earliest, { month: "long", day: "numeric", year: "numeric" })}` : ""}, and we published the file's SHA-256 fingerprint. Changing a single character in the file would change the fingerprint.${
            rivalNames.length
              ? ` The next day we gave ${rivalNames.join(" and ")} the same transcripts, with no internet, and saved their calls in a second file. All three agree on ${agreeAll} of the ${live.length} cases.`
              : ""
          } Rulings come out by the end of June.`}
        />
        {ledger.length > 0 && (
          <div className="ledger">
            {[...ledger].sort((a, b) => Number(b.file.startsWith("ot2026-sealed")) - Number(a.file.startsWith("ot2026-sealed"))).map((l) => (
              <div className="ledger__row" key={l.file}>
                <div className="ledger__k">
                  <span className="ledger__who">{l.file.startsWith("ot2026-sealed") ? "Jev's calls" : `${rivalNames.join(" and ") || "Other models"}`}</span>
                  <span>Saved {l.sealedAt ? `${fmtDate(l.sealedAt)}, ${fmtTime(l.sealedAt)}` : ""}</span>
                  {l.count ? <span>{l.count} predictions</span> : null}
                </div>
                <div className="ledger__hash">
                  <span className="ledger__algo">SHA-256</span>
                  <code>{l.sha256}</code>
                </div>
                <div className="ledger__links">
                  <a href={`/ledger/${l.file}`} target="_blank" rel="noreferrer">
                    {l.file}
                  </a>
                  <span>
                    Check it yourself: <code>shasum -a 256 {l.file}</code>
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
        {live.length > 0 && (
          <div className="receipts">
            {shown.map((c, i) => (
              <Receipt key={c.id} c={c} i={i} ledgerHash={jevLedger?.sha256} />
            ))}
          </div>
        )}
        {live.length > LIMIT && (
          <div className="receipts__more">
            <button className="btn btn--ghost" onClick={() => setAll((a) => !a)}>
              <span className="ctl__ghost" aria-hidden>Show all {live.length}</span>
              <span className="ctl__val">{all ? "Show fewer" : `Show all ${live.length}`}</span>
            </button>
          </div>
        )}
      </div>
    </section>
  );
}

function Receipt(props: { c: LiveCase; i: number; ledgerHash?: string }) {
  const { c } = props;
  const [pet, resp] = c.title.split(/\s+v\.\s+/);
  const who = c.predicted === "petitioner" ? shortParty(pet ?? "Petitioner") : shortParty(resp ?? "Respondent");
  const pWho = c.predicted === "petitioner" ? c.pFinal : 1 - c.pFinal;
  const js = [...(c.justices ?? [])].sort((a, b) => {
    const ia = SENIORITY.indexOf(a.id), ib = SENIORITY.indexOf(b.id);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
  });
  const forPet = js.filter((j) => j.p >= 0.5).length;
  return (
    <article className="receipt" style={{ animationDelay: `${props.i * 40}ms` }}>
      <div className="receipt__top">
        <span>No. {c.docket}</span>
        <span>Waiting on the Court</span>
      </div>
      <h3 className="receipt__title">{c.title}</h3>
      <div className="receipt__dates">
        {c.argued && (
          <div>
            <span className="k">Argued</span> {fmtDate(c.argued)}
          </div>
        )}
        <div>
          <span className="k">Called</span> {fmtDate(c.predictedAt)}
        </div>
      </div>
      <div className="receipt__call">
        <div>
          <div className="k">Jev's call</div>
          <div className="receipt__who">{who}</div>
          <div className="receipt__side">the {c.predicted}</div>
        </div>
        <div className="receipt__p">
          {Math.round(pWho * 100)}
          <span>%</span>
        </div>
      </div>
      {(c.rivals?.length ?? 0) > 0 && (
        <div className="receipt__rivals">
          {c.rivals!.map((r) => {
            const side = r.p >= 0.5 ? "petitioner" : "respondent";
            const name = side === "petitioner" ? shortParty(pet ?? "Petitioner") : shortParty(resp ?? "Respondent");
            return (
              <div key={r.model} className={side === c.predicted ? "" : "is-split"}>
                <span className="k">{r.label}</span>
                <span className="receipt__rwho">{name}</span>
                <span className="receipt__rp">{Math.round((side === "petitioner" ? r.p : 1 - r.p) * 100)}%</span>
              </div>
            );
          })}
        </div>
      )}
      {c.spark.length > 1 && (
        <div className="receipt__spark">
          <Sparkline data={c.spark} w={280} h={40} />
        </div>
      )}
      {js.length > 0 && (
        <div className="receipt__bench">
          <div className="receipt__benchseats">
            {js.map((j) => (
              <div key={j.id} title={`${j.short}: ${pct(j.p)} for ${shortParty(pet ?? "petitioner")}`}>
                <Seat p={j.p} size={22} />
                <span>{j.short.slice(0, 3)}</span>
              </div>
            ))}
          </div>
          <div className="receipt__count">
            Jev's vote count: {Math.max(forPet, js.length - forPet)}–{Math.min(forPet, js.length - forPet)}
          </div>
        </div>
      )}
      {props.ledgerHash && (
        <div className="receipt__foot">
          <span>File fingerprint {props.ledgerHash.slice(0, 8)}…</span>
        </div>
      )}
    </article>
  );
}
