import type { CountrySummary } from "../lib/data";
import { pct, useInView } from "../lib/util";
import { FOLIO, SectionHead } from "./ui";

/** Box score: one row per justice. */
export function Justices(props: { summary: CountrySummary }) {
  const js = [...(props.summary.justices ?? [])].filter((j) => j.n > 0).sort((a, b) => b.accuracy - a.accuracy);
  const [ref, seen] = useInView<HTMLDivElement>();
  if (!js.length) return null;
  const top = js[0]!;
  const lowAcc = js[js.length - 1]!.accuracy;
  const bottom = js.filter((j) => Math.round(j.accuracy * 100) === Math.round(lowAcc * 100));
  const lo = 0.5;
  const names = (xs: typeof js) => (xs.length === 1 ? xs[0]!.short : `${xs.slice(0, -1).map((j) => j.short).join(", ")} and ${xs[xs.length - 1]!.short}`);
  return (
    <section className="section" id="justices">
      <div className="wrap">
        <SectionHead
          folio={FOLIO.justices!}
          kicker="The Justices"
          title="Which justices are easiest to call?"
          dek={
            <>
              Jev also predicted every justice's vote in every case. This is how often it was right for each one. {top.short} was the easiest
              at {pct(top.accuracy)}. {names(bottom)} {bottom.length > 1 ? "were" : "was"} the hardest at {pct(lowAcc)}.
            </>
          }
        />
        <div className="boxscore" ref={ref}>
          <table>
            <thead>
              <tr>
                <th className="l">Justice</th>
                <th>Cases</th>
                <th className="bs__barcol">Called right</th>
                <th>Sided with the petitioner</th>
              </tr>
            </thead>
            <tbody>
              {js.map((j, i) => (
                <tr key={j.id}>
                  <td className="l">
                    <span className="bs__rank">{i + 1}</span>
                    <span className="hide-sm">{j.name}</span>
                    <span className="show-sm">{j.short}</span>
                  </td>
                  <td>{j.n}</td>
                  <td className="bs__barcol">
                    <div className="bs__cell">
                      <span className="bs__bar">
                        <i style={{ width: seen ? `${((j.accuracy - lo) / (1 - lo)) * 100}%` : 0, transitionDelay: `${i * 40}ms` }} />
                      </span>
                      <b>{pct(j.accuracy)}</b>
                    </div>
                  </td>
                  <td>{pct(j.petRate)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="caption">Bars start at 50%, the score for guessing. Justices who sat on fewer than 15 of our cases are left out.</p>
        </div>
      </div>
    </section>
  );
}
