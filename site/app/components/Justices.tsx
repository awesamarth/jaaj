import type { CountrySummary } from "../lib/data";
import { pct, useInView } from "../lib/util";
import { SectionHead } from "./ui";

export function Justices(props: { summary: CountrySummary }) {
  const js = [...(props.summary.justices ?? [])].filter((j) => j.n > 0).sort((a, b) => b.accuracy - a.accuracy);
  const [ref, seen] = useInView<HTMLDivElement>();
  if (!js.length) return null;
  const top = js[0]!, bottom = js[js.length - 1]!;
  const lo = Math.min(0.4, Math.floor(Math.min(...js.map((j) => j.accuracy)) * 10) / 10);
  return (
    <section className="section" id="justices">
      <div className="wrap">
        <SectionHead
          n="05"
          kicker="The Justices"
          title={
            <>
              Jev reads <em>{top.short}</em> best, <em>{bottom.short}</em> worst.
            </>
          }
          dek="For every case, Jev also predicted each justice’s vote. Here’s how often it got each one right, across every case they sat on. A justice who votes for the petitioner almost every time is easier to call; a swing vote is not."
        />
        <div className="justices" ref={ref}>
          {js.map((j, i) => (
            <div className="jcard" key={j.id} style={{ transitionDelay: `${i * 50}ms` }}>
              <div className="jcard__rank">{String(i + 1).padStart(2, "0")}</div>
              <div className="jcard__name">{j.name}</div>
              <div className="jcard__acc">
                <span className="jcard__num">{Math.round(j.accuracy * 100)}</span>
                <span className="jcard__pct">%</span>
              </div>
              <div className="jcard__bar">
                <span style={{ width: seen ? `${((j.accuracy - lo) / (1 - lo)) * 100}%` : 0 }} />
              </div>
              <dl className="jcard__stats">
                <div>
                  <dt>Brier</dt>
                  <dd>{j.brier.toFixed(3)}</dd>
                </div>
                <div>
                  <dt>Pet. rate</dt>
                  <dd>{pct(j.petRate)}</dd>
                </div>
                <div>
                  <dt>Cases</dt>
                  <dd>{j.n}</dd>
                </div>
              </dl>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
