// Static build for Cloudflare: dist/ = app bundle + data JSON + ledger (byte-exact) + og.png
// usage: bun site/build.ts
import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "..");
const DIST = join(ROOT, "dist");
rmSync(DIST, { recursive: true, force: true });

const res = await Bun.build({
  entrypoints: [join(import.meta.dir, "index.html")],
  outdir: DIST,
  minify: true,
  sourcemap: "none",
  define: { "process.env.NODE_ENV": '"production"' },
});
if (!res.success) {
  for (const l of res.logs) console.error(l);
  process.exit(1);
}

const data = join(ROOT, "data/site");
if (!existsSync(join(data, "index.json"))) throw new Error("data/site/index.json missing: run bun src/export.ts");
cpSync(data, join(DIST, "data"), { recursive: true });

// ledger: copy files verbatim (hash must verify) + index.json listing (same shape the dev server returns)
const LEDGER = join(ROOT, "ledger");
mkdirSync(join(DIST, "ledger"), { recursive: true });
const list: { file: string; sha256: string; sealedAt?: string; count?: number }[] = [];
for (const f of new Bun.Glob("*.sha256").scanSync(LEDGER)) {
  const [sha256, file] = (await Bun.file(join(LEDGER, f)).text()).trim().split(/\s+/);
  if (!sha256 || !file) continue;
  const bytes = await Bun.file(join(LEDGER, file)).bytes();
  const actual = new Bun.CryptoHasher("sha256").update(bytes).digest("hex");
  if (actual !== sha256) throw new Error(`ledger hash mismatch: ${file}`);
  await Bun.write(join(DIST, "ledger", file), bytes);
  await Bun.write(join(DIST, "ledger", f), await Bun.file(join(LEDGER, f)).bytes());
  const j = JSON.parse(new TextDecoder().decode(bytes));
  list.push({ file, sha256, sealedAt: j.sealed_at ?? j.sealedAt, count: Array.isArray(j.predictions) ? j.predictions.length : undefined });
}
list.sort((a, b) => (b.sealedAt ?? "").localeCompare(a.sealedAt ?? ""));
await Bun.write(join(DIST, "ledger/index.json"), JSON.stringify(list));

cpSync(join(import.meta.dir, "public/og.png"), join(DIST, "og.png"));
await Bun.write(
  join(DIST, "_headers"),
  `/data/*\n  Cache-Control: public, max-age=300\n/ledger/*\n  Cache-Control: no-cache\n/ledger/*.sha256\n  Content-Type: text/plain; charset=utf-8\n`,
);

const n = [...new Bun.Glob("**/*").scanSync(DIST)].length;
console.log(`dist/ built: ${n} files, ledger entries: ${list.length}`);
