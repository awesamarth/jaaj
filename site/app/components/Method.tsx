import type { DataSource, SiteIndex } from "../lib/data";
import { compact, fmtDate } from "../lib/util";
import { SectionHead } from "./ui";

export function Method(props: { index: SiteIndex }) {
  const { index } = props;
  return (
    <section className="section method" id="method">
      <div className="wrap">
        <SectionHead n="09" kicker="Method" title={<>How the experiment works</>} />
        <div className="method__grid">
          <ol className="method__steps">
            <li>
              <h4>Seal the verdict</h4>
              <p>
                For each U.S. case we take the Oyez oral-argument transcript plus the pre-argument facts and question
                presented, and strip anything that leaks the outcome: decision text, opinion titles, decision dates.
                For India we take the judgment text and remove the headnote, the result line and the operative order.
              </p>
            </li>
            <li>
              <h4>Feed it to Jev in slices</h4>
              <p>
                Step 0 is facts and question only. Then the argument arrives in roughly equal chunks: petitioner, respondent,
                rebuttal. After every chunk Jev ({index.model}), TypeSafe’s calibrated “System One” decision model,
                gives P(petitioner wins) and, for SCOTUS, P(each justice votes for the petitioner). The headline number is the average of a direct
                probability read and a two-option choice asked in both orders, which cancels out position bias.
              </p>
            </li>
            <li>
              <h4>Unseal and score</h4>
              <p>
                We compare the final call with the real outcome (from the Supreme Court Database for the U.S., and the
                recorded disposition for India) and report accuracy, Brier score, log loss and calibration, next to
                simple baselines: always the petitioner, facts only, and the name-only memory probe.
              </p>
            </li>
            <li>
              <h4>Check for memory</h4>
              <p>
                We also ask Jev to call each case from its name alone. Where that guess beats chance, Jev probably remembers the
                outcome, so the headline number uses only terms where the name-only probe falls to chance. For scale: a
                well-known machine-learning model (Katz, Bommarito &amp; Blackman, 2017) called about 70% of SCOTUS outcomes, and a panel of
                legal experts (Ruger et al., 2004) about 59%. Those are different case sets, so treat them as context, not a head-to-head.
              </p>
            </li>
            <li>
              <h4>Go on the record</h4>
              <p>
                For cases argued this term and not yet decided, predictions are published with a timestamp before the
                decision. This is the only test that is completely leak-proof.
              </p>
            </li>
          </ol>
          <aside className="method__aside">
            <h4>Caveats, plainly</h4>
            <ul>
              <li>
                <strong>Memorization.</strong> Older decided cases are likely in the model’s training data, and the name-only probe
                shows it. That’s why the headline uses only the terms beyond Jev’s memory, and why the sealed live predictions matter most.
              </li>
              <li>
                <strong>Leakage.</strong> Transcripts and judgments can hint at the result (a justice’s tone, a
                judgment’s framing). We strip what we can and flag the rest.
              </li>
              <li>
                <strong>“Petitioner wins”</strong> flattens split dispositions (partly allowed, vacated in part) into a
                binary call. Indian “disposed of” matters are excluded.
              </li>
              <li>
                <strong>Jev variants.</strong> Rows marked “Jev ·” are the same model with less information (facts only, name only)
                or a single read-out (Noul or Choice alone). They are diagnostics, not independent baselines.
              </li>
              <li>
                <strong>Small samples.</strong> A few hundred cases means wide error bars, especially per justice and per
                term.
              </li>
            </ul>
            <h4>Data</h4>
            <ul className="method__src">
              <li>
                <a href="https://www.oyez.org" target="_blank" rel="noreferrer">Oyez</a>: oral-argument transcripts and
                case facts
              </li>
              <li>
                <a href="http://scdb.la.psu.edu" target="_blank" rel="noreferrer">The Supreme Court Database (SCDB)</a>: outcomes and votes
              </li>
              <li>
                <a href="https://registry.opendata.aws/indian-supreme-court-judgments/" target="_blank" rel="noreferrer">
                  Indian Supreme Court Judgments, AWS Open Data
                </a>{" "}
                (CC-BY-4.0)
              </li>
            </ul>
            <div className="method__totals">
              <div>
                <span>{index.totals.cases.toLocaleString()}</span> cases
              </div>
              <div>
                <span>{compact(index.totals.jevCalls)}</span> Jev calls
              </div>
              <div>
                <span>{compact(index.totals.tokens)}</span> tokens
              </div>
              {index.totals.usd > 0 && (
                <div>
                  <span>${index.totals.usd.toLocaleString(undefined, { maximumFractionDigits: 0 })}</span> spent
                </div>
              )}
            </div>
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
        <div className="footer__mark">
          <span className="pink it">Jev</span> <span className="it dim">v.</span> The Court
        </div>
        <div className="footer__meta">
          <span>Model {props.index.model}</span>
          <span>Data generated {fmtDate(props.index.generatedAt)}</span>
          {props.source === "mock" && <span className="badge">Preview data: synthetic numbers</span>}
          <span>An experiment with TypeSafe’s Jev. Not legal advice. Not affiliated with any court.</span>
        </div>
      </div>
    </footer>
  );
}
