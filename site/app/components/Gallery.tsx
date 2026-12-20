import { useMemo, useState } from "react";
import type { CaseSummary } from "../lib/data";
import { yearDecided } from "../lib/copy";
import { pct, shortParty } from "../lib/util";
import type { CountryProps } from "./Scoreboard";
import { CountryToggle, FOLIO, Glyph, SectionHead, Segmented, Sparkline } from "./ui";

export function Gallery(props: CountryProps & { onOpen: (id: string) => void }) {
  const s = props.summary;
  const [mode, setMode] = useState<"misses" | "swings">("misses");
  const decided = useMemo(() => s.cases.filter((c) => c.truth), [s.cases]);
  const misses = useMemo(() => decided.filter((c) => c.correct === false).sort((a, b) => b.surprise - a.surprise).slice(0, 9), [decided]);
  const swings = useMemo(() => [...decided].sort((a, b) => b.swing + b.flips * 0.06 - (a.swing + a.flips * 0.06)).slice(0, 9), [decided]);
  const list = mode === "misses" ? misses : swings;
  return (
    <section className="section" id="parted">
      <div className="wrap">
        <SectionHead
          folio={FOLIO.parted!}
          kicker={`Misses · ${s.name}`}
          title={mode === "misses" ? "Where Jev got it wrong" : "Where Jev changed its mind"}
          dek={
            mode === "misses"
              ? "Sorted by how sure Jev was of the side that lost. Open any case to see where it went wrong."
              : "Sorted by how far its estimate moved during the argument."
          }
          right={<CountryToggle value={props.country} onChange={props.setCountry} available={props.available} />}
        />
        <Segmented
          label="Which cases"
          className="seg--scope"
          value={mode}
          onChange={setMode}
          options={[
            { value: "misses", label: "Biggest misses" },
            { value: "swings", label: "Biggest swings" },
          ]}
        />
        {list.length === 0 ? (
          <p className="dim">No cases yet.</p>
        ) : (
          <div className="briefs" key={mode + s.country}>
            {list.map((c) => (
              <Brief key={c.id} c={c} onOpen={props.onOpen} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

function Brief(props: { c: CaseSummary; onOpen: (id: string) => void }) {
  const { c } = props;
  const [pet, resp] = c.title.split(/\s+v\.\s+/);
  const petS = shortParty(pet ?? "Petitioner");
  const respS = shortParty(resp ?? "Respondent");
  const jevName = c.pFinal >= 0.5 ? petS : respS;
  const winner = c.truth === "petitioner" ? petS : respS;
  return (
    <button className="brief" onClick={() => props.onOpen(c.id)}>
      <div className="brief__meta">
        <span>Decided {yearDecided(c.term, c.country)}</span>
        <span>No. {c.docket}</span>
        <Glyph ok={c.correct} className="brief__glyph" />
      </div>
      <div className="brief__title">{c.title}</div>
      <div className="brief__spark">
        <Sparkline data={c.spark} truth={c.truth} w={260} h={56} strokeWidth={1.8} />
      </div>
      <dl className="brief__facts">
        <div>
          <dt>Ruling</dt>
          <dd>
            {winner} won{c.split ? ` ${c.split.replace("-", "–")}` : ""}
          </dd>
        </div>
        <div>
          <dt>Jev said</dt>
          <dd className="pink">
            {pct(c.pFinal >= 0.5 ? c.pFinal : 1 - c.pFinal)} {jevName}
          </dd>
        </div>
        </dl>
      <div className="brief__cta">Replay this case</div>
    </button>
  );
}
