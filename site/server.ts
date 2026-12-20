// "Jev v. The Court" site server.
// Serves the React app (HTML import) and the data JSON.
// Data: data/site/ if data/site/index.json exists (real export), else data/site-mock/.
import { existsSync } from "node:fs";
import { join, normalize, sep } from "node:path";
import index from "./index.html";
import og from "./og/og.html";

const ROOT = join(import.meta.dir, "..");
const REAL = join(ROOT, "data/site");
const MOCK = join(ROOT, "data/site-mock");

function dataDir(): { dir: string; source: "real" | "mock" } {
  // checked per request so a fresh export shows up without a restart
  return existsSync(join(REAL, "index.json")) ? { dir: REAL, source: "real" } : { dir: MOCK, source: "mock" };
}

const LEDGER = join(ROOT, "ledger");

async function serveLedger(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const rel = decodeURIComponent(url.pathname.replace(/^\/ledger\/?/, ""));
  if (!rel || rel === "index.json") {
    // index: [{file, sha256, sealedAt, count}] from *.sha256 sidecar files
    const out: { file: string; sha256: string; sealedAt?: string; count?: number }[] = [];
    if (existsSync(LEDGER)) {
      for (const f of new Bun.Glob("*.sha256").scanSync(LEDGER)) {
        const line = (await Bun.file(join(LEDGER, f)).text()).trim();
        const [sha256, file] = line.split(/\s+/);
        if (!sha256 || !file) continue;
        let sealedAt: string | undefined, count: number | undefined;
        try {
          const j = await Bun.file(join(LEDGER, file)).json();
          sealedAt = j.sealed_at ?? j.sealedAt;
          count = Array.isArray(j.predictions) ? j.predictions.length : undefined;
        } catch {}
        out.push({ file, sha256, sealedAt, count });
      }
    }
    out.sort((a, b) => (b.sealedAt ?? "").localeCompare(a.sealedAt ?? ""));
    return Response.json(out, { headers: NO_CACHE });
  }
  const full = normalize(join(LEDGER, rel));
  if (!full.startsWith(LEDGER + sep) || !/\.(json|sha256)$/.test(full) || !existsSync(full)) {
    return new Response("Not found", { status: 404, headers: NO_CACHE });
  }
  // serve bytes verbatim so the published hash verifies
  return new Response(Bun.file(full), {
    headers: { ...NO_CACHE, "Content-Type": full.endsWith(".json") ? "application/json; charset=utf-8" : "text/plain; charset=utf-8" },
  });
}

const NO_CACHE = {
  "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
  Pragma: "no-cache",
  Expires: "0",
};

async function serveData(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const rel = decodeURIComponent(url.pathname.replace(/^\/data\//, ""));
  const { dir, source } = dataDir();
  const full = normalize(join(dir, rel));
  if (!full.startsWith(dir + sep) || !full.endsWith(".json")) {
    return new Response("Not found", { status: 404, headers: NO_CACHE });
  }
  const file = Bun.file(full);
  if (!(await file.exists())) return new Response("Not found", { status: 404, headers: NO_CACHE });
  return new Response(file, {
    headers: {
      ...NO_CACHE,
      "Content-Type": "application/json; charset=utf-8",
      "X-Data-Source": source,
      "Access-Control-Expose-Headers": "X-Data-Source",
    },
  });
}

const port = Number(process.env.PORT ?? 3000);

const server = Bun.serve({
  port,
  routes: {
    "/": index,
    "/og": og,
    "/data/*": serveData,
    "/ledger/": serveLedger,
    "/ledger/*": serveLedger,
    "/og.png": () =>
      new Response(Bun.file(join(import.meta.dir, "public/og.png")), {
        headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=600" },
      }),
  },
  fetch(req) {
    // anything else (e.g. stray paths from shared links) -> app shell redirect
    const url = new URL(req.url);
    if (req.method === "GET" && !url.pathname.includes(".")) return Response.redirect("/" + url.hash, 302);
    return new Response("Not found", { status: 404 });
  },
  development: process.env.NODE_ENV === "production" ? false : { hmr: true, console: true },
});

console.log(`Jev v. The Court → ${server.url}  (data: ${dataDir().source})`);
