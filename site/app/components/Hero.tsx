import { useEffect, useMemo, useRef, useState } from "react";
import { alwaysBaseline, country, type CaseSummary, type SiteIndex } from "../lib/data";
import { numberWord, termsPhrase, yearDecided } from "../lib/copy";
import { interpAt, pct, prefersReducedMotion, shortParty, useSize } from "../lib/util";
import { Inside, Nameplate, ThemeToggle } from "./Nav";
import { CountUp } from "./ui";

function dateline(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" });
}

export function Hero(props: { index: SiteIndex; onPlay: () => void; variant: "a" | "b"; hide: string[] }) {
  const { index } = props;
  const us = country(index, "us") ?? index.countries[0];
  const ind = country(index, "in");
  const always = us ? alwaysBaseline(us) : undefined;
  const clean = us?.clean;
  const live = index.live?.length ?? 0;
  const realTerms = us?.byTerm.filter((t) => t.n >= 5) ?? [];
  const cleanTerms = clean ? realTerms.filter((t) => clean.terms.includes(t.term)).map((t) => t.term) : [];
  const since = realTerms[0]?.term;
  const headPct = clean?.accuracy ?? us?.accuracy ?? 0;
  const gap = clean ? Math.round((clean.accuracy - clean.baseline) * 100) : always && us ? Math.round((us.accuracy - always.accuracy) * 100) : 0;
  const usd = index.totals.usd;
  const myears = us?.memoByYear ?? [];
  const mFirst = myears[0];
  const mLast = myears[myears.length - 1];
  const topJ = us?.justices?.length ? [...us.justices].sort((a, b) => b.accuracy - a.accuracy)[0] : undefined;

  const blurbs: Record<string, string> = {
    replay: "Watch an argument play out",
    scoreboard: "Jev against the obvious guess",
    calibration: "Do its percentages hold up?",
    parted: "Where it got it wrong",
    justices: topJ ? `${topJ.short} is the easiest to call` : "Vote by vote",
    memory: "Did it already know?",
    record: `${live} calls, rulings due by June`,
    india: "The same test in New Delhi",
    method: "How we ran it",
  };

  return (
    <section className="front" id="top">
      <div className="wrap">
        <div className="mast">
          <div className="mast__ear mast__ear--l">
            <span>Read by</span>
            <b>{index.model}</b>
          </div>
          <h1 className="mast__plate">
            <Nameplate variant={props.variant} />
          </h1>
          <div className="mast__ear mast__ear--r">
            <ThemeToggle />
          </div>
        </div>
        <div className="dateline">
          <span>Vol. I, No. 1</span>
          <span>{dateline(index.generatedAt)}</span>
          <span>{index.totals.cases.toLocaleString()} cases</span>
          {usd > 0 && <span>Cost to print: ${usd.toFixed(2)}</span>}
        </div>

        <div className="frontgrid">
          <article className="lead">
            <div className="lead__kicker">The experiment</div>
            <h2 className="lead__head">AI correctly predicts {pct(headPct)} of Supreme Court rulings it couldn't have memorized</h2>
            <p className="lead__deck">
              We gave Jev, a decision model from TypeSafe, the oral arguments and kept the rulings from it.
              {clean && gap > 0 ? <> On the Court's two most recent terms, cases it couldn't have memorized, it beat the obvious guess by {gap} points.</> : null}
            </p>

            <AmbientCurve index={index} />

            {us && (
              <div className="lead__body">
                <p className="dropcap">
                  For each case, Jev read the facts and then the oral argument in about a dozen parts. After each part it gave its
                  estimate that the petitioner would win, and how each justice would vote. Only then did we look up the ruling.
                </p>
                {clean && (
                  <p>
                    On the {clean.n} cases from the {termsPhrase(cleanTerms)}, Jev's final call was right {pct(clean.accuracy)} of the time.
                    Always betting on the petitioner, the side that appealed, gets {pct(clean.baseline)}. From the facts alone, before any
                    argument, Jev got {pct(clean.prior)}.
                  </p>
                )}
                {mFirst && mLast && (
                  <p>
                    Jev remembers the outcomes of many older cases. Given only a case's name, it called {pct(mFirst.accuracy)} of {mFirst.year}{" "}
                    rulings correctly. For {mLast.year} rulings it got {pct(mLast.accuracy)}, no better than a coin. That is why the headline
                    uses only the recent terms.
                  </p>
                )}
                {live > 0 && (
                  <p>
                    {numberWord(live, true)} more cases have been argued and not yet decided. Jev has called all of them, and we published a fingerprint of
                    those calls before any ruling. {ind ? `We also ran ${ind.n} judgments from the Supreme Court of India.` : ""}
                  </p>
                )}
                <div className="lead__ctas">
                  <button className="btn btn--ink" onClick={props.onPlay}>
                    Replay a case
                  </button>
                  {live > 0 && (
                    <a
                      className="btn btn--rule"
                      href="#record"
                      onClick={(e) => {
                        e.preventDefault();
                        document.getElementById("record")?.scrollIntoView({ behavior: "smooth" });
                      }}
                    >
                      See the {live} open calls
                    </a>
                  )}
                </div>
              </div>
            )}
          </article>

          <aside className="rail">
            {us && (
              <div className="numbers" aria-label="By the numbers">
                <div className="numbers__head">By the numbers</div>
                {clean ? (
                  <>
                    <div className="stat stat--jev">
                      <CountUp className="stat__num" value={clean.accuracy * 100} format={(v) => `${v.toFixed(0)}%`} />
                      <div className="stat__label">Right on recent cases</div>
                      <div className="stat__sub">
                        {clean.n} cases{cleanTerms.length ? `, ${termsPhrase(cleanTerms)}` : ""}
                      </div>
                    </div>
                    <div className="stat">
                      <CountUp className="stat__num" value={clean.baseline * 100} format={(v) => `${v.toFixed(0)}%`} />
                      <div className="stat__label">Always pick the petitioner</div>
                      <div className="stat__sub">same cases</div>
                    </div>
                    <div className="stat">
                      <CountUp className="stat__num" value={us.accuracy * 100} format={(v) => `${v.toFixed(0)}%`} />
                      <div className="stat__label">Right on all U.S. cases</div>
                      <div className="stat__sub">
                        {us.n} cases{since ? ` since the ${since} term` : ""}, including ones it may remember
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="stat stat--jev">
                      <CountUp className="stat__num" value={us.accuracy * 100} format={(v) => `${v.toFixed(0)}%`} />
                      <div className="stat__label">Right on U.S. cases</div>
                      <div className="stat__sub">{us.n} cases</div>
                    </div>
                    {always && (
                      <div className="stat">
                        <CountUp className="stat__num" value={always.accuracy * 100} format={(v) => `${v.toFixed(0)}%`} />
                        <div className="stat__label">Always pick the petitioner</div>
                        <div className="stat__sub">same cases</div>
                      </div>
                    )}
                  </>
                )}
                {live > 0 && (
                  <div className="stat">
                    <CountUp className="stat__num" value={live} format={(v) => String(Math.round(v))} />
                    <div className="stat__label">Still waiting on a ruling</div>
                  </div>
                )}
              </div>
            )}
            <Inside hide={props.hide} blurbs={blurbs} />
          </aside>
        </div>
      </div>
    </section>
  );
}

