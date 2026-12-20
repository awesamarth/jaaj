import { useMemo, useState } from "react";
import type { CaseSummary } from "../lib/data";
import { pct, shortParty } from "../lib/util";
import type { CountryProps } from "./Scoreboard";
import { CountryToggle, Glyph, SectionHead, Sparkline } from "./ui";

export function Gallery(props: CountryProps & { onOpen: (id: string) => void }) {
  const s = props.summary;
  const [mode, setMode] = useState<"misses" | "swings">("misses");
  const decided = useMemo(() => s.cases.filter((c) => c.truth), [s.cases]);
  const misses = useMemo(() => decided.filter((c) => c.correct === false).sort((a, b) => b.surprise - a.surprise).slice(0, 9), [decided]);
  const swings = useMemo(
    () => [...decided].sort((a, b) => b.swing + b.flips * 0.06 - (a.swing + a.flips * 0.06)).slice(0, 9),
    [decided],
  );
  const list = mode === "misses" ? misses : swings;
  return (
    <section className="section" id="parted">
      <div className="wrap">
        <SectionHead
          n="04"
          kicker={`Where Jev and the Court parted ways · ${s.name}`}
          title={mode === "misses" ? <>The ones Jev got <em>wrong</em>.</> : <>The ones that changed its mind.</>}
          dek={
            mode === "misses"
              ? "Ranked by how confident Jev was in the losing side. Tap any case to replay the argument and see where it went off the rails."
              : "Ranked by how far Jev’s estimate travelled during argument. Some of these swings landed on the right answer; some didn’t."
          }
          right={<CountryToggle value={props.country} onChange={props.setCountry} available={props.available} />}
        />
        <div className="tabs tabs--big" role="tablist">
          <button className={mode === "misses" ? "on" : ""} onClick={() => setMode("misses")} role="tab" aria-selected={mode === "misses"}>
            Biggest misses <span className="tabs__n">{misses.length}</span>
          </button>
          <button className={mode === "swings" ? "on" : ""} onClick={() => setMode("swings")} role="tab" aria-selected={mode === "swings"}>
            Biggest mind-changes <span className="tabs__n">{swings.length}</span>
          </button>
        </div>
        {list.length === 0 ? (
          <p className="dim">Nothing here yet.</p>
        ) : (
          <div className="cards" key={mode + s.country}>
            {list.map((c, i) => (
              <CaseCard key={c.id} c={c} i={i} onOpen={props.onOpen} sideNames={s.sideNames} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

function CaseCard(props: { c: CaseSummary; i: number; onOpen: (id: string) => void; sideNames: { petitioner: string; respondent: string } }) {
  const { c } = props;
  const [pet, resp] = c.title.split(/\s+v\.\s+/);
  const jevName = c.pFinal >= 0.5 ? shortParty(pet ?? props.sideNames.petitioner) : shortParty(resp ?? props.sideNames.respondent);
  const winner = c.truth === "petitioner" ? shortParty(pet ?? "Petitioner") : shortParty(resp ?? "Respondent");
  return (
    <button className="card" style={{ animationDelay: `${props.i * 50}ms` }} onClick={() => props.onOpen(c.id)}>
      <div className="card__meta">
        <span>{c.country === "us" ? `OT${c.term}` : c.term}</span>
        <span>{c.docket}</span>
        {c.split && <span>{c.split.replace("-", "–")}</span>}
      </div>
      <div className="card__title">{c.title}</div>
      <div className="card__spark">
        <Sparkline data={c.spark} truth={c.truth} w={260} h={64} strokeWidth={1.8} />
        <span className="card__axis card__axis--t">▲ {props.sideNames.petitioner.slice(0, 3)}.</span>
        <span className="card__axis card__axis--b">▼ Resp.</span>
      </div>
      <div className="card__foot">
        <div>
          <div className="card__k">Jev said</div>
          <div className="card__v pink">
            {pct(c.pFinal >= 0.5 ? c.pFinal : 1 - c.pFinal)} <span>{jevName}</span>
          </div>
        </div>
        <div>
          <div className="card__k">Court</div>
          <div className="card__v">{winner}</div>
        </div>
        <Glyph ok={c.correct} className="card__glyph" />
      </div>
      <div className="card__stats">
        <span>swing {Math.round(c.swing * 100)} pts</span>
        <span>{c.flips} flip{c.flips === 1 ? "" : "s"}</span>
        <span className="card__cta">Replay →</span>
      </div>
    </button>
  );
}
