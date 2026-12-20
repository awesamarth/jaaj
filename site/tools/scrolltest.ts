// Regression test for the replay scroll jump.
// Opens the page, clicks a case card in a given section, then samples scrollY and the stage's
// top edge every 100 ms while the replay plays. After the initial scroll settles, both must stay put.
// usage: bun site/tools/scrolltest.ts [--w 1440 --h 900] [--from parted|replay|search] [--shot /tmp/x.png]
import { spawn } from "bun";

const arg = (k: string, d: string) => {
  const i = process.argv.indexOf(`--${k}`);
  return i >= 0 ? process.argv[i + 1]! : d;
};
const W = Number(arg("w", "1440")),
  H = Number(arg("h", "900"));
const from = arg("from", "parted");
const shot = arg("shot", "");
const port = 9800 + Math.floor(Math.random() * 150);
const CH = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const proc = spawn([CH, "--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=/tmp/jev-st-${port}`, "--hide-scrollbars", "about:blank"], {
  stderr: "ignore",
  stdout: "ignore",
});
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let page: any;
for (let i = 0; i < 60 && !page; i++) {
  try {
    page = ((await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()) as any[]).find((t) => t.type === "page");
  } catch {}
  await sleep(150);
}
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0;
const pend = new Map<number, (v: any) => void>();
ws.onmessage = (e) => {
  const m = JSON.parse(String(e.data));
  if (m.id && pend.has(m.id)) pend.get(m.id)!(m.result ?? m.error), pend.delete(m.id);
};
const send = (method: string, params: any = {}) =>
  new Promise<any>((r) => {
    const i = ++id;
    pend.set(i, r);
    ws.send(JSON.stringify({ id: i, method, params }));
  });
const ev = async (x: string) => (await send("Runtime.evaluate", { expression: x, awaitPromise: true, returnByValue: true }))?.result?.value;

await send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 1, mobile: W < 700 });
await send("Page.navigate", { url: "http://localhost:3000/" });
for (let i = 0; i < 60; i++) {
  if (await ev(`!!document.querySelector('.stage .rchart svg') && document.fonts.status==='loaded'`)) break;
  await sleep(200);
}
await sleep(800);

if (from === "parted") {
  await ev(`document.getElementById('parted').scrollIntoView(); true`);
  await sleep(900);
  await ev(`document.querySelectorAll('#parted .brief')[1].click(); true`);
} else if (from === "replay") {
  await ev(`document.getElementById('replay').scrollIntoView(); true`);
  await sleep(900);
  await ev(`document.querySelectorAll('.chips .chip')[3].click(); true`);
} else {
  await ev(`document.getElementById('replay').scrollIntoView(); true`);
  await sleep(600);
  await ev(`(()=>{const i=document.querySelector('.search input'); i.focus(); const s=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set; s.call(i,'Callais'); i.dispatchEvent(new Event('input',{bubbles:true})); return true})()`);
  await sleep(300);
  await ev(`document.querySelector('.search__results button').dispatchEvent(new MouseEvent('click',{bubbles:true})); true`);
}

const samples: { t: number; y: number; top: number; h: number; step: string }[] = [];
const t0 = Date.now();
while (Date.now() - t0 < 9000) {
  const v = await ev(
    `(()=>{const s=document.querySelector('.stage'); const r=s.getBoundingClientRect(); return {y:Math.round(scrollY), top:Math.round(r.top), h:Math.round(r.height), step:(document.querySelector('.ticker__count')||{}).textContent||'verdict'}})()`,
  );
  samples.push({ t: Date.now() - t0, ...v });
  await sleep(100);
}
// settled = after smooth scroll finishes (first 1.5 s ignored)
const settled = samples.filter((s) => s.t > 1500);
const ys = new Set(settled.map((s) => s.y)),
  tops = new Set(settled.map((s) => s.top)),
  hs = new Set(settled.map((s) => s.h));
const steps = [...new Set(samples.map((s) => s.step))];
console.log(`${W}x${H} from=${from}: steps seen ${steps.length} (${steps.slice(0, 3).join(" | ")} …)`);
console.log(`  scrollY values after settle: ${[...ys].join(", ")}`);
console.log(`  stage top values:            ${[...tops].join(", ")}`);
console.log(`  stage height values:         ${[...hs].join(", ")}`);
const ok = ys.size === 1 && tops.size === 1;
console.log(ok ? "  PASS: no movement" : "  FAIL: page moved during playback");
if (shot) {
  const r = await send("Page.captureScreenshot", { format: "png" });
  await Bun.write(shot, Buffer.from(r.data, "base64"));
  console.log("  shot", shot);
}
ws.close();
proc.kill();
process.exit(ok ? 0 : 1);