const trunc = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);

/** Front-page figure: draws a few recent cases in turn, then marks the ruling. */
function AmbientCurve(props: { index: SiteIndex }) {
  const pool = useMemo(() => {
    const usC = country(props.index, "us") ?? props.index.countries[0];
    const us = usC?.cases ?? [];
    const ct = new Set(usC?.clean?.terms ?? []);
    const all = us.filter((c) => c.truth && c.spark.length > 4);
    const fresh = all.filter((c) => ct.has(c.term));
    const decided = fresh.length >= 8 ? fresh : all;
    const hits = decided.filter((c) => c.correct).sort((a, b) => b.swing - a.swing).slice(0, 6);
    const miss = decided.filter((c) => c.correct === false).sort((a, b) => b.swing - a.swing).slice(0, 2);
    const out: CaseSummary[] = [];
    hits.forEach((h, i) => {
      out.push(h);
      if (i === 2 && miss[0]) out.push(miss[0]);
      if (i === 5 && miss[1]) out.push(miss[1]);
    });
    return out.length ? out : decided.slice(0, 6);
  }, [props.index]);

  const [ref, size] = useSize<HTMLDivElement>();
  const [k, setK] = useState(0);
  const [t, setT] = useState(0);
  const raf = useRef(0);

  useEffect(() => {
    if (!pool.length) return;
    if (prefersReducedMotion()) {
      setT(1.5);
      return;
    }
    const DRAW = 5200,
      HOLD = 3000;
    let t0 = performance.now();
    let idx = 0;
    const tick = (now: number) => {
      const e = now - t0;
      if (e > DRAW + HOLD) {
        idx = (idx + 1) % pool.length;
        setK(idx);
        t0 = now;
      }
      setT(Math.min(e / DRAW, 1) + (e > DRAW ? (e - DRAW) / HOLD : 0));
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [pool]);

  const c = pool[k % Math.max(1, pool.length)];
  const W = Math.max(280, size.w);
  const small = W < 560;
  const H = small ? 170 : 210;

  if (!c)
    return (
      <figure className="ambient">
        <div ref={ref} className="ambient__plot" />
      </figure>
    );

  const n = c.spark.length;
  const padR = small ? 92 : 124;
  const top = 22,
    bot = 22;
  const x = (i: number) => (i / (n - 1)) * (W - padR);
  const y = (p: number) => top + (1 - p) * (H - top - bot);
  const draw = Math.min(1, t);
  const ease = draw < 1 ? 1 - Math.pow(1 - draw, 2.2) : 1;
  const head = ease * (n - 1);
  const pts: [number, number][] = [];
  for (let i = 0; i <= Math.floor(head); i++) pts.push([x(i), y(c.spark[i]!)]);
  const hp = interpAt(c.spark, head);
  if (head % 1 > 0) pts.push([x(head), y(hp)]);
  const d = pts.map(([a, b], i) => `${i ? "L" : "M"}${a.toFixed(1)},${b.toFixed(1)}`).join("");
  const holding = t >= 1;
  const fade = t > 1.85 ? Math.max(0, 1 - (t - 1.85) / 0.15) : Math.min(1, t * 6);
  const [pet, resp] = c.title.split(/\s+v\.\s+/);
  const petS = shortParty(pet ?? "Petitioner");
  const respS = shortParty(resp ?? "Respondent");
  const hx = x(head);
  const truthY = y(c.truth === "petitioner" ? 1 : 0);
  const winner = c.truth === "petitioner" ? petS : respS;

  return (
    <figure className="ambient">
      <div ref={ref} className="ambient__plot" aria-hidden>
        <svg width={W} height={H} style={{ opacity: fade }}>
          <line x1={0} x2={W - padR + 6} y1={y(1)} y2={y(1)} className="ambient__edge" />
          <line x1={0} x2={W - padR + 6} y1={y(0)} y2={y(0)} className="ambient__edge" />
          <line x1={0} x2={W - padR + 6} y1={y(0.5)} y2={y(0.5)} className="ambient__mid" />
          <text x={0} y={y(1) - 7} className="ambient__side">
            {trunc(petS, 26)} wins
          </text>
          <text x={0} y={y(0) + 15} className="ambient__side">
            {trunc(respS, 26)} wins
          </text>
          <text x={W - padR + 12} y={y(0.5) + 4} className="ambient__tick">
            50%
          </text>
          {holding && (
            <g className="ambient__verdict">
              <line x1={0} x2={x(n - 1)} y1={truthY} y2={truthY} className="ambient__truth" />
            </g>
          )}
          <path d={d} className="ambient__line" />
          <circle cx={hx} cy={y(hp)} r={4} className="ambient__head" />
          <text x={hx + 10} y={y(hp) - 1} className="ambient__pct">
            {pct(hp >= 0.5 ? hp : 1 - hp)}
          </text>
          <text x={hx + 10} y={y(hp) + 14} className="ambient__who">
            {trunc(hp >= 0.5 ? petS : respS, small ? 11 : 16)}
          </text>
          {holding && (
            <text x={x(n - 1) - 4} y={c.truth === "petitioner" ? truthY - 7 : truthY + 15} textAnchor="end" className="ambient__truthlbl">
              Ruling: {winner}{c.split ? `, ${c.split.replace("-", "–")}` : ""}
            </text>
          )}
        </svg>
      </div>
      <figcaption className="caption" style={{ opacity: fade }}>
        <i>{c.title}</i>, decided {yearDecided(c.term, c.country)}. The pink line is Jev's estimate that {petS} wins, as the argument went on.
        The black line is the ruling.
      </figcaption>
    </figure>
  );
}
