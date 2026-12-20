import { useMemo } from "react";
import { alwaysBaseline, type CountrySummary } from "../lib/data";
import { pct, useInView } from "../lib/util";
import { Subsets } from "./Scoreboard";
import { CountUp, Glyph, SectionHead, Sparkline } from "./ui";

export function India(props: { summary: CountrySummary; onShow: () => void; onOpen: (id: string) => void }) {
  const s = props.summary;
  const best = alwaysBaseline(s);
  const both = s.subsets?.find((x) => /both/i.test(x.label));
  const [sref, seen] = useInView<HTMLDivElement>();
  const picks = useMemo(
    () => [...s.cases].filter((c) => c.truth).sort((a, b) => b.swing - a.swing).slice(0, 4),
    [s.cases],
  );
  const years = [...new Set(s.cases.map((c) => c.term))].sort();
  return (
    <section className="section india" id="india">
      <div className="wrap">
        <SectionHead
          n="08"
          kicker="Second jurisdiction · Supreme Court of India"
          title={
            both && both.accuracy > both.baseline && best && s.accuracy - best.accuracy < 0.03 ? (
              <>
                Same test, different court. <em>Jev needs to hear both sides.</em>
              </>
            ) : (
              <>
                Same test, <em>different court</em>.
              </>
            )
          }
          dek={
            <>
              India’s Supreme Court publishes no argument transcripts. So we took {s.n} written judgments
              {years.length ? ` from ${years[0]}${years.length > 1 ? `–${years[years.length - 1]}` : ""}` : ""}, cut every line that reveals the
              outcome, and fed Jev what was left.{" "}
              {best && Math.abs(s.accuracy - best.accuracy) < 0.03 ? (
                <>
                  <strong>
                    Overall, Jev ({pct(s.accuracy)}) is no better than always betting on the appellant ({pct(best.accuracy)}).
                  </strong>{" "}
                </>
              ) : null}
              {both ? (
                <>
                  But many judgments record only the facts. When both sides’ arguments made it into the record, Jev was right{" "}
                  {pct(both.accuracy)} of the time, against {pct(both.baseline)} for the base rate.
                </>
              ) : null}
            </>
          }
        />
        <div className="india__grid">
          <div className="india__stats">
            <div className="stat stat--jev">
              <div className="stat__label">Jev accuracy</div>
              <CountUp className="stat__num" value={s.accuracy * 100} format={(v) => `${v.toFixed(0)}%`} />
              <div className="stat__sub">all {s.n} judgments, verdicts stripped</div>
            </div>
            {best && (
              <div className="stat">
                <div className="stat__label">The bar to beat</div>
                <CountUp className="stat__num stat__num--dim" value={best.accuracy * 100} format={(v) => `${v.toFixed(0)}%`} />
                <div className="stat__sub">{best.label.toLowerCase()}</div>
              </div>
            )}
            <div className="stat">
              <div className="stat__label">Brier</div>
              <CountUp className="stat__num" value={s.brier} format={(v) => v.toFixed(3)} />
              <div className="stat__sub">0.250 = coin flip</div>
            </div>
            <button className="btn btn--ghost india__btn" onClick={props.onShow}>
              Show India in the scoreboard, calibration &amp; misses ↑
            </button>
          </div>
          {s.subsets?.length ? (
            <div className="india__subsets panel" ref={sref}>
              <div className="panel__lbl">Accuracy by what the record contained</div>
              <Subsets s={s} seen={seen} />
            </div>
          ) : null}
          <div className="india__picks">
            {picks.map((c) => (
              <button key={c.id} className="ipick" onClick={() => props.onOpen(c.id)}>
                <div className="ipick__meta">
                  {c.term} · {c.docket}
                </div>
                <div className="ipick__title">{c.title}</div>
                <Sparkline data={c.spark} truth={c.truth} w={220} h={34} />
                <div className="ipick__foot">
                  <span className="pink">
                    Jev {pct(c.pFinal >= 0.5 ? c.pFinal : 1 - c.pFinal)} {c.pFinal >= 0.5 ? "allow" : "dismiss"}
                  </span>
                  <span>
                    Court: {c.truth === "petitioner" ? "allowed" : "dismissed"} <Glyph ok={c.correct} />
                  </span>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
