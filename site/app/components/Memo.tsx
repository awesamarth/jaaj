import { motion } from "motion/react";
import { alwaysBaseline, type CountrySummary } from "../lib/data";
import { pct, useInView, useMedia, useSize } from "../lib/util";
import { FOLIO, SectionHead } from "./ui";
import { yearDecided } from "../lib/copy";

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
  void lift;
  const verdict = clean
    ? `On the older cases, the name alone got Jev ${oldMemo != null ? pct(oldMemo) : "well past chance"}. On the recent ones it got ${pct(clean.memo)}. With the argument, Jev got ${pct(clean.accuracy)} of those recent cases right.`
    : null;
  const myears = s.memoByYear ?? [];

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
          folio={FOLIO.memory!}
          kicker="Memory"
          title="Did Jev already know the answers?"
          dek="Supreme Court rulings are all over the internet, and Jev learned from the internet. So for every case we also gave it only the name and asked who won. For cases decided up to 2023, the name was often enough. For cases decided in 2025 and 2026, Jev did no better than a coin flip. Those recent cases are the ones behind our headline number."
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
                  {small && i % 2 ? "" : yearDecided(t, "us")}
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
                          Past Jev's memory
                        </text>
                      ) : (
                        <text x={x0 + 6} y={m.t + 15} className="memo__cleanlbl">
                          <tspan x={x0 + 6}>Past Jev's</tspan>
                          <tspan x={x0 + 6} dy={13}>memory</tspan>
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
                    Coin flip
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
                        Decided {yearDecided(t, "us")}, name only: {pct(memo[i]!.accuracy)} of {memo[i]!.n} cases
                      </title>
                    </circle>
                    {f != null && (
                      <circle cx={x(i)} cy={y(f)} r={4.5} className="memo__fullpt">
                        <title>
                          Decided {yearDecided(t, "us")}, with the argument: {pct(f)}
                        </title>
                      </circle>
                    )}
                  </g>
                );
              })}
            </svg>
            <div className="legend legend--block">
              <span>
                <i className="lg-jev" /> With the argument
              </span>
              <span>
                <i className="lg-hollow" /> Name only
              </span>
              <span>
                <i className="lg-dash" /> Always the petitioner
              </span>
              <span className="legend__axis">Year decided</span>
            </div>
          </div>
          <div className="memo__side">
            {clean && <div className="memo__scope">Recent cases, {clean.n} of them</div>}
            <div className="memo__nums">
              <div>
                <div className="memo__n pink">{pct(clean ? clean.accuracy : s.accuracy)}</div>
                <div className="memo__l">With the argument</div>
              </div>
              <div>
                <div className="memo__n">{pct(clean ? clean.memo : memoAcc)}</div>
                <div className="memo__l">Name only</div>
              </div>
              {(clean || always) && (
                <div>
                  <div className="memo__n dim">{pct(clean ? clean.baseline : always!.accuracy)}</div>
                  <div className="memo__l">Always the petitioner</div>
                </div>
              )}
            </div>
            {verdict && <p className="memo__verdict">{verdict}</p>}
            {s.rivalsMemo && s.rivalsMemo.length > 1 && (
              <div className="sure">
                <div className="sure__head">Other AIs, name only</div>
                <p className="sure__dek">
                  We asked {s.rivalsMemo.slice(1).map((r) => r.label).join(" and ")} the same name-only question about the same {s.rivalsMemo[0]!.n} cases.
                  They already knew most of the answers, so they can't be fairly tested on these cases. The open calls further down are the fair test.
                </p>
                <table>
                  <tbody>
                    {s.rivalsMemo.map((r) => (
                      <tr key={r.model}>
                        <td className="l l--wide">{r.label}</td>
                        <td className="sure__barcol">
                          <span className={`sure__bar ${r.label === "Jev" ? "sure__bar--pink" : ""}`}>
                            <i style={{ width: seen ? `${r.accuracy * 100}%` : 0 }} />
                          </span>
                        </td>
                        <td>{pct(r.accuracy)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="caption">Share called right from the case name alone. A coin flip gets about 50%.</p>
              </div>
            )}
            {myears.length > 0 && (
              <div className="sure">
                <div className="sure__head">Sure of the answer from the name alone</div>
                <p className="sure__dek">Share of cases where Jev, given only the name, put 75% or more on the side that won.</p>
                <table>
                  <tbody>
                    {myears.map((m) => (
                      <tr key={m.year}>
                        <td className="l">{m.year}</td>
                        <td className="sure__barcol">
                          <span className="sure__bar">
                            <i style={{ width: seen ? `${(m.confident / 0.5) * 100}%` : 0 }} />
                          </span>
                        </td>
                        <td>{pct(m.confident)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="caption">By the year the ruling came out.</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
