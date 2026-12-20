// Real-time screenshots via Chrome DevTools Protocol (no deps).
// Usage: bun site/tools/shot.ts --url http://localhost:3000 --w 1440 --h 900 --out /tmp/jev/d [--mobile] [--wait 2500]
//        [--at "top,replay,scoreboard,..."] [--full] [--hash case=...] [--replayAt 3000,9000,30000]
import { spawn } from "bun";

const args = Object.fromEntries(
  process.argv.slice(2).reduce<[string, string][]>((acc, a, i, arr) => {
    if (a.startsWith("--")) acc.push([a.slice(2), arr[i + 1] && !arr[i + 1]!.startsWith("--") ? arr[i + 1]! : "1"]);
    return acc;
  }, []),
);
const url = (args.url ?? "http://localhost:3000/") + (args.hash ? `#${args.hash}` : "");
const W = Number(args.w ?? 1440), H = Number(args.h ?? 900);
const out = args.out ?? "/tmp/jev/shot";
const mobile = !!args.mobile;
const wait = Number(args.wait ?? 2200);
const port = 9300 + Math.floor(Math.random() * 500);
const CH = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

const proc = spawn([CH, "--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=/tmp/jev-chrome-${port}`, "--hide-scrollbars", "--no-first-run", "about:blank"], { stderr: "ignore", stdout: "ignore" });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let list: any[] = [];
for (let i = 0; i < 50; i++) {
  try {
    list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    if (list.find((t) => t.type === "page")) break;
  } catch {}
  await sleep(150);
}
const page = list.find((t) => t.type === "page");
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0;
const pending = new Map<number, (v: any) => void>();
const logs: string[] = [];
ws.onmessage = (ev) => {
  const m = JSON.parse(String(ev.data));
  if (m.id && pending.has(m.id)) {
    pending.get(m.id)!(m.result ?? m.error);
    pending.delete(m.id);
  } else if (m.method === "Runtime.consoleAPICalled") {
    const t = m.params.type;
    if (t === "error" || t === "warning" || t === "warn") logs.push(`[${t}] ` + m.params.args.map((a: any) => a.value ?? a.description).join(" "));
  } else if (m.method === "Runtime.exceptionThrown") {
    logs.push("[exception] " + (m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text));
  } else if (m.method === "Log.entryAdded" && m.params.entry.level === "error") {
    logs.push("[log] " + m.params.entry.text + " " + (m.params.entry.url ?? ""));
  }
};
const send = (method: string, params: any = {}) =>
  new Promise<any>((r) => {
    const i = ++id;
    pending.set(i, r);
    ws.send(JSON.stringify({ id: i, method, params }));
  });
const evalJs = async (expr: string) => (await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true }))?.result?.value;

await send("Runtime.enable");
await send("Log.enable");
await send("Page.enable");
await send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: Number(args.scale ?? (mobile ? 2 : 1)), mobile });
if (mobile) await send("Emulation.setTouchEmulationEnabled", { enabled: true });
await send("Page.navigate", { url });
await sleep(wait);
if (args.eval) {
  console.log("eval:", await evalJs(args.eval));
  await sleep(600);
}

async function snap(name: string, sel?: string) {
  // --el: clip the capture to the element (selector = the --at target, or --el value in replay mode)
  const target = sel ?? (typeof args.el === "string" ? args.el : undefined);
  let clip: any;
  if (args.el && target) {
    const pad = Number(args.pad ?? 24);
    const r = await evalJs(`(()=>{const e=document.querySelector(${JSON.stringify(target)}); if(!e) return null; const b=e.getBoundingClientRect(); return {x:b.left+scrollX,y:b.top+scrollY,w:b.width,h:b.height};})()`);
    if (r) clip = { x: Math.max(0, r.x - pad), y: Math.max(0, r.y - pad), width: r.w + pad * 2, height: r.h + pad * 2, scale: 1 };
  }
  const r = await send("Page.captureScreenshot", clip ? { format: "png", clip, captureBeyondViewport: true } : { format: "png" });
  await Bun.write(`${out}-${name}.png`, Buffer.from(r.data, "base64"));
  console.log(`${out}-${name}.png`);
}

if (args.replayAt) {
  const times = args.replayAt.split(",").map(Number);
  await evalJs(`document.getElementById("stage").scrollIntoView({block:"start"});`);
  let t0 = Date.now();
  for (const t of times) {
    await sleep(Math.max(0, t - (Date.now() - t0)));
    await snap(`replay-${t}`);
  }
} else if (args.full) {
  // scroll through to trigger in-view animations, then capture full page
  const total = await evalJs("document.documentElement.scrollHeight");
  for (let y = 0; y < total; y += H * 0.7) {
    await evalJs(`window.scrollTo(0, ${y})`);
    await sleep(350);
  }
  await sleep(1800);
  await evalJs("window.scrollTo(0,0)");
  await sleep(400);
  const m = await send("Page.getLayoutMetrics");
  const h = Math.ceil(m.cssContentSize.height);
  const r = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true, clip: { x: 0, y: 0, width: W, height: h, scale: 1 } });
  await Bun.write(`${out}-full.png`, Buffer.from(r.data, "base64"));
  console.log(`${out}-full.png (${h}px)`);
} else {
  const at = (args.at ?? "top,replay,scoreboard,calibration,parted,justices,memory,record,india,method").split(",");
  for (const sec of at) {
    if (sec === "none") {}
    else if (sec === "top") await evalJs("window.scrollTo(0,0)");
    else if (sec.startsWith(".") || sec.startsWith("#")) await evalJs(`(()=>{const e=document.querySelector(${JSON.stringify(sec)}); if(e){ e.scrollIntoView({block:"start"}); window.scrollBy(0, -70);} })()`);
    else await evalJs(`(()=>{const e=document.getElementById(${JSON.stringify(sec)}); if(e){ e.scrollIntoView({block:"start"}); window.scrollBy(0, 40);} })()`);
    await sleep(Number(args.dwell ?? 1800));
    await snap(sec.replace(/[^a-z0-9_-]/gi, ""), sec.startsWith(".") || sec.startsWith("#") ? sec : undefined);
  }
}
if (logs.length) console.log("CONSOLE:\n" + [...new Set(logs)].join("\n"));
else console.log("console: clean");
ws.close();
proc.kill();
