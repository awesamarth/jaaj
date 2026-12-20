import { useState, type ReactNode } from "react";
import { motion } from "motion/react";
import { alwaysBaseline, isJevVariant, type CountrySummary } from "../lib/data";
import { clamp, pct, useInView, useMedia, useSize } from "../lib/util";
import { CountryToggle, SectionHead } from "./ui";

export type CountryProps = {
  summary: CountrySummary;
  country: "us" | "in";
  setCountry: (c: "us" | "in") => void;
  available: ("us" | "in")[];
};

type Row = { label: string; accuracy: number; brier?: number; kind: "jev" | "variant" | "base" };

export function Scoreboard(props: CountryProps) {
  const s = props.summary;
  const clean = s.clean;
  const [scope, setScope] = useState<"clean" | "all">("clean");
  const useClean = !!clean && scope === "clean";
  const always = alwaysBaseline(s);
  const pet = s.sideNames.petitioner.toLowerCase();

  const rows: Row[] = useClean
    ? [
        { label: "Jev, after the full argument", accuracy: clean!.accuracy, brier: clean!.brier, kind: "jev" },
        { label: `Always ${pet}`, accuracy: clean!.baseline, kind: "base" },
        { label: "Jev · facts only (before argument)", accuracy: clean!.prior, kind: "variant" },
        { label: "Jev · case name only (memory probe)", accuracy: clean!.memo, kind: "variant" },
      ]
    : [
        { label: "Jev, after the full argument", accuracy: s.accuracy, brier: s.brier, kind: "jev" },
        ...[...s.baselines]
          .sort((a, b) => b.accuracy - a.accuracy)
          .map((b) => ({ ...b, kind: (isJevVariant(b.label) ? "variant" : "base") as Row["kind"] })),
      ];
  const jevAcc = rows[0]!.accuracy;
  const baseAcc = useClean ? clean!.baseline : always?.accuracy;
  const gap = baseAcc != null ? jevAcc - baseAcc : 0;
  const both = s.subsets?.find((x) => /both/i.test(x.label));
  const lo = Math.min(0.4, Math.floor((Math.min(...rows.map((r) => r.accuracy)) - 0.05) * 10) / 10);
  const [ref, seen] = useInView<HTMLDivElement>();
  const n = useClean ? clean!.n : s.n;

  let title: ReactNode;
  if (s.subsets?.length && gap <= 0.02 && both && both.accuracy > both.baseline) {
    title = (
      <>
        Jev needs to <em>hear the argument</em>.
      </>
    );
  } else if (gap > 0.005) {
    title = (
      <>
        Jev beats the obvious guess by <span className="pink">{Math.round(gap * 100)} points</span>.
      </>
    );
  } else title = <>Jev vs. the obvious guesses.</>;

  return (
    <section className="section" id="scoreboard">
      <div className="wrap">
        <SectionHead
          n="02"
          kicker={`Scoreboard · ${s.name}`}
          title={title}
          dek={
            <>
              {useClean ? (
                <>
                  <strong>On cases it can’t remember.</strong> These are the {clean!.n} cases from {clean!.label}, where Jev’s
                  name-only guess is no better than chance, so its call has to come from the argument. The {pet} wins most of the
                  time, so “always pick the {pet}” is the baseline to beat.
                </>
              ) : clean ? (
                <>
                  All {s.n} decided cases, including older ones Jev may remember. The {pet} wins most of the time, so “always pick the{" "}
                  {pet}” is the baseline to beat.
                </>
              ) : (
                <>
                  The {pet} wins most of the time, so “always pick the {pet}” is the baseline to beat. We also ask Jev before it hears a word of
                  argument (facts only) and from the case name alone (a memory check). n = {s.n} decided cases.
                </>
              )}
              {gap <= 0.005 && always ? <strong> Overall, Jev does not beat “{always.label.toLowerCase()}” on raw accuracy.</strong> : null}
            </>
          }
          right={<CountryToggle value={props.country} onChange={props.setCountry} available={props.available} />}
        />
        {clean && (
          <div className="seg seg--scope" role="tablist" aria-label="Which cases">
            <button className={scope === "clean" ? "on" : ""} onClick={() => setScope("clean")}>
              Beyond <span className="hide-sm">its </span>memory · {clean.n}
            </button>
            <button className={scope === "all" ? "on" : ""} onClick={() => setScope("all")}>
              All<span className="hide-sm"> terms</span> · {s.n}
            </button>
          </div>
        )}
        <div className="score-grid" ref={ref}>
          <div className="panel">
            <div className="panel__lbl">
              <span>Accuracy, final call</span>
              <span>n = {n}</span>
            </div>
            <div className="bars">
              {rows.map((r, i) => {
                const w = clamp((r.accuracy - lo) / (1 - lo), 0, 1);
                return (
                  <div className={`bar bar--${r.kind}`} key={r.label}>
                    <div className="bar__label">
                      <span>{r.label}</span>
                      {r.brier != null && <span className="bar__brier">Brier {r.brier.toFixed(3)}</span>}
                    </div>
                    <div className="bar__track">
                      <div className="bar__fill" style={{ width: seen ? `${w * 100}%` : "0%", transitionDelay: `${i * 90}ms` }} />
                      <span className="bar__val" style={{ left: seen ? `${w * 100}%` : "0%", transitionDelay: `${i * 90}ms` }}>
                        {pct(r.accuracy)}
                      </span>
                    </div>
                  </div>
                );
              })}
              <div className="bars__axis">
                <span>{pct(lo)}</span>
                {lo < 0.5 && (
                  <span className="bars__flip" style={{ left: `${((0.5 - lo) / (1 - lo)) * 100}%` }}>
                    coin flip
                  </span>
                )}
                <span>100%</span>
              </div>
            </div>
            {s.country === "us" && (
              <div className="context">
                <div className="context__lbl">For context: published results on other SCOTUS case sets</div>
                <div className="context__row">
                  <span>Katz, Bommarito &amp; Blackman (2017), machine-learning model</span>
                  <b>~70%</b>
                </div>
                <div className="context__row">
                  <span>Ruger et al. (2004), panel of legal experts</span>
                  <b>~59%</b>
                </div>
              </div>
            )}
          </div>
          {s.subsets?.length ? (
            <div className="panel">
              <div className="panel__lbl">What was in the record</div>
              <Subsets s={s} seen={seen} />
            </div>
          ) : (
            <div className="panel">
              <div className="panel__lbl">
                <span>Jev gets sharper as it listens</span>
                {clean && <span>all terms</span>}
              </div>
              <ProgressChart s={s} seen={seen} />
              <AucStrip
                before={useClean ? clean!.aucPrior : s.aucPrior}
                after={useClean ? clean!.auc : s.auc}
                scope={useClean ? `ranking AUC · ${clean!.label}` : "ranking AUC · all terms"}
                seen={seen}
              />
            </div>
          )}
        </div>
        {s.subsets?.length ? (
          <div className="panel panel--mt">
            <div className="panel__lbl">Accuracy as the judgment unfolds</div>
            <ProgressChart s={s} seen={seen} />
            <AucStrip before={s.aucPrior} after={s.auc} scope="ranking AUC" seen={seen} />
          </div>
        ) : null}
        {s.byTerm.filter((t) => t.n >= 5).length > 1 && <ByTerm s={s} />}
      </div>
    </section>
  );
}

