import "@fontsource-variable/newsreader/opsz.css";
import "@fontsource-variable/newsreader/opsz-italic.css";
import "@fontsource-variable/libre-franklin/wght.css";
import "@fontsource-variable/libre-franklin/wght-italic.css";
import "@fontsource/unifrakturmaguntia/400.css";
import "@fontsource-variable/jetbrains-mono/wght.css";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { applyTheme, initialTheme } from "./lib/theme";

applyTheme(initialTheme());
const el = document.getElementById("root")!;
// reuse the root across HMR updates
const w = window as unknown as { __jevRoot?: ReturnType<typeof createRoot> };
const root = (w.__jevRoot ??= createRoot(el));
root.render(<App />);
