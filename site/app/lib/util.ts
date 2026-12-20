import { useEffect, useLayoutEffect, useRef, useState } from "react";

export const pct = (x: number | null | undefined, d = 0) =>
  x == null || Number.isNaN(x) ? "—" : `${(x * 100).toFixed(d)}%`;
export const num = (x: number | null | undefined, d = 3) => (x == null || Number.isNaN(x) ? "—" : x.toFixed(d));
export const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));

export function fmtDate(iso?: string | null, opts: Intl.DateTimeFormatOptions = { month: "short", day: "numeric", year: "numeric" }) {
  if (!iso) return "";
  const d = new Date(iso.length <= 10 ? iso + "T12:00:00Z" : iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-US", { ...opts, timeZone: "UTC" });
}
export function fmtTime(iso?: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.toISOString().slice(11, 16)} UTC`;
}
export function compact(n: number) {
  return Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(n);
}

/** Short party name for labels: "United States", "Carpenter", "Loper Bright Enterprises" */
export function shortParty(s: string) {
  let x = s.trim();
  x = x.replace(/,?\s+et al\.?$/i, "");
  x = x.replace(/\s+(and|&)\s+(another|others|ors\.?|anr\.?|etc\.?)$/i, "");
  x = x.replace(/,?\s+(Inc|LLC|L\.L\.C|Ltd|Limited|Co|Corp|Corporation|P\.L\.L\.C|LLP|N\.A|Pvt\.? Ltd)\.?$/i, "");
  x = x.replace(/^United States of America$/i, "United States");
  // "Jonathan Skrmetti, Attorney General and Reporter for Tennessee" -> "Jonathan Skrmetti"
  if (x.includes(",") && x.length > 22) x = x.split(",")[0]!.trim();
  const ab: [RegExp, string][] = [
    [/^Department of Homeland Security/, "DHS"],
    [/^Food and Drug Administration/, "FDA"],
    [/^Securities and Exchange Commission/, "SEC"],
    [/^Consumer Financial Protection Bureau/, "CFPB"],
    [/^Environmental Protection Agency/, "EPA"],
    [/^Federal Trade Commission/, "FTC"],
    [/^Federal Energy Regulatory Commission/, "FERC"],
    [/^National Collegiate Athletic Association/, "NCAA"],
    [/^Students for Fair Admissions/, "SFFA"],
    [/^President and Fellows of Harvard College/, "Harvard"],
    [/^American Federation of State, County, and Municipal Employees/, "AFSCME"],
    [/^Andy Warhol Foundation/, "Warhol Foundation"],
    [/^Jackson Women's Health Organization/, "Jackson Women's Health"],
    [/^New York State Rifle & Pistol Association/, "NYSRPA"],
    [/^National Institute of Family and Life Advocates/, "NIFLA"],
    [/^Board of Governors of the Federal Reserve System/, "Federal Reserve"],
    [/^Colorado Civil Rights Commission/, "Colorado"],
    [/^Regents of the University of California/, "UC Regents"],
    [/^South Carolina State Conference of the NAACP/, "S.C. NAACP"],
    [/^Federal Election Commission/, "FEC"],
    [/^Federal Communications Commission/, "FCC"],
    [/^National Labor Relations Board/, "NLRB"],
  ];
  for (const [re, v] of ab) if (re.test(x)) return v;
  x = x.replace(/^National Association of /, "");
  if (x.length > 30) {
    const words = x.split(/\s+/);
    let out = "";
    for (const w of words) {
      if ((out + " " + w).trim().length > 30) break;
      out = (out + " " + w).trim();
    }
    x = out.replace(/,$/, "").replace(/\s+(of|for|the|and|on|in|&)$/i, "").replace(/\s+(of|for|the|and|on|in|&)$/i, "") + "…";
  }
  return x;
}

/** Split "A v. B" titles into display names, falling back to the full party names. */
export function partyNames(title: string, petitioner?: string, respondent?: string) {
  const m = title.split(/\s+v\.?\s+/);
  const pet = m.length >= 2 ? m[0]! : petitioner ?? "Petitioner";
  const resp = m.length >= 2 ? m.slice(1).join(" v. ") : respondent ?? "Respondent";
  return { pet, resp, petShort: shortParty(pet), respShort: shortParty(resp) };
}

export function sideOf(p: number): "petitioner" | "respondent" {
  return p >= 0.5 ? "petitioner" : "respondent";
}

/** Small string hash -> hex, for "receipt" ids */
export function hashHex(s: string, len = 8) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  let h2 = h ^ 0x9e3779b9;
  for (let i = s.length - 1; i >= 0; i--) {
    h2 ^= s.charCodeAt(i);
    h2 = Math.imul(h2, 0x01000193);
  }
  return ((h >>> 0).toString(16).padStart(8, "0") + (h2 >>> 0).toString(16).padStart(8, "0")).slice(0, len).toUpperCase();
}

export const prefersReducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

// ───── hooks ─────
export function useInView<T extends Element>(opts: { once?: boolean; margin?: string; threshold?: number } = {}) {
  const ref = useRef<T | null>(null);
  const [inView, setInView] = useState(false);
  const { once = true, margin = "0px 0px -10% 0px", threshold = 0.1 } = opts;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") {
      setInView(true);
      return;
    }
    const io = new IntersectionObserver(
      ([e]) => {
        if (e?.isIntersecting) {
          setInView(true);
          if (once) io.disconnect();
        } else if (!once) setInView(false);
      },
      { rootMargin: margin, threshold },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [once, margin, threshold]);
  return [ref, inView] as const;
}

export function useSize<T extends Element>() {
  const ref = useRef<T | null>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const set = () => {
      const r = el.getBoundingClientRect();
      setSize((s) => (Math.abs(s.w - r.width) > 0.5 || Math.abs(s.h - r.height) > 0.5 ? { w: r.width, h: r.height } : s));
    };
    set();
    const ro = new ResizeObserver(set);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, size] as const;
}

/** Animate a number toward `target` (ease-out), starting when `run` is true. */
export function useCountUp(target: number, run: boolean, ms = 1400) {
  const [v, setV] = useState(prefersReducedMotion() ? target : 0);
  useEffect(() => {
    if (!run) return;
    if (prefersReducedMotion()) {
      setV(target);
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    const from = 0;
    const tick = (t: number) => {
      const k = clamp((t - t0) / ms, 0, 1);
      const e = 1 - Math.pow(1 - k, 3);
      setV(from + (target - from) * e);
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, run, ms]);
  return v;
}

/** Smoothly chase a target value with critically damped easing (for the replay playhead). */
export function useChase(target: number, speed = 7) {
  const [v, setV] = useState(target);
  const cur = useRef(target);
  useEffect(() => {
    if (prefersReducedMotion()) {
      cur.current = target;
      setV(target);
      return;
    }
    let raf = 0;
    let last = performance.now();
    const tick = (t: number) => {
      const dt = Math.min(0.05, (t - last) / 1000);
      last = t;
      const d = target - cur.current;
      if (Math.abs(d) < 0.002) {
        cur.current = target;
        setV(target);
        return;
      }
      cur.current += d * (1 - Math.exp(-speed * dt));
      setV(cur.current);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, speed]);
  return v;
}

export function useMedia(q: string) {
  const [m, setM] = useState(() => typeof window !== "undefined" && window.matchMedia(q).matches);
  useEffect(() => {
    const mq = window.matchMedia(q);
    const on = () => setM(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, [q]);
  return m;
}

/** Interpolate a value along a step series at fractional position t */
export function interpAt(xs: number[], t: number) {
  if (!xs.length) return 0.5;
  const i = Math.floor(t);
  if (i >= xs.length - 1) return xs[xs.length - 1]!;
  if (i < 0) return xs[0]!;
  const f = t - i;
  return xs[i]! * (1 - f) + xs[i + 1]! * f;
}