/** Ranking quality before vs after argument (ROC AUC; 0.5 = coin flip). */
function AucStrip(props: { before?: number; after?: number; scope: string; seen: boolean }) {
  const { before, after } = props;
  if (before == null || after == null) return null;
  const f = (v: number) => clamp((v - 0.5) / 0.5, 0, 1) * 100;
  const near = before < 0.65;
  return (
    <div className="auc">
      <p className="auc__text">
        Before the argument, Jev’s ranking is {near ? "near coin-flip" : "decent"} (AUC {before.toFixed(2)}). After it:{" "}
        <span className="pink">{after.toFixed(2)}</span>.
      </p>
      <div className="auc__track">
        <span className="auc__span" style={{ left: `${f(before)}%`, width: props.seen ? `${f(after) - f(before)}%` : 0 }} />
        <span className="auc__before" style={{ left: `${f(before)}%` }} />
        <span className="auc__after" style={{ left: props.seen ? `${f(after)}%` : `${f(before)}%` }} />
      </div>
      <div className="auc__axis">
        <span>0.5 coin flip</span>
        <span>{props.scope}</span>
        <span>1.0 perfect</span>
      </div>
    </div>
  );
}

/** India: accuracy by what was in the record (dot = Jev, tick = baseline). */
export function Subsets(props: { s: CountrySummary; seen: boolean }) {
  const subs = [...(props.s.subsets ?? [])].sort((a, b) => b.n - a.n);
  const app = props.s.sideNames.petitioner.toLowerCase();
  const lo = 0.4;
  const f = (v: number) => clamp((v - lo) / (1 - lo), 0, 1) * 100;
  return (
    <div className="subsets">
      {subs.map((x, i) => {
        const up = x.accuracy >= x.baseline;
        return (
          <div className={`subset ${up ? "subset--up" : "subset--down"}`} key={x.label}>
            <div className="subset__top">
              <span className="subset__label">{x.label}</span>
              <span className="subset__n">n = {x.n}</span>
            </div>
            <div className="subset__track">
              <span className="subset__span" style={{ left: `${f(Math.min(x.accuracy, x.baseline))}%`, width: props.seen ? `${Math.abs(f(x.accuracy) - f(x.baseline))}%` : 0, transitionDelay: `${i * 120 + 300}ms` }} />
              <span className="subset__base" style={{ left: `${f(x.baseline)}%` }} title={`always ${app}: ${pct(x.baseline)}`} />
              <span className="subset__jev" style={{ left: props.seen ? `${f(x.accuracy)}%` : `${f(x.baseline)}%`, transitionDelay: `${i * 120}ms` }} />
            </div>
            <div className="subset__vals">
              <span className="pink">Jev {pct(x.accuracy)}</span>
              <span className="dim">always {app} {pct(x.baseline)}</span>
              <span className={up ? "subset__delta up" : "subset__delta"}>
                {up ? "+" : "−"}
                {Math.abs(Math.round((x.accuracy - x.baseline) * 100))} pts
              </span>
            </div>
          </div>
        );
      })}
      <div className="bars__axis">
        <span>40%</span>
        <span className="bars__flip" style={{ left: `${f(0.5)}%` }}>
          coin flip
        </span>
        <span>100%</span>
      </div>
    </div>
  );
}

