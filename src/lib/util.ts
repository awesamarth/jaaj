import { mkdir } from "node:fs/promises";
import { dirname } from "node:path";

export const ROOT = new URL("../../", import.meta.url).pathname;
export const p = (...parts: string[]) => ROOT + parts.join("/");

export async function readJson<T>(path: string): Promise<T | null> {
  const f = Bun.file(path);
  return (await f.exists()) ? ((await f.json()) as T) : null;
}

export async function writeJson(path: string, data: unknown, pretty = false) {
  await mkdir(dirname(path), { recursive: true });
  await Bun.write(path, JSON.stringify(data, null, pretty ? 2 : 0));
}

/** GET JSON with disk cache + politeness delay. */
let lastFetch = 0;
export async function cachedJson<T>(url: string, cachePath: string, minGapMs = 700): Promise<T> {
  const hit = await readJson<T>(cachePath);
  if (hit !== null) return hit;
  for (let attempt = 0; ; attempt++) {
    const wait = lastFetch + minGapMs - Date.now();
    if (wait > 0) await Bun.sleep(wait);
    lastFetch = Date.now();
    try {
      const res = await fetch(url, { headers: { "User-Agent": "jev-v-court research (local, polite)" } });
      if (!res.ok) throw new Error(`${res.status} ${url}`);
      const json = (await res.json()) as T;
      await writeJson(cachePath, json);
      return json;
    } catch (e) {
      if (attempt >= 4) throw e;
      await Bun.sleep(2000 * (attempt + 1));
    }
  }
}

/** Run fn over items with bounded concurrency. */
export async function pool<T, R>(items: T[], n: number, fn: (x: T, i: number) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]!, i);
      }
    }),
  );
  return out;
}

export const stripHtml = (s: string | null | undefined) =>
  (s ?? "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&rsquo;|&lsquo;/g, "'")
    .replace(/&ldquo;|&rdquo;/g, '"')
    .replace(/\s+/g, " ")
    .trim();

/** rough token estimate */
export const toks = (s: string) => Math.ceil(s.length / 4);
