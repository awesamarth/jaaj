import { useCallback, useEffect, useMemo, useState } from "react";
import { country as countryOf, defaultCaseId, loadIndex, useCase, type DataSource, type SiteIndex } from "./lib/data";
import { Nameplate, Nav } from "./components/Nav";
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
import { nameplateVariant } from "./lib/theme";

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
        <Nameplate variant={nameplateVariant()} small />
        <span className="clipfoot__tag">Real oral argument. Ruling hidden until the end.</span>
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
  const [playFor, setPlayFor] = useState<string | null>(null);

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
      setPlayFor(h);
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
        setPlayFor(h);
        setPlayToken((t) => t + 1);
      }
    };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);

  const openCase = useCallback((id: string, opts: { scroll?: boolean; play?: boolean } = {}) => {
    setCaseId(id);
    history.replaceState(null, "", `#case=${encodeURIComponent(id)}`);
    if (opts.play !== false) {
      setPlayFor(id);
      setPlayToken((t) => t + 1);
    }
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
          <div className="kicker">Not available</div>
          <p>The data didn't load: {error}</p>
        </div>
      </div>
    );
  if (!data)
    return (
      <div className="boot">
        <div className="boot__mark">
          <Nameplate variant={nameplateVariant()} />
        </div>
        <div className="boot__bar" />
      </div>
    );

  const { index, source } = data;
  const variant = nameplateVariant();
  const sel = countryOf(index, ctry) ?? index.countries[0]!;
  const us = countryOf(index, "us");
  const ind = countryOf(index, "in");
  const hide = [
    ...(us?.justices?.length ? [] : ["justices"]),
    ...(us?.memo?.length ? [] : ["memory"]),
    ...(index.live?.length ? [] : ["record"]),
    ...(ind ? [] : ["india"]),
  ];

  return (
    <>
      <Nav source={source} hide={hide} variant={variant} />
      <main>
        <Hero index={index} variant={variant} hide={hide} onPlay={() => openCase(caseId ?? defaultCaseId(index) ?? "", { scroll: true })} />
        <Replay index={index} caseId={caseId} onSelect={(id) => openCase(id)} playToken={playToken} playFor={playFor} />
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
