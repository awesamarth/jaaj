import type { DataSource, SiteIndex } from "../lib/data";
import { compact, fmtDate } from "../lib/util";
import { Nameplate } from "./Nav";
import { nameplateVariant } from "../lib/theme";
import { FOLIO, SectionHead } from "./ui";

export function Method(props: { index: SiteIndex }) {
  const { index } = props;
  return (
    <section className="section method" id="method">
      <div className="wrap">
        <SectionHead folio={FOLIO.method!} kicker="Method" title="How we ran it" />
        <div className="method__grid">
          <ol className="method__steps">
            <li>
              <h4>Hide the ruling.</h4>
              <p>
                U.S. cases use the oral argument transcript, which is recorded before the Court decides. Indian cases are cut down to the facts
                and the lawyers' arguments.
              </p>
            </li>
            <li>
              <h4>Read it in parts.</h4>
              <p>
                Each argument is split into about a dozen parts. Jev sees the facts, then the first part, then the first two, and so on. Each
                time it gives the petitioner's chance of winning and each justice's likely vote.
              </p>
            </li>
            <li>
              <h4>Score it.</h4>
              <p>We compare Jev's last estimate with the real ruling from the Supreme Court Database.</p>
            </li>
            <li>
              <h4>Check for memory.</h4>
              <p>Jev also guesses every case from its name alone. If that works, it is remembering, not reading.</p>
            </li>
            <li>
              <h4>Commit in public.</h4>
              <p>For cases still waiting on a ruling, we save Jev's calls and publish the file's fingerprint.</p>
            </li>
          </ol>
          <aside className="method__aside">
            <h4 className="method__h">Caveats</h4>
            <ul>
              <li>
                <strong>Memory.</strong> Jev knows the outcomes of many older cases. That's why the headline only uses the two most recent terms.
              </li>
              <li>
                <strong>Case summaries.</strong> The facts for U.S. cases come from Oyez summaries, some written after the ruling. We removed
                sentences that state the outcome, but some slant may remain.
              </li>
              <li>
                <strong>"Petitioner wins."</strong> Partial wins and unusual outcomes are counted the way the Supreme Court Database codes them.
              </li>
              <li>
                <strong>Small samples.</strong> 119 recent cases is enough for a clear result, not for fine distinctions. Treat single-digit
                gaps with care.
              </li>
              <li>
                <strong>India.</strong> Some judgments mention earlier orders, like a stay being granted, that hint at the outcome. Those were
                public before the ruling, so we kept them.
              </li>
            </ul>
            <h4 className="method__h">Sources</h4>
            <ul className="method__src">
              <li>
                <a href="https://www.oyez.org" target="_blank" rel="noreferrer">
                  Oyez
                </a>
                , oral argument transcripts
              </li>
              <li>
                <a href="http://scdb.la.psu.edu" target="_blank" rel="noreferrer">
                  The Supreme Court Database
                </a>
                , 2026 release 1, rulings and votes
              </li>
              <li>
                <a href="https://registry.opendata.aws/indian-supreme-court-judgments/" target="_blank" rel="noreferrer">
                  Indian Supreme Court Judgments
                </a>
                , AWS Open Data, CC-BY-4.0
              </li>
              <li>Model: TypeSafe Jev, {index.model}</li>
            </ul>
            <dl className="method__totals">
              <div>
                <dt>Cases</dt>
                <dd>{index.totals.cases.toLocaleString()}</dd>
              </div>
              <div>
                <dt>Jev calls</dt>
                <dd>{compact(index.totals.jevCalls)}</dd>
              </div>
              <div>
                <dt>Tokens</dt>
                <dd>{compact(index.totals.tokens)}</dd>
              </div>
              {index.totals.usd > 0 && (
                <div>
                  <dt>Cost</dt>
                  <dd>${index.totals.usd.toFixed(2)}</dd>
                </div>
              )}
            </dl>
          </aside>
        </div>
      </div>
    </section>
  );
}

export function Footer(props: { index: SiteIndex; source: DataSource }) {
  return (
    <footer className="footer">
      <div className="wrap footer__inner">
        <Nameplate variant={nameplateVariant()} small />
        <div className="footer__meta">
          <span>Data from {fmtDate(props.index.generatedAt, { month: "long", day: "numeric", year: "numeric" })}</span>
          {props.source === "mock" && <span className="badge">Sample data</span>}
          <span>An experiment with TypeSafe's Jev. Not legal advice. Not affiliated with any court.</span>
        </div>
      </div>
    </footer>
  );
}
