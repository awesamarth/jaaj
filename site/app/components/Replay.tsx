import { useEffect, useMemo, useRef, useState } from "react";
import { allCases, curated, useCase, type CaseDetail, type CaseSummary, type SiteIndex } from "../lib/data";
import { clamp, fmtDate, interpAt, partyNames, pct, prefersReducedMotion, useChase, useInView, useMedia, useSize } from "../lib/util";
import { FOLIO, Glyph, SectionHead, Seat, Sparkline } from "./ui";

type Step = CaseDetail["steps"][number];

const SENIORITY = [
  "john_g_roberts_jr", "anthony_m_kennedy", "clarence_thomas", "ruth_bader_ginsburg", "stephen_g_breyer", "samuel_a_alito_jr",
  "sonia_sotomayor", "elena_kagan", "neil_gorsuch", "brett_m_kavanaugh", "amy_coney_barrett", "ketanji_brown_jackson",
];

export function Replay(props: { index: SiteIndex; caseId: string | null; onSelect: (id: string) => void; playToken: number; playFor: string | null }) {
  const { data: c, error } = useCase(props.caseId);
  const [ref, seen] = useInView<HTMLDivElement>({ margin: "0px 0px -35% 0px" });
  return (
    <section className="section replay" id="replay">
      <div className="wrap">
        <SectionHead
          folio={FOLIO.replay!}
          kicker="The Replay"
          title="Watch Jev's estimate move through an argument"
          dek="Pick a case. The pink line is Jev's estimate that the petitioner wins, updated after each part of the oral argument. The ruling appears at the end."
        />
        <Picker index={props.index} current={props.caseId} onSelect={props.onSelect} />
      </div>
      <div className="wrap" ref={ref} id="stage">
        {error ? (
          <div className="stage stage--empty">This case didn't load ({error}).</div>
        ) : c ? (
          <Stage key={c.id} c={c} autoplay={seen || props.playFor === c.id} playToken={props.playToken} armed={props.playFor === c.id} />
        ) : (
          <div className="stage stage--loading">
            <div className="boot__bar" />
          </div>
        )}
      </div>
    </section>
  );
}

