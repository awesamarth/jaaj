import { useEffect, useMemo, useState } from "react";
import type { LiveCase } from "../lib/data";
import { fmtDate, fmtTime, pct, shortParty } from "../lib/util";
import { SectionHead, Seat, Sparkline } from "./ui";

const SENIORITY = [
  "john_g_roberts_jr", "clarence_thomas", "samuel_a_alito_jr", "sonia_sotomayor", "elena_kagan", "neil_gorsuch",
  "brett_m_kavanaugh", "amy_coney_barrett", "ketanji_brown_jackson",
];

export function Live(props: { live: LiveCase[] }) {
  const live = useMemo(() => [...props.live].sort((a, b) => (b.argued ?? b.predictedAt).localeCompare(a.argued ?? a.predictedAt)), [props.live]);
  const [all, setAll] = useState(false);
  const [ledger, setLedger] = useState<{ file: string; sha256: string; sealedAt?: string; count?: number }[]>([]);
  useEffect(() => {
    fetch("/ledger/", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : []))
      .then((x) => Array.isArray(x) && setLedger(x))
      .catch(() => {});
  }, []);
  const LIMIT = 6;
  const shown = all ? live : live.slice(0, LIMIT);
  const earliest = live.reduce<string | null>((m, c) => (!m || c.predictedAt < m ? c.predictedAt : m), null);
  return (
    <section className="section live" id="record">
      <div className="wrap">
        <SectionHead
          n="07"
          kicker="On the record"
          title={
            <>
              Sealed predictions. <em>No take-backs.</em>
            </>
          }
          dek={
            live.length
              ? `${live.length} cases argued this term, not yet decided. Jev made each call ${earliest ? `on ${fmtDate(earliest)}` : ""}, and the full ledger is hashed below so nobody, including us, can quietly edit it. Come back in June and check our work.`
              : "Predictions for argued-but-undecided cases will appear here, timestamped before the Court rules."
          }
        />
        {ledger.length > 0 && (
          <div className="ledger">
            {ledger.map((l) => (
              <div className="ledger__row" key={l.file}>
                <div className="ledger__k">
                  Sealed ledger{l.sealedAt ? ` · ${fmtDate(l.sealedAt)} ${fmtTime(l.sealedAt)}` : ""}
                  {l.count ? ` · ${l.count} predictions` : ""}
                </div>
                <div className="ledger__hash">
                  <span className="ledger__algo">SHA-256</span>
                  <code>{l.sha256}</code>
                </div>
                <div className="ledger__links">
                  <a href={`/ledger/${l.file}`} target="_blank" rel="noreferrer">
                    {l.file} ↗
                  </a>
                  <span className="dim">verify: shasum -a 256 {l.file}</span>
                </div>
              </div>
            ))}
          </div>
        )}
        {live.length > 0 && (
          <div className="receipts">
            {shown.map((c, i) => (
              <Receipt key={c.id} c={c} i={i} ledgerHash={ledger[0]?.sha256} />
            ))}
          </div>
        )}
        {live.length > LIMIT && (
          <div className="receipts__more">
            <button className="btn btn--ghost" onClick={() => setAll((a) => !a)}>
              {all ? "Show fewer" : `Show all ${live.length} sealed predictions`}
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
        <span>Prediction record</span>
        <span>No. {c.docket}</span>
      </div>
      <h3 className="receipt__title">{c.title}</h3>
      <div className="receipt__dates">
        {c.argued && (
          <div>
            <span className="k">Argued</span> {fmtDate(c.argued)}
          </div>
        )}
        <div>
          <span className="k">Predicted</span> {fmtDate(c.predictedAt)} · {fmtTime(c.predictedAt)}
        </div>
      </div>
      <div className="receipt__call">
        <div>
          <div className="k">Jev’s call</div>
          <div className="receipt__who">{who}</div>
          <div className="receipt__side">{c.predicted === "petitioner" ? "Petitioner" : "Respondent"} wins</div>
        </div>
        <div className="receipt__p">
          {Math.round(pWho * 100)}
          <span>%</span>
        </div>
      </div>
      <div className="receipt__conf">
        <span className="k">Confidence</span>
        <span className="receipt__confbar">
          <i style={{ width: `${Math.max(3, c.confidence * 100)}%` }} />
        </span>
        <span className="mono">{pct(c.confidence)}</span>
      </div>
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
            projected {Math.max(forPet, js.length - forPet)}–{Math.min(forPet, js.length - forPet)}
          </div>
        </div>
      )}
      <div className="receipt__foot">
        <span className="receipt__status">
          <i /> Awaiting decision
        </span>
        {props.ledgerHash && <span className="receipt__seal">Ledger {props.ledgerHash.slice(0, 10)}…</span>}
      </div>
    </article>
  );
}
