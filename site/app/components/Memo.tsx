import { motion } from "motion/react";
import { alwaysBaseline, type CountrySummary } from "../lib/data";
import { pct, useInView, useMedia, useSize } from "../lib/util";
import { SectionHead } from "./ui";

export function Memo(props: { summary: CountrySummary }) {
  const s = props.summary;
  const memo = [...(s.memo ?? [])].filter((m) => m.n >= 5).sort((a, b) => a.term - b.term);
  const clean = s.clean;
  const ct = new Set(clean?.terms ?? []);
  const byTerm = new Map(s.byTerm.map((t) => [t.term, t]));
  const terms = memo.map((m) => m.term);
  const nameOnly = s.baselines.find((b) => /name/i.test(b.label));
  const always = alwaysBaseline(s);
  const [ref, size] = useSize<HTMLDivElement>();
  const [vref, seen] = useInView<HTMLDivElement>();
  const small = useMedia("(max-width: 640px)");
  if (!memo.length) return null;

  const memoAcc = nameOnly?.accuracy ?? memo.reduce((a, m) => a + m.accuracy * m.n, 0) / Math.max(1, memo.reduce((a, m) => a + m.n, 0));
  const lift = always ? memoAcc - always.accuracy : 0;
  const oldMemo = clean
    ? (() => {
        const old = memo.filter((m) => !ct.has(m.term));
        const n = old.reduce((a, m) => a + m.n, 0);
        return n ? old.reduce((a, m) => a + m.accuracy * m.n, 0) / n : null;
      })()
    : null;
  const verdict = clean
    ? `On older terms, the case name alone gets Jev ${oldMemo != null ? pct(oldMemo) : "far past chance"}: it remembers. On ${clean.label}, name-only accuracy collapses to ${pct(clean.memo)}, no better than a coin. Yet with the full argument Jev still hits ${pct(clean.accuracy)}, against ${pct(clean.baseline)} for always picking the petitioner.`
    : lift > 0.08
      ? "The name alone gets Jev well past the baseline, so some of what it knows about these cases is probably memory. Weigh the older terms with that in mind."
      : lift > 0.02
        ? "The name alone buys Jev a little over the baseline. Maybe some memory, but not enough to explain its full-argument accuracy."
        : "Knowing only the name, Jev does about as well as always guessing the petitioner. That doesn't look like memorized outcomes.";

  const W = Math.max(280, size.w);
  const H = small ? 260 : 320;
  const m = { l: 40, r: 16, t: 20, b: 36 };
  const x = (i: number) => m.l + (terms.length <= 1 ? 0.5 : i / (terms.length - 1)) * (W - m.l - m.r);
  const vals = [...memo.map((d) => d.accuracy), ...terms.map((t) => byTerm.get(t)?.accuracy ?? 0.5)];
  const lo = Math.max(0, Math.floor((Math.min(...vals, 0.5) - 0.05) * 10) / 10);
  const byTermN = new Map(s.byTerm.map((t) => [t.term, t.n]));
  void byTermN;
  const y = (v: number) => m.t + (1 - (v - lo) / (1 - lo)) * (H - m.t - m.b);
  const path = (get: (t: number, i: number) => number | undefined) =>
    terms
      .map((t, i) => [i, get(t, i)] as const)
      .filter(([, v]) => v != null)
      .map(([i, v], k) => `${k ? "L" : "M"}${x(i).toFixed(1)},${y(v!).toFixed(1)}`)
      .join("");
  const dFull = path((t) => byTerm.get(t)?.accuracy);
  const dMemo = path((_, i) => memo[i]!.accuracy);
  const dBase = path((t) => byTerm.get(t)?.baseline);
  const ticks: number[] = [];
  for (let v = lo; v <= 1.0001; v += 0.1) ticks.push(Math.round(v * 10) / 10);

  return (
    <section className="section" id="memory">
      <div className="wrap">
        <SectionHead
          n="06"
          kicker="Did Jev just remember?"
          title={
            clean && clean.memo < 0.56 && clean.accuracy > clean.baseline ? (
              <>
                Jev remembers old cases. <em>It still wins the new ones.</em>
              </>
            ) : (
              <>
                The honest question: <em>is it recall, or reasoning?</em>
              </>
            )
          }
          dek="A model trained on the internet may already know how famous cases ended. So we asked Jev to predict each case from its name alone: no facts, no argument. If it had memorized outcomes, the name would be enough."
        />
        <div className="memo" ref={vref}>
          <div className="memo__chart" ref={ref}>
            <svg width={W} height={H}>
              {ticks.map((t) => (
                <g key={t}>
                  <line x1={m.l} x2={W - m.r} y1={y(t)} y2={y(t)} className="grid" />
                  <text x={m.l - 8} y={y(t) + 4} textAnchor="end" className="tick">
                    {Math.round(t * 100)}%
                  </text>
                </g>
              ))}
              {terms.map((t, i) => (
                <text key={t} x={x(i)} y={H - 12} textAnchor="middle" className="tick">
                  {small && i % 2 ? "" : `OT${String(t).slice(2)}`}
                </text>
              ))}
              {ct.size > 0 &&
                (() => {
                  const idx = terms.map((t, i) => (ct.has(t) ? i : -1)).filter((i) => i >= 0);
                  if (!idx.length) return null;
                  const step = terms.length > 1 ? x(1) - x(0) : 40;
                  const x0 = x(idx[0]!) - step / 2;
                  const x1 = Math.min(W - m.r + 6, x(idx[idx.length - 1]!) + step / 2);
                  return (
                    <g>
                      <rect x={x0} y={m.t} width={x1 - x0} height={H - m.t - m.b} className="memo__clean" />
                      {x1 - x0 > 130 ? (
                        <text x={x0 + 8} y={m.t + 16} className="memo__cleanlbl">
                          Beyond its memory
                        </text>
                      ) : (
                        <text x={x0 + 5} y={m.t + 14} className="memo__cleanlbl">
                          <tspan x={x0 + 5}>Beyond</tspan>
                          <tspan x={x0 + 5} dy={12}>memory</tspan>
                        </text>
                      )}
                    </g>
                  );
                })()}
              <line x1={m.l} x2={W - m.r} y1={y(0.5)} y2={y(0.5)} className="memo__chance" />
              {(() => {
                // find a spot along the 50% line that no series passes through
                const series = [
                  terms.map((t) => byTerm.get(t)?.accuracy),
                  memo.map((d) => d.accuracy),
                  terms.map((t) => byTerm.get(t)?.baseline),
                ];
                const at = (vals: (number | undefined)[], px: number) => {
                  const f = terms.length <= 1 ? 0 : ((px - m.l) / (W - m.l - m.r)) * (terms.length - 1);
                  const i = Math.max(0, Math.min(terms.length - 1, Math.floor(f)));
                  const a = vals[i], b = vals[Math.min(terms.length - 1, i + 1)];
                  if (a == null || b == null) return undefined;
                  return y(a + (b - a) * (f - i));
                };
                const lw = 52;
                const cands: [number, number][] = [];
                for (const px of [m.l + 4, m.l + (W - m.l - m.r) * 0.25, m.l + (W - m.l - m.r) * 0.5]) {
                  cands.push([px, y(0.5) + 14], [px, y(0.5) - 5]);
                }
                const clear = (px: number, py: number) =>
                  series.every((vals) =>
                    [px, px + lw / 2, px + lw].every((q) => {
                      const v = at(vals, q);
                      return v == null || v < py - 14 || v > py + 5;
                    }),
                  );
                const [lx, ly] = cands.find(([px, py]) => clear(px, py)) ?? cands[0]!;
                return (
                  <text x={lx} y={ly} className="tick">
                    coin flip
                  </text>
                );
              })()}
              <path d={dBase} className="memo__base" />
              <motion.path d={dMemo} className="memo__memo" initial={{ pathLength: 0 }} animate={{ pathLength: seen ? 1 : 0 }} transition={{ duration: 1.4 }} />
              <motion.path d={dFull} className="memo__full" initial={{ pathLength: 0 }} animate={{ pathLength: seen ? 1 : 0 }} transition={{ duration: 1.4, delay: 0.3 }} />
              {terms.map((t, i) => {
                const f = byTerm.get(t)?.accuracy;
                return (
                  <g key={t}>
                    <circle cx={x(i)} cy={y(memo[i]!.accuracy)} r={4.5} className="memo__memopt">
                      <title>
                        OT{t} name-only: {pct(memo[i]!.accuracy)} (n={memo[i]!.n})
                      </title>
                    </circle>
                    {f != null && (
                      <circle cx={x(i)} cy={y(f)} r={4.5} className="memo__fullpt">
                        <title>
                          OT{t} full argument: {pct(f)}
                        </title>
                      </circle>
                    )}
                  </g>
                );
              })}
            </svg>
            <div className="legend legend--block">
              <span>
                <i className="lg-jev" /> Full argument
              </span>
              <span>
                <i className="lg-hollow" /> Name only
              </span>
              <span>
                <i className="lg-dash" /> Always petitioner
              </span>
            </div>
          </div>
          <div className="memo__side">
            {clean && <div className="memo__scope">{clean.label} · n = {clean.n} · cases beyond Jev’s memory</div>}
            <div className="memo__nums">
              <div>
                <div className="mini-stats__n pink">{pct(clean ? clean.accuracy : s.accuracy)}</div>
                <div className="mini-stats__l">full argument</div>
              </div>
              <div>
                <div className="mini-stats__n">{pct(clean ? clean.memo : memoAcc)}</div>
                <div className="mini-stats__l">name only</div>
              </div>
              {(clean || always) && (
                <div>
                  <div className="mini-stats__n dim">{pct(clean ? clean.baseline : always!.accuracy)}</div>
                  <div className="mini-stats__l">always petitioner</div>
                </div>
              )}
            </div>
            <p className="memo__verdict">{verdict}</p>
            <p className="memo__note">
              The cleanest test is a case Jev can’t have seen decided. That’s why the predictions below are sealed and
              timestamped <em>before</em> the Court rules.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
