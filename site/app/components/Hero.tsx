import { useEffect, useMemo, useRef, useState } from "react";
import { alwaysBaseline, country, type CaseSummary, type SiteIndex } from "../lib/data";
import { termsPhrase, yearDecided } from "../lib/copy";
import { interpAt, pct, prefersReducedMotion, shortParty, useSize } from "../lib/util";
import { Nameplate, ThemeToggle } from "./Nav";
import { CountUp } from "./ui";

function dateline(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
}

export function Hero(props: { index: SiteIndex; onPlay: () => void; variant: "a" | "b" }) {
  const { index } = props;
  const us = country(index, "us") ?? index.countries[0];
  const always = us ? alwaysBaseline(us) : undefined;
  const clean = us?.clean;
  const live = index.live?.length ?? 0;
  const realTerms = us?.byTerm.filter((t) => t.n >= 5) ?? [];
  const cleanTerms = clean ? realTerms.filter((t) => clean.terms.includes(t.term)).map((t) => t.term) : [];
  const since = realTerms[0]?.term;
  const headPct = clean?.accuracy ?? us?.accuracy ?? 0;
  const gap = clean ? Math.round((clean.accuracy - clean.baseline) * 100) : always && us ? Math.round((us.accuracy - always.accuracy) * 100) : 0;
  const usd = index.totals.usd;

  return (
    <section className="front" id="top">
      <div className="wrap">
        <div className="mast">
          <div className="mast__ear mast__ear--l" />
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
            <h2 className="lead__head">AI calls {pct(headPct)} of Supreme Court cases it had never seen</h2>
            <p className="lead__deck dropcap">
              We gave Jev the oral arguments and kept the rulings from it.
              {clean && gap > 0 ? <> On the Court's two most recent terms, cases it couldn't have memorized, it beat the obvious guess by {gap} points.</> : null}
            </p>
            <div className="lead__ctas">
              <button className="btn btn--ink" onClick={props.onPlay}>
                <svg width="10" height="11" viewBox="0 0 10 11" aria-hidden>
                  <path d="M1 1l8 4.5L1 10z" fill="currentColor" />
                </svg>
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
            <AmbientCurve index={index} />
          </article>

          {us && (
            <aside className="statcol" aria-label="Key numbers">
              {clean ? (
                <>
                  <div className="stat stat--jev">
                    <div className="stat__label">Right on recent cases</div>
                    <CountUp className="stat__num" value={clean.accuracy * 100} format={(v) => `${v.toFixed(0)}%`} />
                    <div className="stat__sub">
                      {clean.n} cases{cleanTerms.length ? `, ${termsPhrase(cleanTerms)}` : ""}
                    </div>
                  </div>
                  <div className="stat">
                    <div className="stat__label">Always pick the petitioner</div>
                    <CountUp className="stat__num stat__num--grey" value={clean.baseline * 100} format={(v) => `${v.toFixed(0)}%`} />
                    <div className="stat__sub">same cases</div>
                  </div>
                  <div className="stat">
                    <div className="stat__label">Right on all U.S. cases</div>
                    <CountUp className="stat__num" value={us.accuracy * 100} format={(v) => `${v.toFixed(0)}%`} />
                    <div className="stat__sub">
                      {us.n} cases{since ? ` since ${since}` : ""}, includes ones it may remember
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div className="stat stat--jev">
                    <div className="stat__label">Right on U.S. cases</div>
                    <CountUp className="stat__num" value={us.accuracy * 100} format={(v) => `${v.toFixed(0)}%`} />
                    <div className="stat__sub">{us.n} cases</div>
                  </div>
                  {always && (
                    <div className="stat">
                      <div className="stat__label">Always pick the petitioner</div>
                      <CountUp className="stat__num stat__num--grey" value={always.accuracy * 100} format={(v) => `${v.toFixed(0)}%`} />
                      <div className="stat__sub">same cases</div>
                    </div>
                  )}
                </>
              )}
              {live > 0 && (
                <div className="stat">
                  <div className="stat__label">Still waiting on a ruling</div>
                  <CountUp className="stat__num" value={live} format={(v) => String(Math.round(v))} />
                </div>
              )}
            </aside>
          )}
        </div>
      </div>
    </section>
  );
}

const trunc = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);

/** Front-page figure: auto-plays a few recent cases, then marks the ruling. */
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
    const DRAW = 5200, HOLD = 2800;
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
  const H = small ? 150 : 190;
  if (!c) return <figure className="ambient"><div ref={ref} className="ambient__plot" /></figure>;

  const n = c.spark.length;
  const padR = small ? 96 : 130;
  const x = (i: number) => (i / (n - 1)) * (W - padR);
  const y = (p: number) => 12 + (1 - p) * (H - 24);
  const draw = Math.min(1, t);
  const ease = draw < 1 ? 1 - Math.pow(1 - draw, 2.2) : 1;
  const head = ease * (n - 1);
  const pts: [number, number][] = [];
  for (let i = 0; i <= Math.floor(head); i++) pts.push([x(i), y(c.spark[i]!)]);
  const hp = interpAt(c.spark, head);
  if (head % 1 > 0) pts.push([x(head), y(hp)]);
  const d = pts.map(([a, b], i) => `${i ? "L" : "M"}${a.toFixed(1)},${b.toFixed(1)}`).join("");
  const holding = t >= 1;
  const fade = t > 1.8 ? Math.max(0, 1 - (t - 1.8) / 0.2) : Math.min(1, t * 6);
  const [pet, resp] = c.title.split(/\s+v\.\s+/);
  const petS = shortParty(pet ?? "Petitioner");
  const respS = shortParty(resp ?? "Respondent");
  const hx = x(head);
  const truthY = y(c.truth === "petitioner" ? 1 : 0);
  const winner = c.truth === "petitioner" ? petS : respS;

  return (
    <figure className="ambient" aria-hidden>
      <div ref={ref} className="ambient__plot">
        <svg width={W} height={H} style={{ opacity: fade }}>
          <line x1={0} x2={W - padR + 8} y1={y(0.5)} y2={y(0.5)} className="ambient__mid" />
          <line x1={0} x2={W - padR + 8} y1={y(1)} y2={y(1)} className="ambient__edge" />
          <line x1={0} x2={W - padR + 8} y1={y(0)} y2={y(0)} className="ambient__edge" />
          <text x={W - padR + 14} y={y(0.5) + 4} className="ambient__tick">
            50%
          </text>
          <path d={d} className="ambient__line" />
          <circle cx={hx} cy={y(hp)} r={4} className="ambient__head" />
          <text x={hx + 10} y={y(hp) - 2} className="ambient__pct">
            {pct(hp >= 0.5 ? hp : 1 - hp)}
          </text>
          <text x={hx + 10} y={y(hp) + 13} className="ambient__who">
            {trunc(hp >= 0.5 ? petS : respS, small ? 11 : 16)}
          </text>
          {holding && (
            <g className="ambient__verdict">
              <line x1={0} x2={x(n - 1)} y1={truthY} y2={truthY} className="ambient__truth" />
              <text x={2} y={c.truth === "petitioner" ? truthY + 16 : truthY - 7} className="ambient__truthlbl">
                {winner} won{c.split ? ` ${c.split.replace("-", "–")}` : ""}
              </text>
            </g>
          )}
        </svg>
      </div>
      <figcaption className="caption" style={{ opacity: fade }}>
        <i>{c.title}</i>, {yearDecided(c.term, c.country)}. Jev's estimate that {petS} wins, as the argument went on.
      </figcaption>
    </figure>
  );
}