function ProgressChart(props: { s: CountrySummary; seen: boolean }) {
  const { s } = props;
  const [ref, size] = useSize<HTMLDivElement>();
  const small = useMedia("(max-width: 640px)");
  const W = Math.max(260, size.w);
  const H = small ? 220 : 280;
  const m = { l: 40, r: 16, t: 18, b: 40 };
  const prog = [...s.progress].sort((a, b) => a.x - b.x);
  const base = alwaysBaseline(s);
  const vals = [...prog.map((p) => p.accuracy), base?.accuracy ?? 0.5];
  const lo = Math.max(0, Math.floor((Math.min(...vals) - 0.05) * 20) / 20);
  const hi = Math.min(1, Math.ceil((Math.max(...vals) + 0.05) * 20) / 20);
  const x = (v: number) => m.l + v * (W - m.l - m.r);
  const y = (v: number) => m.t + (1 - (v - lo) / (hi - lo)) * (H - m.t - m.b);
  const d = prog.map((p, i) => `${i ? "L" : "M"}${x(p.x).toFixed(1)},${y(p.accuracy).toFixed(1)}`).join("");
  const area = prog.length ? `${d}L${x(prog[prog.length - 1]!.x)},${H - m.b}L${x(prog[0]!.x)},${H - m.b}Z` : "";
  const ticks: number[] = [];
  for (let v = lo; v <= hi + 1e-9; v += hi - lo > 0.3 ? 0.1 : 0.05) ticks.push(Math.round(v * 100) / 100);
  const first = prog[0], last = prog[prog.length - 1];
  return (
    <div ref={ref} className="pchart">
      {prog.length > 1 && (
        <svg width={W} height={H}>
          <defs>
            <linearGradient id="p-area" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="var(--pink)" stopOpacity="0.22" />
              <stop offset="1" stopColor="var(--pink)" stopOpacity="0" />
            </linearGradient>
          </defs>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={m.l} x2={W - m.r} y1={y(t)} y2={y(t)} className="grid" />
              <text x={m.l - 8} y={y(t) + 4} textAnchor="end" className="tick">
                {Math.round(t * 100)}%
              </text>
            </g>
          ))}
          {base && base.accuracy >= lo && base.accuracy <= hi && (
            <g>
              <line x1={m.l} x2={W - m.r} y1={y(base.accuracy)} y2={y(base.accuracy)} className="baseline-line" />
              <text x={m.l + 8} y={y(base.accuracy) - 7} className="baseline-lbl">
                {base.label} · {pct(base.accuracy)}
              </text>
            </g>
          )}
          <motion.path d={area} fill="url(#p-area)" initial={{ opacity: 0 }} animate={{ opacity: props.seen ? 1 : 0 }} transition={{ duration: 1.2, delay: 0.6 }} />
          <motion.path
            d={d}
            className="pchart__line"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: props.seen ? 1 : 0 }}
            transition={{ duration: 1.6, ease: [0.3, 0.7, 0.2, 1] }}
          />
          {prog.map((p, i) => (
            <motion.circle
              key={i}
              cx={x(p.x)}
              cy={y(p.accuracy)}
              r={3}
              className="pchart__pt"
              initial={{ opacity: 0 }}
              animate={{ opacity: props.seen ? 1 : 0 }}
              transition={{ delay: 0.15 * i + 0.2 }}
            >
              <title>
                {Math.round(p.x * 100)}% heard: {pct(p.accuracy, 1)} accurate, Brier {p.brier.toFixed(3)}
              </title>
            </motion.circle>
          ))}
          {first && (
            <text x={x(first.x) + 6} y={y(first.accuracy) + (first.accuracy > (last?.accuracy ?? 0) ? -10 : 18)} className="pchart__end">
              {pct(first.accuracy)}
            </text>
          )}
          {last && (
            <text x={x(last.x) - 6} y={y(last.accuracy) - 12} textAnchor="end" className="pchart__end pchart__end--pink">
              {pct(last.accuracy)}
            </text>
          )}
          <text x={m.l} y={H - 12} className="axis-lbl">
            Facts only
          </text>
          {W > 460 && (
            <text x={(m.l + W - m.r) / 2} y={H - 12} textAnchor="middle" className="axis-lbl">
              share of argument heard →
            </text>
          )}
          <text x={W - m.r} y={H - 12} textAnchor="end" className="axis-lbl">
            Full argument
          </text>
        </svg>
      )}
    </div>
  );
}

