import { useId, type ReactNode } from "react";
import { clamp, useCountUp, useInView } from "../lib/util";

/** Newspaper section head: heavy rule, kicker + folio, headline, dek. */
export function SectionHead(props: { folio: string; kicker: string; title: ReactNode; dek?: ReactNode; right?: ReactNode }) {
  return (
    <header className="shead">
      <div className="shead__bar">
        <span className="kicker">{props.kicker}</span>
        <span className="shead__right">
          {props.right}
          <span className="folio">{props.folio}</span>
        </span>
      </div>
      <h2 className="h2">{props.title}</h2>
      {props.dek && <div className="dek">{props.dek}</div>}
    </header>
  );
}

export function CountUp(props: { value: number; format: (v: number) => string; ms?: number; className?: string }) {
  const [ref, seen] = useInView<HTMLSpanElement>();
  const v = useCountUp(props.value, seen, props.ms);
  return (
    <span ref={ref} className={`countup ${props.className ?? ""}`}>
      {/* the hidden copy reserves the final width so counting never reflows the line */}
      <span className="countup__ghost" aria-hidden>
        {props.format(props.value)}
      </span>
      <span className="countup__val">{props.format(seen ? v : 0)}</span>
    </span>
  );
}

/** Segmented control. Equal-width cells; only colours change when active, so nothing moves. */
export function Segmented<T extends string>(props: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: ReactNode }[];
  label: string;
  className?: string;
}) {
  return (
    <div
      className={`seg ${props.className ?? ""}`}
      role="tablist"
      aria-label={props.label}
      style={{ gridTemplateColumns: `repeat(${props.options.length}, minmax(0, 1fr))` }}
    >
      {props.options.map((o) => (
        <button
          key={o.value}
          role="tab"
          aria-selected={props.value === o.value}
          className={props.value === o.value ? "on" : ""}
          onClick={() => props.onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function CountryToggle(props: { value: "us" | "in"; onChange: (c: "us" | "in") => void; available: ("us" | "in")[] }) {
  if (props.available.length < 2) return null;
  return (
    <Segmented
      label="Court"
      className="seg--sm"
      value={props.value}
      onChange={props.onChange}
      options={props.available.map((c) => ({ value: c, label: c === "us" ? "U.S." : "India" }))}
    />
  );
}

/** Small P(petitioner) sparkline on a 0–1 band with a 50% midline; optional ruling marker at the right edge. */
export function Sparkline(props: {
  data: number[];
  w?: number;
  h?: number;
  truth?: "petitioner" | "respondent" | null;
  className?: string;
  strokeWidth?: number;
}) {
  const { data, w = 160, h = 44, truth, strokeWidth = 1.6 } = props;
  const pad = 3;
  if (!data.length) return null;
  const x = (i: number) => pad + (i / Math.max(1, data.length - 1)) * (w - pad * 2);
  const y = (p: number) => pad + (1 - p) * (h - pad * 2);
  const d = data.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p).toFixed(1)}`).join("");
  const last = data[data.length - 1]!;
  return (
    <svg className={`spark ${props.className ?? ""}`} viewBox={`0 0 ${w} ${h}`} width="100%" preserveAspectRatio="none" aria-hidden>
      <line x1={pad} x2={w - pad} y1={y(0.5)} y2={y(0.5)} className="spark__mid" vectorEffect="non-scaling-stroke" />
      <path d={d} className="spark__line" style={{ strokeWidth }} vectorEffect="non-scaling-stroke" />
      <circle cx={x(data.length - 1)} cy={y(last)} r={2.4} className="spark__dot" />
      {truth && <line x1={pad} x2={w - pad} y1={y(truth === "petitioner" ? 1 : 0)} y2={y(truth === "petitioner" ? 1 : 0)} className="spark__truth" vectorEffect="non-scaling-stroke" />}
    </svg>
  );
}

/** A bench seat: circle filled with Jev ink from the bottom, up to P(votes for petitioner). */
export function Seat(props: { p: number | undefined; size?: number; vote?: "petitioner" | "respondent"; revealed?: boolean; correct?: boolean | null }) {
  const id = useId().replace(/:/g, "");
  const s = props.size ?? 44;
  const r = s / 2 - 1.5;
  const p = props.p == null ? 0.5 : clamp(props.p, 0, 1);
  const fillY = s / 2 - r + (1 - p) * 2 * r;
  const reveal = props.revealed && props.vote;
  return (
    <svg width={s} height={s} viewBox={`0 0 ${s} ${s}`} className="seat" aria-hidden>
      <defs>
        <clipPath id={`c${id}`}>
          <circle cx={s / 2} cy={s / 2} r={r} />
        </clipPath>
      </defs>
      <circle cx={s / 2} cy={s / 2} r={r} className="seat__bg" />
      <g clipPath={`url(#c${id})`}>
        <rect x={0} y={fillY} width={s} height={s} className="seat__fill" />
      </g>
      <line x1={s / 2 - r} x2={s / 2 + r} y1={s / 2} y2={s / 2} className="seat__mid" />
      <circle cx={s / 2} cy={s / 2} r={r} className="seat__ring" />
      {reveal && <circle className="seat__vote" cx={s / 2} cy={props.vote === "petitioner" ? 4 : s - 4} r={3.6} />}
    </svg>
  );
}

export function Glyph(props: { ok: boolean | null | undefined; className?: string }) {
  if (props.ok == null) return <span className={`glyph glyph--na ${props.className ?? ""}`}>·</span>;
  return (
    <span className={`glyph ${props.ok ? "glyph--ok" : "glyph--no"} ${props.className ?? ""}`} aria-label={props.ok ? "Called right" : "Called wrong"}>
      {props.ok ? "✓" : "✗"}
    </span>
  );
}

export function Caption(props: { children: ReactNode }) {
  return <figcaption className="caption">{props.children}</figcaption>;
}

/** Section folios, like page numbers in a paper. */
export const FOLIO: Record<string, string> = {
  replay: "A2",
  scoreboard: "A3",
  calibration: "A4",
  parted: "A5",
  justices: "A6",
  memory: "A7",
  record: "A8",
  india: "A9",
  method: "A10",
};
