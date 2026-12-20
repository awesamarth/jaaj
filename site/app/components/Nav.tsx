import { useEffect, useState } from "react";
import type { DataSource } from "../lib/data";
import { useTheme } from "../lib/theme";
import { FOLIO } from "./ui";

export const SECTIONS: [string, string][] = [
  ["replay", "Replay"],
  ["scoreboard", "Scoreboard"],
  ["calibration", "Calibration"],
  ["parted", "Misses"],
  ["justices", "Justices"],
  ["memory", "Memory"],
  ["record", "Open Calls"],
  ["india", "India"],
  ["method", "Method"],
];

export const goTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });

export function ThemeToggle() {
  const [t, setT] = useTheme();
  const dark = t === "dark";
  return (
    <button className="themetog" onClick={() => setT(dark ? "light" : "dark")} aria-label={dark ? "Switch to light mode" : "Switch to dark mode"} title={dark ? "Day edition" : "Night edition"}>
      <span className="themetog__icon" aria-hidden>
        {dark ? (
          <svg width="14" height="14" viewBox="0 0 16 16">
            <circle cx="8" cy="8" r="3.2" fill="none" stroke="currentColor" strokeWidth="1.4" />
            {Array.from({ length: 8 }, (_, i) => {
              const a = (i * Math.PI) / 4;
              return <line key={i} x1={8 + Math.cos(a) * 5.4} y1={8 + Math.sin(a) * 5.4} x2={8 + Math.cos(a) * 7.2} y2={8 + Math.sin(a) * 7.2} stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />;
            })}
          </svg>
        ) : (
          <svg width="14" height="14" viewBox="0 0 16 16">
            <path d="M13.2 10.4A5.6 5.6 0 0 1 5.6 2.8a5.6 5.6 0 1 0 7.6 7.6Z" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
          </svg>
        )}
      </span>
      <span className="themetog__lbl">{dark ? "Day edition" : "Night edition"}</span>
    </button>
  );
}

export function Nameplate(props: { variant: "a" | "b"; small?: boolean }) {
  return (
    <span className={`nameplate nameplate--${props.variant} ${props.small ? "nameplate--small" : ""}`}>
      <span className="nameplate__jev">Jev</span>
      <span className="nameplate__v">v.</span>
      <span className="nameplate__court">The Court</span>
    </span>
  );
}

/** Sticky bar that slides in once the masthead has scrolled away. */
export function Nav(props: { source: DataSource; hide?: string[]; variant: "a" | "b" }) {
  const [active, setActive] = useState<string>("");
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const onScroll = () => {
      const mast = document.querySelector(".mast");
      setShown(mast ? mast.getBoundingClientRect().bottom < 0 : window.scrollY > 240);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    const els = SECTIONS.map(([id]) => document.getElementById(id)).filter(Boolean) as HTMLElement[];
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setActive(e.target.id);
      },
      { rootMargin: "-40% 0px -55% 0px" },
    );
    els.forEach((el) => io.observe(el));
    return () => {
      window.removeEventListener("scroll", onScroll);
      io.disconnect();
    };
  }, [props.hide?.join()]);
  return (
    <header className={`nav ${shown ? "nav--shown" : ""}`} aria-hidden={!shown}>
      <div className="nav__inner">
        <a
          href="#top"
          className="nav__brand"
          tabIndex={shown ? 0 : -1}
          aria-label="Back to the front page"
          onClick={(e) => {
            e.preventDefault();
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
        >
          <Nameplate variant={props.variant} small />
        </a>
        <nav className="nav__links" aria-label="Sections">
          {SECTIONS.filter(([id]) => !props.hide?.includes(id)).map(([id, label]) => (
            <a
              key={id}
              href={`#${id}`}
              tabIndex={shown ? 0 : -1}
              className={active === id ? "on" : ""}
              onClick={(e) => {
                e.preventDefault();
                goTo(id);
              }}
            >
              {label}
            </a>
          ))}
        </nav>
        <div className="nav__right">
          {props.source === "mock" && <span className="badge">Sample data</span>}
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}

/** Front-page "Inside" index, a newspaper's table of contents. */
export function Inside(props: { hide?: string[]; blurbs: Record<string, string> }) {
  return (
    <nav className="inside" aria-label="Inside">
      <div className="inside__head">Inside</div>
      <ol>
        {SECTIONS.filter(([id]) => !props.hide?.includes(id)).map(([id, label]) => (
          <li key={id}>
            <a
              href={`#${id}`}
              onClick={(e) => {
                e.preventDefault();
                goTo(id);
              }}
            >
              <span className="inside__name">{label}</span>
              {props.blurbs[id] && <span className="inside__blurb">{props.blurbs[id]}</span>}
              <span className="inside__dots" aria-hidden />
              <span className="inside__folio">{FOLIO[id]}</span>
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}
