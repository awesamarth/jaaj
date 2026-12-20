import { useEffect, useState } from "react";
import type { DataSource } from "../lib/data";
import { useTheme } from "../lib/theme";

const LINKS: [string, string][] = [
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

export function ThemeToggle() {
  const [t, setT] = useTheme();
  const dark = t === "dark";
  return (
    <button className="themetog" onClick={() => setT(dark ? "light" : "dark")} aria-label={dark ? "Switch to light mode" : "Switch to dark mode"} title={dark ? "Light mode" : "Dark mode"}>
      {dark ? (
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>
          <circle cx="8" cy="8" r="3.2" fill="none" stroke="currentColor" strokeWidth="1.4" />
          {Array.from({ length: 8 }, (_, i) => {
            const a = (i * Math.PI) / 4;
            return <line key={i} x1={8 + Math.cos(a) * 5.4} y1={8 + Math.sin(a) * 5.4} x2={8 + Math.cos(a) * 7.2} y2={8 + Math.sin(a) * 7.2} stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />;
          })}
        </svg>
      ) : (
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>
          <path d="M13.2 10.4A5.6 5.6 0 0 1 5.6 2.8a5.6 5.6 0 1 0 7.6 7.6Z" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
        </svg>
      )}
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

export function Nav(props: { source: DataSource; hide?: string[]; variant: "a" | "b" }) {
  const [active, setActive] = useState<string>("");
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const mast = document.getElementById("top");
    const onScroll = () => setScrolled(window.scrollY > (mast ? mast.offsetTop + 150 : 200));
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    const els = LINKS.map(([id]) => document.getElementById(id)).filter(Boolean) as HTMLElement[];
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setActive(e.target.id);
      },
      { rootMargin: "-45% 0px -50% 0px" },
    );
    els.forEach((el) => io.observe(el));
    return () => {
      window.removeEventListener("scroll", onScroll);
      io.disconnect();
    };
  }, []);
  return (
    <header className={`nav ${scrolled ? "nav--scrolled" : ""}`}>
      <a
        href="#top"
        className="nav__brand"
        aria-label="Back to the front page"
        onClick={(e) => {
          e.preventDefault();
          window.scrollTo({ top: 0, behavior: "smooth" });
        }}
      >
        <Nameplate variant={props.variant} small />
      </a>
      <nav className="nav__links" aria-label="Sections">
        {LINKS.filter(([id]) => !props.hide?.includes(id)).map(([id, label]) => (
          <a
            key={id}
            href={`#${id}`}
            className={active === id ? "on" : ""}
            onClick={(e) => {
              e.preventDefault();
              document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
            }}
          >
            {label}
          </a>
        ))}
      </nav>
      <div className="nav__right">
        {props.source === "mock" && <span className="badge" title="Served from data/site-mock">Sample data</span>}
        <ThemeToggle />
      </div>
    </header>
  );
}
