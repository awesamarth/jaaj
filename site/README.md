# Jev v. The Court: site

Single-page React app served by `Bun.serve` (HTML import, HMR in dev).

```sh
bun run site        # = bun --hot site/server.ts   (PORT env, default 3000)
bun run mock        # regenerate data/site-mock/ (synthetic, contract-conformant)
```

Data: the server serves `data/site/` when `data/site/index.json` exists, else `data/site-mock/`.
It checks on every request, so a fresh export shows up without a restart. All `/data/*` responses are `no-store`,
and carry `X-Data-Source: real|mock`. With mock data the UI shows a "Preview data" badge.

Routes: `/` app · `/data/*` JSON · `/ledger/` (index of `ledger/*.sha256` → `[{file, sha256, sealedAt, count}]`) ·
`/ledger/<file>` (verbatim bytes, so the published hash verifies) · `/og.png` social card.

Deep link a replay: `/#case=<case id>` (e.g. `/#case=us-2024-23-477`). It autoplays and scrolls to the stage.

Layout:
- `site/server.ts`: server
- `site/index.html`, `site/app/main.tsx`, `site/app/App.tsx`, `site/app/styles.css`
- `site/app/components/*`: Hero (ambient curve), Replay (chart, ticker, bench, unseal stamp, controls),
  Scoreboard (+ India subsets), Calibration, Gallery, Justices, Memo, Live (ledger + receipts), India, Method/Footer
- `site/app/lib/data.ts` (loading, curated picks), `site/app/lib/util.ts` (format, hooks)
- `site/mock/generate.ts`: mock data
- `site/tools/shot.ts`: real-time headless-Chrome screenshots via CDP; also reports console errors
  - `bun site/tools/shot.ts --w 1440 --h 900 --out /tmp/x --at top,replay,scoreboard`
  - `bun site/tools/shot.ts --w 390 --h 844 --mobile --out /tmp/x --hash case=us-2024-23-477 --replayAt 5000,60000`
  - `--full` for a full-page capture
- `site/public/og.png`: social card (1200×630). To regenerate after new data:
  `bun site/tools/shot.ts --w 1200 --h 630 --out /tmp/og --at none --wait 400 --dwell 3200 --eval '<hide .nav/.hero__ctas/.ambient>'`,
  then copy `/tmp/og-none.png` to `site/public/og.png`.

## Video clips for X

```sh
bun site/tools/clip.ts us-2024-23-477 [more ids] [--formats square,landscape,portrait] [--hold 3] [--fps 30]
```
Writes `clips/<id>-<layout>-<WxH>.mp4` (square 1080×1080, landscape 1920×1080, portrait 1080×1350):
H.264 High, yuv420p (limited range, bt709), +faststart, 30 fps, ~28 s, about 40 s to render each. The site must be running.

How it works: it opens `/#case=<id>&clip=<layout>` (clip mode renders only the replay card, with no nav or controls). It injects a
virtual clock before the page scripts run (timers, rAF, `performance.now`, `Date.now`) and pins every CSS/Web animation to it.
Each frame advances exactly 1/30 s and is then screenshotted via CDP, so the motion is smooth and
deterministic no matter how slow the capture is. The clip plays for about 1 s on the facts, then each argument chunk for 1.1–1.7 s (about 21 s total),
then the UNSEALED stamp, the verdict and the votes, then holds for `--hold` seconds.
You can preview a layout in a normal browser at e.g. `http://localhost:3000/#case=us-2024-23-477&clip=square` (size the window to 720×720).
