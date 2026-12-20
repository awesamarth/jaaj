import { useState } from "react";
import { motion } from "motion/react";
import { pct, useInView, useSize } from "../lib/util";
import type { CountryProps } from "./Scoreboard";
import { CountryToggle, SectionHead } from "./ui";

export function Calibration(props: CountryProps) {
  const s = props.summary;
  const bins = s.calibration.filter((b) => b.n > 0);
  const total = bins.reduce((a, b) => a + b.n, 0) || 1;
  const ece = bins.reduce((a, b) => a + (b.n / total) * Math.abs(b.meanPred - b.fracPos), 0);
  // callout: a confident bin with decent support, prefer ~80%
  const callout =
    [...bins].filter((b) => b.n >= 3 && b.meanPred >= 0.6).sort((a, b) => Math.abs(a.meanPred - 0.8) - Math.abs(b.meanPred - 0.8))[0] ??
    [...bins].sort((a, b) => b.n - a.n)[0];
  const pet = s.sideNames.petitioner.toLowerCase();
  // systematic bias: + means the petitioner wins more often than Jev says
  const bias = bins.reduce((a, b) => a + (b.n / total) * (b.fracPos - b.meanPred), 0);
  const hiBin = [...bins].filter((b) => b.meanPred > 0.7 && b.n >= 10).sort((a, b) => Math.abs(a.meanPred - 0.85) - Math.abs(b.meanPred - 0.85))[0];
  const base = s.baselines.find((b) => /always/i.test(b.label))?.accuracy;
  const rate = base == null ? "" : Math.abs(base - 2 / 3) < 0.05 ? "about two in three" : pct(base);
  const appeals = s.country === "in" ? "appeals" : "cases";
  let note: string | null = null;
  if (bias > 0.08) {
    const court = s.country === "in" ? "India’s Supreme Court" : "the Court";
    const verb = s.country === "in" ? "allows" : "rules for the petitioner in";
    note = `Jev ranks ${s.country === "in" ? "Indian " : ""}cases well${s.auc != null ? ` (AUC ${s.auc.toFixed(2)})` : ""} but is systematically too pessimistic about ${pet}s: it doesn’t know ${court} ${verb} ${rate ? `${rate} ${appeals}` : "most cases"}.`;
  } else if (bias < -0.08) {
    note = `Jev is systematically too optimistic about ${pet}s.`;
  } else if (hiBin && hiBin.fracPos - hiBin.meanPred > 0.02) {
    note = `Well calibrated, if anything slightly cautious: when Jev says ${Math.round(hiBin.meanPred * 100)}%, it happens ${Math.round(hiBin.fracPos * 100)}% of the time.`;
  } else if (hiBin) {
    note = `Well calibrated: when Jev says ${Math.round(hiBin.meanPred * 100)}%, it happens ${Math.round(hiBin.fracPos * 100)}% of the time.`;
  }
  const [hover, setHover] = useState<number | null>(null);
  const [ref, size] = useSize<HTMLDivElement>();
  const [vref, seen] = useInView<HTMLDivElement>();

  const W = Math.min(560, Math.max(260, size.w));
  const H = W + 104;
  const m = { l: 44, r: 14, t: 14, b: 40 };
  const side = W - m.l - m.r;
  const x = (v: number) => m.l + v * side;
  const y = (v: number) => m.t + (1 - v) * side;
  const maxN = Math.max(1, ...bins.map((b) => b.n));
  const r = (n: number) => 4 + Math.sqrt(n / maxN) * 13;
  const histTop = m.t + side + 66;
  const histH = 34;
  const line = bins.map((b, i) => `${i ? "L" : "M"}${x(b.meanPred).toFixed(1)},${y(b.fracPos).toFixed(1)}`).join("");
  const hb = hover != null ? s.calibration[hover] : null;

  return (
    <section className="section" id="calibration">
      <div className="wrap">
        <SectionHead
          n="03"
          kicker={`Calibration · ${s.name}`}
          title={
            callout ? (
              <>
                When Jev says <span className="pink">{Math.round(callout.meanPred * 100)}%</span>, how often is it right?
              </>
            ) : (
              "Does Jev mean what it says?"
            )
          }
          dek={`A calibrated forecaster’s 70% calls come true 70% of the time. Each dot groups Jev’s final predictions by the probability it gave the ${pet}; its height is how often the ${pet} actually won. Dots on the diagonal = honest confidence.`}
          right={<CountryToggle value={props.country} onChange={props.setCountry} available={props.available} />}
        />
        <div className="calib" ref={vref}>
          <div className="calib__chart" ref={ref}>
            <svg width={W} height={H} onMouseLeave={() => setHover(null)}>
              {[0, 0.25, 0.5, 0.75, 1].map((t) => (
                <g key={t}>
                  <line x1={x(t)} x2={x(t)} y1={y(0)} y2={y(1)} className="grid" />
                  <line x1={x(0)} x2={x(1)} y1={y(t)} y2={y(t)} className="grid" />
                  <text x={x(t)} y={y(0) + 18} textAnchor="middle" className="tick">
                    {Math.round(t * 100)}%
                  </text>
                  <text x={x(0) - 8} y={y(t) + 4} textAnchor="end" className="tick">
                    {Math.round(t * 100)}%
                  </text>
                </g>
              ))}
              <line x1={x(0)} y1={y(0)} x2={x(1)} y2={y(1)} className="diag" />
              {(() => {
                // place the diagonal's label where it's farthest from any dot / the curve
                const pts = bins.map((b) => [x(b.meanPred), y(b.fracPos), r(b.n)] as const);
                let best = { cx: x(0.62), cy: y(0.62) - 10, score: -1 };
                for (const t of [0.22, 0.3, 0.38, 0.46, 0.54, 0.62, 0.7, 0.78]) {
                  for (const sgn of [-1, 1]) {
                    const off = 11 * sgn; // perpendicular offset (px)
                    const cx = x(t) + off * Math.SQRT1_2;
                    const cy = y(t) + off * Math.SQRT1_2;
                    // label spans ~±62px along the diagonal
                    let score = Infinity;
                    for (let k = -62; k <= 62; k += 12) {
                      const lx = cx + k * Math.SQRT1_2, ly = cy - k * Math.SQRT1_2;
                      for (const [px, py, pr] of pts) score = Math.min(score, Math.hypot(px - lx, py - ly) - pr);
                      for (let i = 1; i < pts.length; i++) {
                        const [ax, ay] = pts[i - 1]!, [bx, by] = pts[i]!;
                        const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy || 1;
                        const u = Math.max(0, Math.min(1, ((lx - ax) * dx + (ly - ay) * dy) / L));
                        score = Math.min(score, Math.hypot(ax + u * dx - lx, ay + u * dy - ly));
                      }
                    }
                    if (score > best.score) best = { cx, cy: cy + (sgn < 0 ? 0 : 4), score };
                  }
                }
                return (
                  <text x={best.cx} y={best.cy} className="diag-lbl" transform={`rotate(-45 ${best.cx} ${best.cy})`} textAnchor="middle">
                    perfectly calibrated
                  </text>
                );
              })()}
              <text x={x(0.02)} y={y(0.97)} className="corner-lbl">
                {s.sideNames.petitioner} actually won ↑
              </text>
              <text x={x(1)} y={y(0) + 36} textAnchor="end" className="corner-lbl">
                Jev’s P({pet} wins) →
              </text>

              {/* error whiskers from diagonal */}
              {bins.map((b) => (
                <motion.line
                  key={`w${b.lo}`}
                  x1={x(b.meanPred)}
                  x2={x(b.meanPred)}
                  y1={y(b.meanPred)}
                  y2={y(b.fracPos)}
                  className="calib__gap"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: seen ? 1 : 0 }}
                  transition={{ delay: 1.3 }}
                />
              ))}
              <motion.path
                d={line}
                className="calib__line"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: seen ? 1 : 0 }}
                transition={{ duration: 1.4, ease: "easeOut" }}
              />
              {s.calibration.map((b, i) =>
                b.n > 0 ? (
                  <motion.circle
                    key={b.lo}
                    cx={x(b.meanPred)}
                    cy={y(b.fracPos)}
                    r={r(b.n)}
                    className={`calib__dot ${hover === i ? "on" : ""}`}
                    initial={{ scale: 0 }}
                    animate={{ scale: seen ? 1 : 0 }}
                    transition={{ delay: 0.25 + i * 0.08, type: "spring", stiffness: 260, damping: 18 }}
                    style={{ transformOrigin: `${x(b.meanPred)}px ${y(b.fracPos)}px`, transformBox: "view-box" }}
                    onMouseEnter={() => setHover(i)}
                    onClick={() => setHover(i)}
                  />
                ) : null,
              )}

              {/* counts histogram */}
              <text x={x(0) - 8} y={histTop + histH} textAnchor="end" className="tick">
                n
              </text>
              {s.calibration.map((b, i) => {
                const h = (b.n / maxN) * histH;
                const bw = side / s.calibration.length;
                return (
                  <g key={`h${b.lo}`} onMouseEnter={() => setHover(i)}>
                    <rect x={x(b.lo) + 1.5} y={histTop + histH - h} width={bw - 3} height={Math.max(h, b.n ? 1 : 0)} className={`calib__hist ${hover === i ? "on" : ""}`} />
                    {b.n > 0 && (
                      <text x={x(b.lo) + bw / 2} y={histTop + histH - h - 4} textAnchor="middle" className="calib__hn">
                        {b.n}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>
          <div className="calib__side">
            {callout && (
              <div className="callout">
                <div className="callout__lbl">The receipt</div>
                <p className="callout__big">
                  In the {callout.n} cases where Jev gave the {pet} {pct(callout.lo)}–{pct(callout.hi)}, the {pet} won{" "}
                  <span className="pink">{pct(callout.fracPos)}</span> of the time.
                </p>
              </div>
            )}
            {note && <p className={`calib__note ${Math.abs(bias) > 0.08 ? "calib__note--warn" : ""}`}>{note}</p>}
            <div className="mini-stats">
              <div>
                <div className="mini-stats__n">{(ece * 100).toFixed(1)}</div>
                <div className="mini-stats__l">pts avg. calibration gap</div>
              </div>
              <div>
                <div className="mini-stats__n">{s.brier.toFixed(3)}</div>
                <div className="mini-stats__l">Brier (0.250 = coin flip)</div>
              </div>
              <div>
                <div className="mini-stats__n">{s.logLoss.toFixed(3)}</div>
                <div className="mini-stats__l">log loss (0.693 = coin flip)</div>
              </div>
            </div>
            <div className="calib__hover">
              {hb ? (
                <>
                  <span className="mono">
                    Jev said {pct(hb.lo)}–{pct(hb.hi)}
                  </span>{" "}
                  · {hb.n} cases · avg. call {pct(hb.meanPred)} · {pet} won <strong>{pct(hb.fracPos)}</strong>
                </>
              ) : (
                <span className="dim">Hover or tap a dot for the bin details.</span>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
