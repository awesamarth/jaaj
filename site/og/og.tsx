// Social card (1200×630). Render with: chrome --headless --screenshot --window-size=1200,630 http://localhost:3000/og
import "@fontsource-variable/newsreader/opsz.css";
import "@fontsource-variable/libre-franklin/wght.css";
import "@fontsource/unifrakturmaguntia/400.css";
import "../app/styles.css";
import "./og.css";
import { createRoot } from "react-dom/client";

const STATS: [string, string, boolean][] = [
  ["79%", "Jev on the 119 most recent cases", true],
  ["67%", "Always picking the petitioner", false],
  ["84%", "Jev on all 664 U.S. cases", false],
  ["905", "Cases from the U.S. and India", false],
];

function Card() {
  return (
    <div className="og">
      <div className="og__top">
        <span>Vol. I, No. 1</span>
        <span>December 20, 2026</span>
        <span>Real cases. Rulings hidden.</span>
      </div>
      <div className="og__plate">
        <span className="nameplate nameplate--a">
          <span className="nameplate__jev">Jev</span>
          <span className="nameplate__v">v.</span>
          <span className="nameplate__court">The Court</span>
        </span>
      </div>
      <div className="og__rule" />
      <div className="og__kicker">The experiment</div>
      <h1 className="og__head">AI correctly predicts 79% of Supreme Court rulings</h1>
      <div className="og__stats">
        {STATS.map(([n, l, pink]) => (
          <div key={l} className="og__stat">
            <div className={`og__n ${pink ? "is-pink" : ""}`}>{n}</div>
            <div className="og__l">{l}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

// tweet card: the bill (1200×675)
function Cost() {
  const rows: [string, string][] = [
    ["Cases", "905"],
    ["Jev calls", "11,339"],
    ["Tokens read", "106 million"],
    ["Price", "$0.021 per million tokens"],
  ];
  return (
    <div className="og og--cost">
      <div className="og__top">
        <span className="nameplate nameplate--a og__np">
          <span className="nameplate__jev">Jev</span>
          <span className="nameplate__v">v.</span>
          <span className="nameplate__court">The Court</span>
        </span>
        <span>The bill</span>
      </div>
      <div className="cost">
        <div className="cost__left">
          <div className="og__kicker">Total cost of the experiment</div>
          <div className="cost__big">$2.23</div>
          <div className="cost__sub">to run 905 Supreme Court cases through Jev, one part of the argument at a time.</div>
        </div>
        <dl className="cost__rows">
          {rows.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
          <div className="cost__total">
            <dt>Total</dt>
            <dd>$2.23</dd>
          </div>
        </dl>
      </div>
    </div>
  );
}

const card = new URLSearchParams(location.search).get("card");
createRoot(document.getElementById("og")!).render(card === "cost" ? <Cost /> : <Card />);
document.fonts.ready.then(() => document.documentElement.setAttribute("data-ready", "1"));
