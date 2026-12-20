import { useCallback, useEffect, useMemo, useState } from "react";
import { country as countryOf, defaultCaseId, loadIndex, useCase, type DataSource, type SiteIndex } from "./lib/data";
import { Nav } from "./components/Nav";
import { Hero } from "./components/Hero";
import { Replay, Stage, type ClipLayout } from "./components/Replay";
import { Scoreboard } from "./components/Scoreboard";
import { Calibration } from "./components/Calibration";
import { Gallery } from "./components/Gallery";
import { Justices } from "./components/Justices";
import { Memo } from "./components/Memo";
import { Live } from "./components/Live";
import { India } from "./components/India";
import { Method, Footer } from "./components/Method";

function hashCase(): string | null {
  const m = /(?:^#|&)case=([^&]+)/.exec(window.location.hash);
  return m ? decodeURIComponent(m[1]!) : null;
}

function hashParam(k: string): string | null {
  const m = new RegExp(`(?:^#|&)${k}=([^&]+)`).exec(window.location.hash);
  return m ? decodeURIComponent(m[1]!) : null;
}

/** Recording mode: just the replay card, framed for video (#case=<id>&clip=square|landscape|portrait). */
function ClipView(props: { id: string; layout: ClipLayout }) {
  const { data, error } = useCase(props.id);
  useEffect(() => {
    document.documentElement.classList.add("clipmode", `clip--${props.layout}`);
  }, [props.layout]);
  return (
    <div className={`clipframe clip--${props.layout}`}>
      {error ? (
        <div className="stage stage--empty">Couldn't open this case ({error}).</div>
      ) : data ? (
        <Stage c={data} autoplay={false} playToken={0} clip={props.layout} />
      ) : null}
      <div className="clipfoot">
        <span className="clipfoot__mark">
          <span className="pink it">Jev</span> <span className="it dim">v.</span> The Court
        </span>
        <span className="clipfoot__tag">Verdict hidden until the end · real oral argument · {data ? "jev-1.16.0" : ""}</span>
      </div>
    </div>
  );
}

export function App() {
  const clipLayout = hashParam("clip");
  const clipCase = hashParam("case");
  if (clipLayout && clipCase) {
    const layout = (["square", "landscape", "portrait"].includes(clipLayout) ? clipLayout : "square") as ClipLayout;
    return <ClipView id={clipCase} layout={layout} />;
  }
  return <Site />;
}

function Site() {
  const [data, setData] = useState<{ index: SiteIndex; source: DataSource } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ctry, setCtry] = useState<"us" | "in">("us");
  const [caseId, setCaseId] = useState<string | null>(null);
  const [playToken, setPlayToken] = useState(0);

  useEffect(() => {
    loadIndex()
      .then(setData)
      .catch((e) => setError(String(e?.message ?? e)));
  }, []);

  // initial case: hash deep link, else a curated default
  useEffect(() => {
    if (!data) return;
    const h = hashCase();
    if (h) {
      setCaseId(h);
      setPlayToken((t) => t + 1);
      const go = () => document.getElementById("stage")?.scrollIntoView({ behavior: "instant" as ScrollBehavior });
      requestAnimationFrame(go);
      // re-anchor once webfonts settle (they change heights above the stage)
      document.fonts?.ready.then(() => requestAnimationFrame(go));
      setTimeout(go, 700);
    } else setCaseId(defaultCaseId(data.index));
  }, [data]);

  useEffect(() => {
    const on = () => {
      const h = hashCase();
      if (h) {
        setCaseId(h);
        setPlayToken((t) => t + 1);
      }
    };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);

  const openCase = useCallback((id: string, opts: { scroll?: boolean; play?: boolean } = {}) => {
    setCaseId(id);
    history.replaceState(null, "", `#case=${encodeURIComponent(id)}`);
    if (opts.play !== false) setPlayToken((t) => t + 1);
    if (opts.scroll) document.getElementById("stage")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  const available = useMemo(
    () => (data ? (data.index.countries.map((c) => c.country).filter((c) => c === "us" || c === "in") as ("us" | "in")[]) : []),
    [data],
  );

  if (error)
    return (
      <div className="boot">
        <div className="boot__card">
          <div className="kicker">Sealed</div>
          <p>Couldn't load the record: {error}</p>
        </div>
      </div>
    );
  if (!data)
    return (
      <div className="boot">
        <div className="boot__mark">
          <span className="pink it">Jev</span> <span className="it dim">v.</span> The Court
        </div>
        <div className="boot__bar" />
      </div>
    );

  const { index, source } = data;
  const sel = countryOf(index, ctry) ?? index.countries[0]!;
  const us = countryOf(index, "us");
  const ind = countryOf(index, "in");

  return (
    <>
      <Nav
        source={source}
        model={index.model}
        hide={[
          ...(us?.justices?.length ? [] : ["justices"]),
          ...(us?.memo?.length ? [] : ["memory"]),
          ...(ind ? [] : ["india"]),
        ]}
      />
      <main>
        <Hero index={index} onPlay={() => openCase(caseId ?? defaultCaseId(index) ?? "", { scroll: true })} />
        <Replay index={index} caseId={caseId} onSelect={(id) => openCase(id)} playToken={playToken} />
        <Scoreboard summary={sel} country={ctry} setCountry={setCtry} available={available} />
        <Calibration summary={sel} country={ctry} setCountry={setCtry} available={available} />
        <Gallery summary={sel} country={ctry} setCountry={setCtry} available={available} onOpen={(id) => openCase(id, { scroll: true })} />
        {us?.justices?.length ? <Justices summary={us} /> : null}
        {us?.memo?.length ? <Memo summary={us} /> : null}
        <Live live={index.live ?? []} />
        {ind ? (
          <India
            summary={ind}
            onShow={() => {
              setCtry("in");
              document.getElementById("scoreboard")?.scrollIntoView({ behavior: "smooth" });
            }}
            onOpen={(id) => openCase(id, { scroll: true })}
          />
        ) : null}
        <Method index={index} />
      </main>
      <Footer index={index} source={source} />
    </>
  );
}
