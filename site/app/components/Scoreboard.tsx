import { useState, type ReactNode } from "react";
import { motion } from "motion/react";
import { alwaysBaseline, isJevVariant, type CountrySummary } from "../lib/data";
import { clamp, pct, useInView, useMedia, useSize } from "../lib/util";
import { CountryToggle, FOLIO, SectionHead, Segmented } from "./ui";
import { baselineLabel, subsetLabel, termsPhrase, yearDecided } from "../lib/copy";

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
        { label: "Jev, after the argument", accuracy: clean!.accuracy, brier: clean!.brier, kind: "jev" },
        { label: `Always pick the ${pet}`, accuracy: clean!.baseline, kind: "base" },
        { label: "Jev, facts only", accuracy: clean!.prior, kind: "variant" },
        { label: "Jev, case name only", accuracy: clean!.memo, kind: "variant" },
      ]
    : [
        { label: "Jev, after the argument", accuracy: s.accuracy, brier: s.brier, kind: "jev" },
        ...[...s.baselines]
          .sort((a, b) => b.accuracy - a.accuracy)
          .map((b) => ({ ...b, label: baselineLabel(b.label, s), kind: (isJevVariant(b.label) ? "variant" : "base") as Row["kind"] })),
      ];
  const jevAcc = rows[0]!.accuracy;
  const baseAcc = useClean ? clean!.baseline : always?.accuracy;
  const gap = baseAcc != null ? jevAcc - baseAcc : 0;
  const both = s.subsets?.find((x) => /both/i.test(x.label));
  const lo = Math.min(0.4, Math.floor((Math.min(...rows.map((r) => r.accuracy)) - 0.05) * 10) / 10);
  const [ref, seen] = useInView<HTMLDivElement>();
  const n = useClean ? clean!.n : s.n;

  const cleanTerms = clean ? s.byTerm.filter((t) => t.n >= 5 && clean.terms.includes(t.term)).map((t) => t.term) : [];
  const since = s.byTerm.filter((t) => t.n >= 5)[0]?.term;
  let title: ReactNode;
  if (s.subsets?.length && gap <= 0.02 && both && both.accuracy > both.baseline) {
    title = "In India, Jev did no better than the obvious guess until it had both sides' arguments";
  } else if (gap > 0.005) {
    title = <>Jev beat the obvious guess by {Math.round(gap * 100)} points</>;
  } else title = "Jev against the obvious guess";

  return (
    <section className="section" id="scoreboard">
      <div className="wrap">
        <SectionHead
          folio={FOLIO.scoreboard!}
          kicker={`The Scoreboard · ${s.name}`}
          title={title}
          dek={
            useClean ? (
              <>
                These are the {clean!.n} cases from the Court's {termsPhrase(cleanTerms)}. Given only a case's name, Jev can't say who won, so
                it isn't recalling answers. The {pet} wins about {Math.abs(clean!.baseline - 2 / 3) < 0.04 ? "two out of three cases" : `${pct(clean!.baseline)} of cases`}, so always
                picking the {pet} scores {pct(clean!.baseline)}. That is the number to beat.
              </>
            ) : clean ? (
              <>
                Every U.S. case we ran{since ? `, from the ${since} term on` : ""}. Jev remembers some of the older ones, so read this as a best case.
              </>
            ) : (
              <>
                {s.n} judgments. The {pet} won {pct(always?.accuracy ?? 0)} of them, so always picking the {pet} scores {pct(always?.accuracy ?? 0)}.
                Overall Jev scored {pct(s.accuracy)}.
              </>
            )
          }
          right={<CountryToggle value={props.country} onChange={props.setCountry} available={props.available} />}
        />
        {clean && (
          <Segmented
            label="Which cases"
            className="seg--scope"
            value={scope}
            onChange={setScope}
            options={[
              { value: "clean", label: `Recent cases · ${clean.n}` },
              { value: "all", label: `All cases · ${s.n}` },
            ]}
          />
        )}
        <div className="score-grid" ref={ref}>
          <div className="panel">
            <div className="panel__lbl">
              <span>Share of cases called right</span>
              <span>{n} cases</span>
            </div>
            <div className="bars">
              {rows.map((r, i) => {
                const w = clamp((r.accuracy - lo) / (1 - lo), 0, 1);
                return (
                  <div className={`bar bar--${r.kind}`} key={r.label}>
                    <div className="bar__label">
                      <span>{r.label}</span>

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
                    50%
                  </span>
                )}
                <span>100%</span>
              </div>
            </div>
            {s.country === "us" && (
              <p className="context">
                Other studies, different cases: a 2017 statistical model (Katz, Bommarito and Blackman) got about 70%. A 2004 panel of
                legal experts (Ruger et al.) got about 59%.
              </p>
            )}
          </div>
          {s.subsets?.length ? (
            <div className="panel">
              <div className="panel__lbl">By what the record contained</div>
              <Subsets s={s} seen={seen} />
            </div>
          ) : (
            <div className="panel">
              <div className="panel__lbl">
                <span>Accuracy rises as Jev reads more of the argument</span>
                {clean && <span>all cases</span>}
              </div>
              <ProgressChart s={s} seen={seen} />
              <AucStrip before={useClean ? clean!.aucPrior : s.aucPrior} after={useClean ? clean!.auc : s.auc} seen={seen} />
            </div>
          )}
        </div>
        {s.subsets?.length ? (
          <div className="panel panel--mt">
            <div className="panel__lbl">Accuracy as Jev reads more of the record</div>
            <ProgressChart s={s} seen={seen} />
            <AucStrip before={s.aucPrior} after={s.auc} seen={seen} />
          </div>
        ) : null}
        {s.byTerm.filter((t) => t.n >= 5).length > 1 && <ByTerm s={s} />}
      </div>
    </section>
  );
}

/** Ranking quality before vs after argument (ROC AUC; 0.5 = coin flip). */
function AucStrip(props: { before?: number; after?: number; seen: boolean }) {
  const { before, after } = props;
  if (before == null || after == null) return null;
  const f = (v: number) => clamp((v - 0.5) / 0.5, 0, 1) * 100;
  const near = before < 0.65;
  return (
    <div className="auc">
      <p className="auc__text">
        {near ? "Before the argument, Jev can barely tell winners from losers" : "Before the argument, Jev ranks cases fairly well"} (AUC{" "}
        {before.toFixed(2)}, where 0.5 is guessing). After it: <span className="pink">{after.toFixed(2)}</span>.
      </p>
      <div className="auc__track">
        <span className="auc__span" style={{ left: `${f(before)}%`, width: props.seen ? `${f(after) - f(before)}%` : 0 }} />
        <span className="auc__before" style={{ left: `${f(before)}%` }} />
        <span className="auc__after" style={{ left: props.seen ? `${f(after)}%` : `${f(before)}%` }} />
      </div>
      <div className="auc__axis">
        <span>0.5 guessing</span>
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
              <span className="subset__label">{subsetLabel(x.label)}</span>
              <span className="subset__n">{x.n} cases</span>
            </div>
            <div className="subset__track">
              <span className="subset__span" style={{ left: `${f(Math.min(x.accuracy, x.baseline))}%`, width: props.seen ? `${Math.abs(f(x.accuracy) - f(x.baseline))}%` : 0, transitionDelay: `${i * 120 + 300}ms` }} />
              <span className="subset__base" style={{ left: `${f(x.baseline)}%` }} title={`always ${app}: ${pct(x.baseline)}`} />
              <span className="subset__jev" style={{ left: props.seen ? `${f(x.accuracy)}%` : `${f(x.baseline)}%`, transitionDelay: `${i * 120}ms` }} />
            </div>
            <div className="subset__vals">
              <span className="pink">Jev {pct(x.accuracy)}</span>
              <span className="dim">Always the {app}: {pct(x.baseline)}</span>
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
          50%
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
              <stop offset="0" stopColor="var(--pink)" stopOpacity="0.12" />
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
              <text x={W - m.r - 4} y={y(base.accuracy) + 15} textAnchor="end" className="baseline-lbl">
                {baselineLabel(base.label, s)}: {pct(base.accuracy)}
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
                After {Math.round(p.x * 100)}% of the argument: {pct(p.accuracy, 1)} right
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
              Share of the argument read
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
          By year decided
          {ct.size ? <span className="byterm__cleanlbl"> · shaded: past Jev's memory</span> : null}
        </span>
        <span className="legend">
          <i className="lg-jev" /> Jev <i className="lg-base" /> Always the {props.s.sideNames.petitioner.toLowerCase()}
        </span>
      </div>
      <div className="byterm__cols">
        {t.map((r, i) => (
          <div
            className={`byterm__col ${ct.has(r.term) ? "byterm__col--clean" : ""}`}
            key={r.term}
            title={`Decided ${yearDecided(r.term, props.s.country)}: Jev ${pct(r.accuracy)}, always the petitioner ${pct(r.baseline)}, ${r.n} cases`}
          >
            <div className="byterm__plot">
              <span className="byterm__base" style={{ bottom: `${f(r.baseline)}%` }} />
              <span
                className={`byterm__jev ${r.accuracy >= r.baseline ? "" : "under"}`}
                style={{ bottom: seen ? `${f(r.accuracy)}%` : `${f(r.baseline)}%`, transitionDelay: `${i * 50}ms` }}
              />
              <span className="byterm__stem" style={{ bottom: `${f(Math.min(r.accuracy, r.baseline))}%`, height: `${Math.abs(f(r.accuracy) - f(r.baseline))}%`, opacity: seen ? 1 : 0 }} />
            </div>
            <div className="byterm__lbl">{yearDecided(r.term, props.s.country)}</div>
            <div className="byterm__n">{pct(r.accuracy)}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