// ───────────────────────── picker ─────────────────────────
function Picker(props: { index: SiteIndex; current: string | null; onSelect: (id: string) => void }) {
  const groups = useMemo(() => curated(props.index), [props.index]);
  const all = useMemo(() => allCases(props.index).filter((c) => c.truth), [props.index]);
  const [tab, setTab] = useState(groups[0]?.key ?? "");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const results = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return [];
    return all
      .filter((c) => c.title.toLowerCase().includes(s) || c.docket.toLowerCase().includes(s) || String(c.term) === s)
      .slice(0, 8);
  }, [q, all]);
  const g = groups.find((x) => x.key === tab) ?? groups[0];

  return (
    <div className="picker">
      <div className="picker__row">
        <div className="search">
          <svg width="15" height="15" viewBox="0 0 16 16" aria-hidden>
            <circle cx="7" cy="7" r="5" fill="none" stroke="currentColor" strokeWidth="1.5" />
            <path d="M11 11l4 4" stroke="currentColor" strokeWidth="1.5" />
          </svg>
          <input
            value={q}
            placeholder={`Search ${all.length} cases by name, docket or year`}
            onChange={(e) => {
              setQ(e.target.value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onBlur={() => setTimeout(() => setOpen(false), 150)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && results[0]) {
                props.onSelect(results[0].id);
                setQ("");
                setOpen(false);
                (e.target as HTMLInputElement).blur();
              }
              if (e.key === "Escape") setOpen(false);
            }}
            aria-label="Search cases"
          />
          {open && results.length > 0 && (
            <ul className="search__results">
              {results.map((r) => (
                <li key={r.id}>
                  <button
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      props.onSelect(r.id);
                      setQ("");
                      setOpen(false);
                    }}
                  >
                    <span className="search__title">{r.title}</span>
                    <span className="search__meta">
                      {r.country === "us" ? `${r.term} term` : `India, ${r.term}`} · {r.docket}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="tabs" role="tablist" aria-label="Case lists">
          {groups.map((x) => (
            <button key={x.key} role="tab" aria-selected={tab === x.key} className={tab === x.key ? "on" : ""} onClick={() => setTab(x.key)}>
              {x.label}
            </button>
          ))}
        </div>
      </div>
      {g && (
        <div className="chips" key={g.key}>
          {g.cases.map((c, i) => (
            <button
              key={c.id}
              className={`chip ${props.current === c.id ? "on" : ""}`}
              style={{ animationDelay: `${i * 30}ms` }}
              onClick={() => props.onSelect(c.id)}
              title={c.title}
            >
              <span className="chip__meta">
                {c.country === "us" ? `${c.term} term` : `India, ${c.term}`}
                {c.split ? ` · ${c.split.replace("-", "–")}` : ""}
              </span>
              <span className="chip__title">{c.title}</span>
              <Sparkline data={c.spark} w={120} h={24} strokeWidth={1.3} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ───────────────────────── stage ─────────────────────────
export type ClipLayout = "square" | "landscape" | "portrait";

export function Stage(props: { c: CaseDetail; autoplay: boolean; playToken: number; armed?: boolean; clip?: ClipLayout }) {
  const { c } = props;
  const steps = c.steps;
  const n = steps.length;
  const ps = useMemo(() => steps.map((s) => s.p), [steps]);
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [unsealed, setUnsealed] = useState(false);
  const [speed, setSpeed] = useState(1);
  const startedRef = useRef(false);
  const tokenRef = useRef(props.playToken);
  const decided = c.truth != null;

  // clip mode: brief hold on the facts, then play once through to the unsealing
  useEffect(() => {
    if (!props.clip) return;
    startedRef.current = true;
    const t = setTimeout(() => setPlaying(true), 1100);
    return () => clearTimeout(t);
  }, [props.clip]);
  useEffect(() => {
    if (props.clip) (window as unknown as { __clipState?: unknown }).__clipState = { step, n, playing, unsealed };
  }, [props.clip, step, n, playing, unsealed]);

  // autoplay when first scrolled into view, or when a new play token arrives
  useEffect(() => {
    if (props.autoplay && !startedRef.current) {
      startedRef.current = true;
      if (prefersReducedMotion()) {
        setStep(n - 1);
        return;
      }
      const t = setTimeout(() => setPlaying(true), 450);
      return () => clearTimeout(t);
    }
  }, [props.autoplay, n]);
  useEffect(() => {
    if (props.playToken !== tokenRef.current) {
      tokenRef.current = props.playToken;
      // a play request for a different case: this stage is about to be replaced, so ignore it
      if (!props.armed) return;
      startedRef.current = true;
      setStep(0);
      setUnsealed(false);
      setPlaying(true);
    }
  }, [props.playToken, props.armed]);

  // the clock
  useEffect(() => {
    if (!playing) return;
    if (step >= n - 1) {
      const t = setTimeout(() => {
        setPlaying(false);
        if (decided) setUnsealed(true);
      }, 900 / speed);
      return () => clearTimeout(t);
    }
    const dwell = props.clip
      ? clamp(21000 / Math.max(1, n - 1), 1100, 1700)
      : (1250 + Math.min(4, steps[step + 1]?.excerpt.length ?? 2) * 220) / speed;
    const t = setTimeout(() => setStep((s) => Math.min(n - 1, s + 1)), dwell);
    return () => clearTimeout(t);
  }, [playing, step, n, speed, decided, steps, props.clip]);

  const head = useChase(step, 5.5);
  const p = interpAt(ps, head);
  const cur = steps[Math.min(n - 1, Math.round(head))]!;
  const names = partyNames(c.title, c.petitioner, c.respondent);
  const petName = names.petShort;
  const respName = names.respShort;
  const lean = p >= 0.5 ? petName : respName;
  const leanP = p >= 0.5 ? p : 1 - p;

  const toggle = () => {
    if (playing) setPlaying(false);
    else {
      if (step >= n - 1) {
        setStep(0);
        setUnsealed(false);
      }
      setPlaying(true);
    }
  };
  const seek = (i: number) => {
    setPlaying(false);
    setStep(clamp(i, 0, n - 1));
    if (i < n - 1) setUnsealed(false);
  };

  // keyboard: space/arrow when stage focused
  const stageRef = useRef<HTMLDivElement>(null);

  const share = async () => {
    const url = `${location.origin}${location.pathname}#case=${encodeURIComponent(c.id)}`;
    try {
      if (navigator.share && matchMedia("(pointer: coarse)").matches) await navigator.share({ title: `Jev v. The Court: ${c.title}`, url });
      else {
        await navigator.clipboard.writeText(url);
        setCopied(true);
        setTimeout(() => setCopied(false), 1600);
      }
    } catch {
      /* user cancelled */
    }
  };
  const [copied, setCopied] = useState(false);

  const benchOrdered = useMemo(() => orderBench(c.bench), [c.bench]);
  const hasJ = useMemo(() => steps.some((st) => st.justices && Object.keys(st.justices).length > 0), [steps]);
  const jHits = c.bench.filter((b) => b.correct === true).length;
  const jKnown = c.bench.filter((b) => b.correct != null).length;
  const delta = step > 0 ? steps[step]!.p - steps[step - 1]!.p : 0;

  return (
    <div
      className={`stage ${unsealed ? "is-unsealed" : ""}`}
      ref={stageRef}
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key === " ") {
          e.preventDefault();
          toggle();
        } else if (e.key === "ArrowRight") seek(step + 1);
        else if (e.key === "ArrowLeft") seek(step - 1);
      }}
    >
      <header className="stage__head">
        <div className="stage__meta">
          {props.clip && (
            <span className="stage__brand">
              <span className="pink">Jev</span> v. The Court
            </span>
          )}
          <span>{c.country === "us" ? "Supreme Court of the United States" : c.court}</span>
          <span>No. {c.docket}</span>
          {c.argued ? <span className="hide-sm">Argued {fmtDate(c.argued, { month: "long", day: "numeric", year: "numeric" })}</span> : <span className="hide-sm">{c.term}</span>}
        </div>
        <h3 className="stage__title" title={`${c.petitioner} v. ${c.respondent}`}>
          {names.pet} <em>v.</em> {names.resp}
        </h3>
        {c.question && <p className="stage__q">{plain(c.question)}</p>}
        {!props.clip && (
          <button className="share" onClick={share} aria-label="Copy a link to this case">
            <span className="share__ghost" aria-hidden>Copy link</span>
            <span className="share__val">{copied ? "Copied" : "Copy link"}</span>
          </button>
        )}
      </header>

      <div className="stage__grid">
        <div className="stage__chartcol">
          <div className="readout">
            <div className="readout__lbl">
              <span>Jev's estimate</span>
              <span className="readout__delta">
                {step > 0 && Math.abs(delta) >= 0.005 && !unsealed ? (
                  <span key={step} className={delta > 0 ? "up" : "down"}>
                    {Math.abs(Math.round(delta * 100))} pts toward {delta > 0 ? petName : respName}
                  </span>
                ) : null}
              </span>
            </div>
            <div className="readout__row">
              <span className="readout__pct">{Math.round(leanP * 100)}%</span>
              <span className="readout__who">{lean}</span>
            </div>
          </div>
          <ReplayChart c={c} ps={ps} head={head} unsealed={unsealed} onSeek={seek} petName={petName} respName={respName} fill={!!props.clip} />
        <Controls
          steps={steps}
          step={step}
          playing={playing}
          onToggle={toggle}
          onSeek={seek}
          speed={speed}
          setSpeed={setSpeed}
          canUnseal={decided && !unsealed}
          onUnseal={() => {
            setPlaying(false);
            setStep(n - 1);
            setTimeout(() => setUnsealed(true), 500);
          }}
        />
        </div>
        <div className="stage__side">
          {unsealed && decided ? (
            <Verdict c={c} petName={petName} respName={respName} jHits={jHits} jKnown={jKnown} />
          ) : (
            <Ticker steps={steps} step={step} c={c} />
          )}
        </div>
      </div>

      {benchOrdered.length > 0 && !hasJ && (
        <div className="bench bench--plain">
          <div className="bench__lbl">
            <span>The bench</span>
            <span className="bench__legend">Indian judgments give no individual votes.</span>
          </div>
          <div className="bench__roster">
            {benchOrdered.map((b) => (
              <span key={b.id}>{b.name}</span>
            ))}
          </div>
        </div>
      )}
      {benchOrdered.length > 0 && hasJ && (
        <div className="bench">
          <div className="bench__lbl">
            <span>The bench</span>
            <span className="bench__legend">
              Fill: Jev's estimate that each justice votes for {petName}.{" "}
              <span className={unsealed ? "" : "bench__later"}>
                Dot: the actual vote, top for {petName}, bottom for {respName}.
              </span>
            </span>
          </div>
          <div className={`bench__seats ${benchOrdered.length > 5 ? "bench__seats--arc" : ""}`}>
            {benchOrdered.map((b, i) => {
              const pj = interpJ(steps, b.id, head);
              const off = benchOrdered.length > 5 ? Math.pow((i - (benchOrdered.length - 1) / 2) / ((benchOrdered.length - 1) / 2), 2) : 0;
              return (
                <div
                  className={`justice ${unsealed ? "justice--rev" : ""}`}
                  key={b.id}
                  style={{ ["--arc" as string]: off, transitionDelay: unsealed ? `${i * 90}ms` : "0ms" }}
                >
                  <Seat p={pj} vote={b.vote} revealed={unsealed} correct={b.correct} size={46} />
                  <div className="justice__name">
                    <span className="hide-sm">{b.short}</span>
                    <span className="show-sm">{b.short.slice(0, 3)}</span>
                  </div>
                  <div className="justice__p">
                    {unsealed && b.vote ? (
                      <>
                        <Glyph ok={b.correct} />
                        <span className="hide-sm">{b.vote === "petitioner" ? shortSide(petName) : shortSide(respName)}</span>
                      </>
                    ) : pj != null ? (
                      pct(pj)
                    ) : (
                      "—"
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

    </div>
  );
}

/** strip HTML tags/entities that may come through from Oyez text */
function plain(s: string) {
  return s
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&rsquo;/g, "’")
    .replace(/\s+/g, " ")
    .trim();
}

function interpJ(steps: Step[], id: string, head: number) {
  // per-step value, carrying the last known value over steps without a read
  let last: number | undefined;
  const xs = steps.map((st) => (last = st.justices?.[id] ?? last));
  const first = xs.find((v) => v != null);
  if (first == null) return undefined;
  const filled = xs.map((v) => v ?? first);
  return interpAt(filled, head);
}

function orderBench(b: CaseDetail["bench"]) {
  const rank = (id: string) => {
    const i = SENIORITY.indexOf(id);
    return i < 0 ? 99 : i;
  };
  const sorted = [...b].sort((x, y) => rank(x.id) - rank(y.id));
  if (sorted.length < 5) return sorted;
  // courtroom seating, viewer's left → right: juniors … senior, Chief, senior … juniors
  const left: typeof sorted = [];
  const right: typeof sorted = [];
  sorted.slice(1).forEach((j, i) => (i % 2 === 0 ? left : right).push(j));
  return [...left.reverse(), sorted[0]!, ...right];
}

// ───────────────────────── chart ─────────────────────────
function ReplayChart(props: {
  c: CaseDetail;
  ps: number[];
  head: number;
  unsealed: boolean;
  onSeek: (i: number) => void;
  petName: string;
  respName: string;
  fill?: boolean;
}) {
  const { c, ps, head, unsealed } = props;
  const [ref, size] = useSize<HTMLDivElement>();
  const small = useMedia("(max-width: 640px)");
  const W = Math.max(280, size.w);
  const H = props.fill && size.h > 0 ? Math.max(90, size.h) : small ? 240 : 284;
  const n = ps.length;
  const m = props.fill ? { l: 8, r: 52, t: 26, b: 30 } : { l: 8, r: small ? 46 : 64, t: 34, b: 40 };
  const x = (i: number) => m.l + (i / Math.max(1, n - 1)) * (W - m.l - m.r);
  const y = (p: number) => m.t + (1 - p) * (H - m.t - m.b);

  const pts: [number, number][] = [];
  for (let i = 0; i <= Math.floor(head); i++) pts.push([x(i), y(ps[i]!)]);
  const hp = interpAt(ps, head);
  if (head % 1 > 0.001) pts.push([x(head), y(hp)]);
  const line = pts.map(([a, b], i) => `${i ? "L" : "M"}${a.toFixed(1)},${b.toFixed(1)}`).join("");
  const area = pts.length > 1 ? `${line}L${pts[pts.length - 1]![0].toFixed(1)},${y(0.5)}L${pts[0]![0].toFixed(1)},${y(0.5)}Z` : "";
  const ghost = ps.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p).toFixed(1)}`).join("");

  // section bands
  const sections: { name: string; from: number; to: number }[] = [];
  c.steps.forEach((s, i) => {
    const last = sections[sections.length - 1];
    if (last && last.name === s.section) last.to = i;
    else sections.push({ name: s.section, from: i, to: i });
  });

  const truthP = c.truth === "petitioner" ? 1 : 0;
  const hx = x(head);
  const hy = y(hp);

  return (
    <div className="rchart" ref={ref}>
      <svg
        width={W}
        height={H}
        onClick={(e) => {
          const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
          const fx = (e.clientX - r.left - m.l) / (W - m.l - m.r);
          props.onSeek(Math.round(clamp(fx, 0, 1) * (n - 1)));
        }}
        role="img"
        aria-label={`Jev's probability that ${props.petName} wins, over the course of the argument`}
      >
        <defs>
          <linearGradient id="r-area" gradientUnits="userSpaceOnUse" x1="0" y1={y(1)} x2="0" y2={y(0)}>
            <stop offset="0" stopColor="var(--pink)" stopOpacity="0.14" />
            <stop offset="0.5" stopColor="var(--pink)" stopOpacity="0.0" />
            <stop offset="1" stopColor="var(--pink)" stopOpacity="0.14" />
          </linearGradient>
        </defs>

        {/* section bands */}
        {sections.map((s, i) => {
          const x0 = i === 0 ? m.l : (x(s.from - 1) + x(s.from)) / 2;
          const x1 = i === sections.length - 1 ? W - m.r : (x(s.to) + x(s.to + 1)) / 2;
          const full = sectionShort(s.name);
          const short = x1 - x0 >= full.length * 7.2 + 10 ? full : sectionAbbr(full);
          return (
            <g key={s.name + i}>
              {i % 2 === 1 && <rect x={x0} y={m.t} width={x1 - x0} height={H - m.t - m.b} className="rchart__band" />}
              {i > 0 && <line x1={x0} x2={x0} y1={m.t} y2={H - m.b} className="rchart__sep" />}
              <text
                x={i === 0 ? x0 : i === sections.length - 1 ? x1 : (x0 + x1) / 2}
                y={H - m.b + 26}
                textAnchor={i === 0 ? "start" : i === sections.length - 1 ? "end" : "middle"}
                className="rchart__sec"
              >
                {short}
              </text>
            </g>
          );
        })}

        {/* grid */}
        {[0.25, 0.75].map((g) => (
          <line key={g} x1={m.l} x2={W - m.r} y1={y(g)} y2={y(g)} className="rchart__grid" />
        ))}
        <line x1={m.l} x2={W - m.r} y1={y(1)} y2={y(1)} className="rchart__edge" />
        <line x1={m.l} x2={W - m.r} y1={y(0)} y2={y(0)} className="rchart__edge" />
        <line x1={m.l} x2={W - m.r} y1={y(0.5)} y2={y(0.5)} className="rchart__mid" />
        {[1, 0.75, 0.5, 0.25, 0].map((g) => (
          <text key={g} x={W - m.r + 8} y={y(g) + 4} className="rchart__tick">
            {g === 0.5 ? "50/50" : `${Math.round((g >= 0.5 ? g : 1 - g) * 100)}`}
          </text>
        ))}
        <text x={m.l + 2} y={m.t - 12} className="rchart__side">
          {props.petName} wins
        </text>
        {(() => {
          // put the respondent label where the (full) curve never passes
          const lw = (props.respName.length + 5) * 7.4 + 8;
          const band = [y(0) - 28, y(0) + 4];
          const clearAt = (x0: number) =>
            ps.every((p, i) => {
              const px = x(i);
              if (px < x0 - 10 || px > x0 + lw + 10) return true;
              const py = y(p);
              return py < band[0]! || py > band[1]!;
            });
          const opts = [m.l + 2, W - m.r - 6 - lw, (m.l + W - m.r - lw) / 2];
          const lx = opts.find(clearAt) ?? opts[0]!;
          return (
            <text x={lx} y={y(0) - 8} className="rchart__side rchart__side--resp">
              {props.respName} wins
            </text>
          );
        })()}

        {/* step ticks */}
        {ps.map((_, i) => (
          <line key={i} x1={x(i)} x2={x(i)} y1={H - m.b} y2={H - m.b + 5} className={`rchart__stick ${i <= head + 0.01 ? "on" : ""}`} />
        ))}

        {/* ghost of the full path (faint) once unsealed */}
        {unsealed && <path d={ghost} className="rchart__ghost" />}

        {/* the curve */}
        <path d={area} fill="url(#r-area)" />
        <path d={line} className="rchart__line" />
        {ps.map((p, i) =>
          i <= head + 0.01 ? <circle key={i} cx={x(i)} cy={y(p)} r={2.4} className="rchart__pt" /> : null,
        )}

        {/* playhead */}
        <line x1={hx} x2={hx} y1={m.t} y2={H - m.b} className="rchart__playhead" />
        <circle cx={hx} cy={hy} r={5.5} className="rchart__head" />

        {/* verdict line */}
        {unsealed && c.truth && (
          <g className="rchart__verdict">
            <line x1={m.l} x2={W - m.r} y1={y(truthP)} y2={y(truthP)} className="rchart__truth" />
            <rect x={W - m.r - 8} y={y(truthP) - 5} width={10} height={10} className="rchart__truthcap" transform={`rotate(45 ${W - m.r - 3} ${y(truthP)})`} />
          </g>
        )}
      </svg>
      {unsealed && c.truth && <Stamp />}
    </div>
  );
}

function sectionShort(s: string) {
  const t0 = s.toLowerCase().trim();
  const re = /^re-?argument/.test(t0);
  const t = t0.replace(/^re-?argument\s*[·:-]?\s*/, "");
  let x: string;
  if (t.startsWith("facts") || t.startsWith("before")) x = "FACTS";
  else if (t.includes("rebuttal")) x = "REBUTTAL";
  else if (t.includes("amicus") || t.includes("united states")) x = "AMICUS";
  else if (t.startsWith("petitioner") || t.startsWith("appellant")) x = t.startsWith("appellant") ? "APPELLANT" : "PETITIONER";
  else if (t.startsWith("respondent")) x = "RESPONDENT";
  else if (t.startsWith("background")) x = "BACKGROUND";
  else if (t.startsWith("analysis") || t.startsWith("discussion")) x = "ANALYSIS";
  else x = t.toUpperCase().slice(0, 12);
  return re ? `RE: ${x}` : x;
}

function sectionAbbr(s: string) {
  const re = s.startsWith("RE: ");
  const b = s.replace(/^RE: /, "");
  const m: Record<string, string> = {
    FACTS: "F", PETITIONER: "PET", RESPONDENT: "RESP", REBUTTAL: "REB", APPELLANT: "APP", AMICUS: "AMI", BACKGROUND: "BKGD", ANALYSIS: "ANL",
  };
  const a = m[b] ?? b.slice(0, 3);
  return re ? `R·${a}` : a;
}

function Stamp() {
  const [phase, setPhase] = useState<"in" | "rest">("in");
  useEffect(() => {
    const t = setTimeout(() => setPhase("rest"), 2100);
    return () => clearTimeout(t);
  }, []);
  return (
    <div className={`stamp stamp--${phase}`} aria-hidden>
      <div className="stamp__inner">
        <span className="stamp__small">The ruling</span>
        <span className="stamp__big">Unsealed</span>
      </div>
    </div>
  );
}

// ───────────────────────── ticker ─────────────────────────
function Ticker(props: { steps: Step[]; step: number; c: CaseDetail }) {
  const { steps, step, c } = props;
  const boxRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = boxRef.current;
    const instant = prefersReducedMotion() || document.documentElement.classList.contains("clipmode");
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: instant ? "auto" : "smooth" });
  }, [step]);
  const s = steps[step]!;
  const shown = steps.slice(Math.max(0, step - 3), step + 1);
  const names = partyNames(c.title, c.petitioner, c.respondent);
  return (
    <div className="ticker">
      <div className="ticker__head">
        <span className="ticker__live">{c.country === "us" ? "Transcript" : "The record"}</span>
        <span className="ticker__sec">{step === 0 ? "Facts" : sectionName(s.section)}</span>
        <span className="ticker__count">{step === 0 ? "Before the argument" : `Part ${step} of ${steps.length - 1}`}</span>
      </div>
      <div className="ticker__body" ref={boxRef}>
        {step === 0 && (
          <div className="ticker__facts">
            <div className="ticker__factlbl">So far Jev has only the facts</div>
            <p>{plain(c.facts)}</p>
          </div>
        )}
        {shown.map((st) => (
          <div key={st.idx} className={`ticker__chunk ${st.idx === step ? "cur" : "old"}`}>
            {st.idx > 0 && (
              <div className="ticker__divider">
                <span>
                  Part {st.idx} · {sectionName(st.section)}
                </span>
                <span className="ticker__p">
                  Jev: {pct(st.p >= 0.5 ? st.p : 1 - st.p)} {st.p >= 0.5 ? names.petShort : names.respShort}
                </span>
              </div>
            )}
            {st.excerpt.map((l, k) => (
              <div key={k} className={`line line--${l.role} ${l.side ? `line--${l.side}` : ""}`} style={{ animationDelay: `${k * 160}ms` }}>
                <div className="line__who">
                  <span className="line__name">{speakerName(l.speaker, l.role)}</span>
                  {l.role === "advocate" && l.side === "petitioner" && <span className="tag">for {names.petShort}</span>}
                  {l.role === "advocate" && l.side === "respondent" && <span className="tag">for {names.respShort}</span>}
                  {l.role === "advocate" && l.side === "amicus" && <span className="tag">amicus</span>}
                </div>
                <div className="line__text">{l.text}</div>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

function speakerName(s: string, role: string) {
  if (role !== "justice") return s;
  const known: Record<string, string> = {
    "John G. Roberts, Jr.": "Chief Justice Roberts",
    "Samuel A. Alito, Jr.": "Justice Alito",
  };
  if (known[s]) return known[s]!;
  if (/^(Justice|Chief Justice)/.test(s)) return s;
  const last = s.replace(/,?\s+Jr\.?$/, "").split(/\s+/).pop();
  return `Justice ${last}`;
}

// ───────────────────────── verdict ─────────────────────────
function Verdict(props: { c: CaseDetail; petName: string; respName: string; jHits: number; jKnown: number }) {
  const { c, petName, respName } = props;
  const winner = c.truth === "petitioner" ? petName : respName;
  const jevSide = c.pFinal >= 0.5 ? petName : respName;
  const jevP = c.pFinal >= 0.5 ? c.pFinal : 1 - c.pFinal;
  const ok = c.correct;
  return (
    <div className="verdict">
      <div className="verdict__row">
        <div className="verdict__lbl">The Court ruled for</div>
        <div className="verdict__who">{winner}</div>
        <div className="verdict__sub">
          {[c.disposition && cap(c.disposition), c.split?.replace("-", "–"), c.decidedAt && fmtDate(c.decidedAt)].filter(Boolean).join(" · ")}
        </div>
      </div>
      <div className="verdict__row verdict__row--jev">
        <div className="verdict__lbl">Jev's final call</div>
        <div className="verdict__who pink">
          {Math.round(jevP * 100)}% <span className="verdict__on">{jevSide}</span>
        </div>
        <div className="verdict__sub">
          Before the argument: {pct(c.pPrior >= 0.5 ? c.pPrior : 1 - c.pPrior)} {c.pPrior >= 0.5 ? petName : respName}.
          {c.flips > 0 ? ` Switched sides ${c.flips} ${c.flips === 1 ? "time" : "times"} during the argument.` : ""}
        </div>
      </div>
      <div className={`verdict__call ${ok ? "ok" : "no"}`}>
        <Glyph ok={ok} />
        <span>{ok ? "Called it." : "Missed."}</span>
        {props.jKnown > 0 && (
          <span className="verdict__j">
            {props.jHits} of {props.jKnown} justices called right
          </span>
        )}
      </div>
      {c.memoP != null && (
        <div className="verdict__memo">
          From the case name alone, Jev guessed {pct(c.memoP >= 0.5 ? c.memoP : 1 - c.memoP)} {c.memoP >= 0.5 ? petName : respName}.
        </div>
      )}
    </div>
  );
}
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const shortSide = (s: string) => (s.length > 9 ? s.slice(0, 8) + "." : s);

function sectionName(section: string) {
  const t0 = section.toLowerCase().trim();
  const re = /^re-?argument/.test(t0);
  const t = t0.replace(/^re-?argument\s*[·:-]?\s*/, "");
  let x: string;
  if (t.startsWith("facts") || t.startsWith("before")) x = "Facts";
  else if (t.includes("rebuttal")) x = "Rebuttal";
  else if (t.includes("amicus") || t.includes("united states")) x = "Amicus";
  else if (t.startsWith("appellant")) x = "Appellant";
  else if (t.startsWith("petitioner")) x = "Petitioner";
  else if (t.startsWith("respondent")) x = "Respondent";
  else if (t.startsWith("background")) x = "Background";
  else if (t.includes("submission")) x = cap(t);
  else x = cap(t);
  return re ? `Reargument, ${x.toLowerCase()}` : x;
}

// ───────────────────────── controls ─────────────────────────
function Controls(props: {
  steps: Step[];
  step: number;
  playing: boolean;
  onToggle: () => void;
  onSeek: (i: number) => void;
  speed: number;
  setSpeed: (s: number) => void;
  canUnseal: boolean;
  onUnseal: () => void;
}) {
  const { steps, step } = props;
  const n = steps.length;
  const trackRef = useRef<HTMLDivElement>(null);
  const drag = useRef(false);
  const seekFromEvent = (clientX: number) => {
    const el = trackRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    props.onSeek(Math.round(clamp((clientX - r.left) / r.width, 0, 1) * (n - 1)));
  };
  return (
    <div className="controls">
      <button className="ctl ctl--play" onClick={props.onToggle} aria-label={props.playing ? "Pause" : "Play"}>
        {props.playing ? (
          <svg width="14" height="14" viewBox="0 0 14 14">
            <rect x="2" y="1" width="3.5" height="12" fill="currentColor" />
            <rect x="8.5" y="1" width="3.5" height="12" fill="currentColor" />
          </svg>
        ) : (
          <svg width="14" height="14" viewBox="0 0 14 14">
            <path d="M3 1l10 6-10 6z" fill="currentColor" />
          </svg>
        )}
      </button>
      <div
        className="track"
        ref={trackRef}
        role="slider"
        aria-label="Argument timeline"
        aria-valuemin={1}
        aria-valuemax={n}
        aria-valuenow={step + 1}
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") props.onSeek(step + 1);
          if (e.key === "ArrowLeft") props.onSeek(step - 1);
        }}
        onPointerDown={(e) => {
          drag.current = true;
          (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
          seekFromEvent(e.clientX);
        }}
        onPointerMove={(e) => drag.current && seekFromEvent(e.clientX)}
        onPointerUp={() => (drag.current = false)}
      >
        <div className="track__rail" />
        <div className="track__fill" style={{ width: `${(step / Math.max(1, n - 1)) * 100}%` }} />
        {steps.map((s, i) => (
          <span
            key={i}
            className={`track__tick ${i <= step ? "on" : ""} ${i > 0 && steps[i - 1]!.section !== s.section ? "track__tick--sec" : ""}`}
            style={{ left: `${(i / Math.max(1, n - 1)) * 100}%` }}
          />
        ))}
        <span className="track__knob" style={{ left: `${(step / Math.max(1, n - 1)) * 100}%` }} />
      </div>
      <button className="ctl ctl--speed" onClick={() => props.setSpeed(props.speed === 1 ? 2 : props.speed === 2 ? 0.5 : 1)} aria-label="Playback speed">
        {props.speed}×
      </button>
      <button
        className="ctl ctl--unseal"
        onClick={
          props.canUnseal
            ? props.onUnseal
            : () => {
                props.onSeek(0);
                setTimeout(props.onToggle, 50);
              }
        }
      >
        <span className="ctl__ghost" aria-hidden>
          Show ruling
        </span>
        <span className="ctl__val">{props.canUnseal ? "Show ruling" : "Replay"}</span>
      </button>
    </div>
  );
}

export type { CaseSummary };
