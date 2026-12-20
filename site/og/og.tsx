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

createRoot(document.getElementById("og")!).render(<Card />);
document.fonts.ready.then(() => document.documentElement.setAttribute("data-ready", "1"));
