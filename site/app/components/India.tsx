import { useMemo } from "react";
import { alwaysBaseline, type CountrySummary } from "../lib/data";
import { pct, shortParty, useInView } from "../lib/util";
import { Subsets } from "./Scoreboard";
import { CountUp, FOLIO, Glyph, SectionHead, Sparkline } from "./ui";

export function India(props: { summary: CountrySummary; onShow: () => void; onOpen: (id: string) => void }) {
  const s = props.summary;
  const best = alwaysBaseline(s);
  const both = s.subsets?.find((x) => /both/i.test(x.label));
  const [sref, seen] = useInView<HTMLDivElement>();
  const picks = useMemo(() => [...s.cases].filter((c) => c.truth && c.correct).sort((a, b) => b.swing - a.swing).slice(0, 4), [s.cases]);
  const flat = best && Math.abs(s.accuracy - best.accuracy) < 0.03;
  return (
    <section className="section india" id="india">
      <div className="wrap">
        <SectionHead
          folio={FOLIO.india!}
          kicker="India"
          title={both && both.accuracy > both.baseline && flat ? "In India, Jev needed to hear both sides" : "The same test in India's Supreme Court"}
          dek={
            <>
              We took {s.n} recent judgments from the Supreme Court of India and cut each one off after the lawyers' arguments, removing the
              court's reasoning and ruling.{" "}
              {flat && best ? <>Overall Jev did no better than always picking the appellant: {pct(s.accuracy)} against {pct(best.accuracy)}. </> : null}
              {both ? (
                <>
                  When the record included both sides' arguments, it got {pct(both.accuracy)} against {pct(both.baseline)}.
                </>
              ) : null}
            </>
          }
        />
        <div className="india__grid">
          <div className="india__stats">
            <div className="stat stat--jev">
              <CountUp className="stat__num" value={s.accuracy * 100} format={(v) => `${v.toFixed(0)}%`} />
              <div className="stat__label">Jev, all {s.n} judgments</div>
            </div>
            {best && (
              <div className="stat">
                <CountUp className="stat__num" value={best.accuracy * 100} format={(v) => `${v.toFixed(0)}%`} />
                <div className="stat__label">Always pick the appellant</div>
              </div>
            )}
            {both && (
              <div className="stat stat--jev">
                <CountUp className="stat__num" value={both.accuracy * 100} format={(v) => `${v.toFixed(0)}%`} />
                <div className="stat__label">Jev, with both sides' arguments</div>
                <div className="stat__sub">{both.n} judgments, against {pct(both.baseline)} for always the appellant</div>
              </div>
            )}
            <button className="btn btn--rule india__btn" onClick={props.onShow}>
              Show India in the charts above
            </button>
          </div>
          {s.subsets?.length ? (
            <div className="india__subsets" ref={sref}>
              <div className="panel__lbl">
                <span>Share called right, by what the record contained</span>
              </div>
              <Subsets s={s} seen={seen} />
            </div>
          ) : null}
        </div>
        {picks.length > 0 && (
          <div className="india__picks">
            <div className="panel__lbl">
              <span>Cases where Jev changed its mind and ended up right</span>
            </div>
            <div className="briefs briefs--4">
              {picks.map((c) => {
                const [pet, resp] = c.title.split(/\s+v\.?\s+/);
                const winner = c.truth === "petitioner" ? shortParty(pet ?? "Appellant") : shortParty(resp ?? "Respondent");
                return (
                  <button key={c.id} className="brief" onClick={() => props.onOpen(c.id)}>
                    <div className="brief__meta">
                      <span>{c.term}</span>
                      <Glyph ok={c.correct} className="brief__glyph" />
                    </div>
                    <div className="brief__title">{c.title}</div>
                    <div className="brief__spark">
                      <Sparkline data={c.spark} truth={c.truth} w={220} h={40} />
                    </div>
                    <dl className="brief__facts">
                      <div>
                        <dt>Ruling</dt>
                        <dd>{c.truth === "petitioner" ? "Appeal allowed" : "Appeal dismissed"}</dd>
                      </div>
                      <div>
                        <dt>Jev said</dt>
                        <dd className="pink">
                          {pct(c.pFinal >= 0.5 ? c.pFinal : 1 - c.pFinal)} {c.pFinal >= 0.5 ? "allow" : "dismiss"}
                        </dd>
                      </div>
                      </dl>
                    <span className="sr-only">{winner}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
