// Record a Replay as an MP4 for X/Twitter.
//
//   bun site/tools/clip.ts us-2024-23-477                       # square + landscape + portrait into clips/
//   bun site/tools/clip.ts us-2024-23-477 --formats square --hold 3 --url http://localhost:3000
//
// How: headless Chrome opens /#case=<id>&clip=<layout>. Before any page script runs we install a
// virtual clock (setTimeout/setInterval/rAF/performance.now/Date.now) and pin every CSS/Web animation to
// it. Each video frame advances the clock by exactly 1/fps, lets React commit, then screenshots via CDP.
// Frames stream straight into ffmpeg (H.264 High, yuv420p, +faststart). Output is deterministic and smooth
// regardless of how long each screenshot takes.
import { spawn } from "bun";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

const argv = process.argv.slice(2);
const ids = argv.filter((a, i) => !a.startsWith("--") && !(argv[i - 1] ?? "").startsWith("--"));
const opt = (k: string, d: string) => {
  const i = argv.indexOf(`--${k}`);
  return i >= 0 && argv[i + 1] ? argv[i + 1]! : d;
};
if (!ids.length) {
  console.error("usage: bun site/tools/clip.ts <case-id> [more ids] [--formats square,landscape,portrait] [--fps 30] [--hold 3]");
  process.exit(1);
}
const BASE = opt("url", "http://localhost:3000/");
const FPS = Number(opt("fps", "30"));
const HOLD = Number(opt("hold", "3")); // seconds held on the verdict after it has animated in
const OUT = opt("out", join(import.meta.dir, "../../clips"));
const THEME = opt("theme", "light") === "dark" ? "dark" : "light";
const FORMATS = opt("formats", "square,landscape,portrait").split(",") as Layout[];
const FFMPEG = "/opt/homebrew/bin/ffmpeg";
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
mkdirSync(OUT, { recursive: true });

type Layout = "square" | "landscape" | "portrait";
// CSS viewport × 1.5 device pixel ratio = output pixels
const SIZES: Record<Layout, { w: number; h: number; tag: string }> = {
  square: { w: 720, h: 720, tag: "1080x1080" },
  landscape: { w: 1280, h: 720, tag: "1920x1080" },
  portrait: { w: 720, h: 900, tag: "1080x1350" },
};
const DPR = 1.5;