function ByTerm(props: { s: CountrySummary }) {
  const t = props.s.byTerm.filter((r) => r.n >= 5);
  const ct = new Set(props.s.clean?.terms ?? []);
  const [ref, seen] = useInView<HTMLDivElement>();
  const lo = Math.min(0.4, Math.floor(Math.min(...t.map((r) => Math.min(r.accuracy, r.baseline))) * 10) / 10);
  const f = (v: number) => clamp((v - lo) / (1 - lo), 0, 1) * 100;
  return (
    <div className="byterm" ref={ref}>
      <div className="panel__lbl">
        <span>
          By {props.s.country === "us" ? "term" : "year"}
          {ct.size ? <span className="byterm__cleanlbl"> · shaded = beyond Jev’s memory</span> : null}
        </span>
        <span className="legend"><i className="lg-jev" /> Jev <i className="lg-base" /> always-{props.s.sideNames.petitioner.toLowerCase()}</span>
      </div>
      <div className="byterm__cols">
        {t.map((r, i) => (
          <div className={`byterm__col ${ct.has(r.term) ? "byterm__col--clean" : ""}`} key={r.term} title={`${r.term}: Jev ${pct(r.accuracy)} vs baseline ${pct(r.baseline)} (n=${r.n})`}>
            <div className="byterm__plot">
              <span className="byterm__base" style={{ bottom: `${f(r.baseline)}%` }} />
              <span
                className={`byterm__jev ${r.accuracy >= r.baseline ? "" : "under"}`}
                style={{ bottom: seen ? `${f(r.accuracy)}%` : `${f(r.baseline)}%`, transitionDelay: `${i * 50}ms` }}
              />
              <span className="byterm__stem" style={{ bottom: `${f(Math.min(r.accuracy, r.baseline))}%`, height: `${Math.abs(f(r.accuracy) - f(r.baseline))}%`, opacity: seen ? 1 : 0 }} />
            </div>
            <div className="byterm__lbl">{props.s.country === "us" ? `’${String(r.term).slice(2)}` : r.term}</div>
            <div className="byterm__n">{pct(r.accuracy)}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