// Installed via Page.addScriptToEvaluateOnNewDocument (runs before the app's own scripts).
const VCLOCK = `(() => {
  let now = 0, seq = 1;
  const epoch = Date.now();
  const timers = new Map(), rafs = new Map();
  const realDateNow = Date.now.bind(Date);
  window.setTimeout = (fn, ms, ...a) => { const i = seq++; timers.set(i, { t: now + Math.max(0, +ms || 0), fn, a, s: i }); return i; };
  window.setInterval = (fn, ms, ...a) => { const i = seq++; const iv = Math.max(1, +ms || 0); timers.set(i, { t: now + iv, fn, a, iv, s: i }); return i; };
  window.clearTimeout = window.clearInterval = (i) => { timers.delete(i); };
  window.requestAnimationFrame = (fn) => { const i = seq++; rafs.set(i, fn); return i; };
  window.cancelAnimationFrame = (i) => { rafs.delete(i); };
  performance.now = () => now;
  Date.now = () => epoch + now;
  const starts = new WeakMap();
  const syncAnimations = () => {
    for (const a of document.getAnimations()) {
      if (!starts.has(a)) { starts.set(a, now); try { a.pause(); } catch {} }
      try { a.currentTime = now - starts.get(a); } catch {}
    }
  };
  const yieldReal = () => new Promise((r) => { const ch = new MessageChannel(); ch.port1.onmessage = () => r(); ch.port2.postMessage(0); });
  const run = (fn, a) => { try { typeof fn === "function" ? fn(...(a || [])) : (0, eval)(fn); } catch (e) { console.error(e); } };
  window.__vclock = {
    now: () => now,
    async advance(ms) {
      const target = now + ms;
      for (let guard = 0; guard < 10000; guard++) {
        let best = null;
        for (const [i, t] of timers) if (t.t <= target && (!best || t.t < best[1].t || (t.t === best[1].t && t.s < best[1].s))) best = [i, t];
        if (!best) break;
        const [i, t] = best;
        now = Math.max(now, t.t);
        if (t.iv) t.t += t.iv; else timers.delete(i);
        run(t.fn, t.a);
        await yieldReal();
      }
      now = target;
      const cbs = [...rafs.values()]; rafs.clear();
      for (const cb of cbs) run(cb, [now]);
      // let React commit + flush passive effects (it schedules via MessageChannel)
      for (let k = 0; k < 4; k++) await yieldReal();
      syncAnimations();
      return now;
    },
    sync: syncAnimations,
  };
})();`;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function openChrome() {
  const port = 9800 + Math.floor(Math.random() * 400);
  const proc = spawn(
    [CHROME, "--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=/tmp/jev-clip-${port}`, "--hide-scrollbars", "--no-first-run", "--force-color-profile=srgb", "about:blank"],
    { stderr: "ignore", stdout: "ignore" },
  );
  let page: any;
  for (let i = 0; i < 60 && !page; i++) {
    try {
      page = ((await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()) as any[]).find((t) => t.type === "page");
    } catch {}
    if (!page) await sleep(150);
  }
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let id = 0;
  const pending = new Map<number, (v: any) => void>();
  const errors: string[] = [];
  ws.onmessage = (ev) => {
    const m = JSON.parse(String(ev.data));
    if (m.id && pending.has(m.id)) {
      pending.get(m.id)!(m.error ? { __error: m.error } : m.result);
      pending.delete(m.id);
    } else if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
    else if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") errors.push(m.params.args.map((a: any) => a.value ?? a.description).join(" "));
  };
  const send = (method: string, params: any = {}) =>
    new Promise<any>((r) => {
      const i = ++id;
      pending.set(i, r);
      ws.send(JSON.stringify({ id: i, method, params }));
    });
  const evaluate = async (expression: string) => {
    const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (r?.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? "eval failed");
    return r?.result?.value;
  };
  return { send, evaluate, errors, close: () => (ws.close(), proc.kill()) };
}

async function record(caseId: string, layout: Layout) {
  const { w, h, tag } = SIZES[layout];
  const short = caseId.replace(/^us-\d{4}-/, "").replace(/^in-/, "in-");
  const file = join(OUT, `${caseId}-${layout}${THEME === "dark" ? "-dark" : ""}-${tag}.mp4`);
  const cr = await openChrome();
  await cr.send("Runtime.enable");
  await cr.send("Page.enable");
  await cr.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: DPR, mobile: false });
  await cr.send("Page.addScriptToEvaluateOnNewDocument", { source: VCLOCK });
  const url = `${BASE.replace(/\/$/, "")}/#case=${encodeURIComponent(caseId)}&clip=${layout}&theme=${THEME}`;
  await cr.send("Page.navigate", { url });

  // wait (in real time) for data, fonts and the chart to be on screen
  for (let i = 0; i < 100; i++) {
    const ready = await cr.evaluate(
      `!!(window.__vclock && document.querySelector('.clipframe .rchart svg') && document.fonts.status === 'loaded' && window.__clipState)`,
    ).catch(() => false);
    if (ready) break;
    await sleep(100);
  }
  await cr.evaluate("document.fonts.ready.then(() => true)");
  await sleep(300); // layout settle (ResizeObserver is real-time)

  const ff = spawn(
    [
      FFMPEG, "-y", "-loglevel", "error",
      "-f", "image2pipe", "-framerate", String(FPS), "-c:v", "mjpeg", "-i", "-",
      "-c:v", "libx264", "-profile:v", "high", "-preset", "slow", "-crf", "17", "-tune", "animation",
      "-pix_fmt", "yuv420p", "-r", String(FPS), "-movflags", "+faststart",
      "-vf", `scale=${Math.round(w * DPR)}:${Math.round(h * DPR)}:flags=lanczos:in_range=full:out_range=limited,format=yuv420p`,
      "-color_range", "tv", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
      file,
    ],
    { stdin: "pipe", stderr: "inherit" },
  );

  const dt = 1000 / FPS;
  let frames = 0, unsealedAt = -1;
  const holdFrames = Math.round((1.6 + HOLD) * FPS); // verdict/bench reveal (~1.6 s) + hold
  const maxFrames = 60 * FPS;
  const t0 = performance.now();
  while (frames < maxFrames) {
    await cr.evaluate(`window.__vclock.advance(${dt})`);
    const shot = await cr.send("Page.captureScreenshot", { format: "jpeg", quality: 94, optimizeForSpeed: false });
    if (shot.__error) throw new Error(JSON.stringify(shot.__error));
    ff.stdin.write(Buffer.from(shot.data, "base64"));
    frames++;
    if (unsealedAt < 0) {
      const st = await cr.evaluate("window.__clipState && window.__clipState.unsealed");
      if (st) unsealedAt = frames;
    } else if (frames - unsealedAt >= holdFrames) break;
    if (frames % (FPS * 5) === 0) process.stdout.write(`  ${layout}: ${(frames / FPS).toFixed(0)}s of video\r`);
  }
  ff.stdin.end();
  await ff.exited;
  cr.close();
  const secs = frames / FPS;
  console.log(
    `✓ ${file}  ${tag} · ${secs.toFixed(1)}s · ${frames} frames · rendered in ${((performance.now() - t0) / 1000).toFixed(0)}s` +
      (unsealedAt < 0 ? "  (warning: never unsealed)" : "") +
      (cr.errors.length ? `\n  page errors: ${[...new Set(cr.errors)].slice(0, 3).join(" | ")}` : ""),
  );
  void short;
  return file;
}

for (const id of ids) for (const f of FORMATS) await record(id, f);
