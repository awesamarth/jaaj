// Minimal Jev (TypeSafe System One) client: raw fetch + retry.
// The official SDK breaks under Bun ("Body already used"), so we don't use it.

export const MODEL = process.env.JEV_MODEL ?? "jev-1.16.0";
const URL = "https://api.typesafe.ai/v1/systemone";

export type Question =
  | { type: "choice"; instructions: string; criteria: Record<string, string | null> }
  | { type: "noul"; instructions: string; criteria?: { true?: string; false?: string } };

export interface ChoiceAnswer {
  type: "choice";
  choice: string;
  confidence: number;
  probabilities: Record<string, number>;
}
export interface NoulAnswer {
  type: "noul";
  noul: number;
}
export type Answer = ChoiceAnswer | NoulAnswer;

export interface JevResponse {
  model: string;
  answers: Record<string, Answer>;
  usage: { input_tokens: number; output_tokens: number };
}

let totalTokens = 0;
let totalCalls = 0;
export const usage = () => ({ calls: totalCalls, tokens: totalTokens, usd: (totalTokens / 1e6) * 0.021 });

export async function ask(
  state: unknown,
  questions: Record<string, Question>,
  opts: { longContext?: boolean; retries?: number } = {},
): Promise<JevResponse> {
  const key = process.env.TYPESAFE_API_KEY;
  if (!key) throw new Error("TYPESAFE_API_KEY missing (.env)");
  const body = JSON.stringify({ model: MODEL, state, questions });
  const retries = opts.retries ?? 8;
  let delay = 1000;
  for (let attempt = 0; ; attempt++) {
    let res: Response;
    try {
      res = await fetch(URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
          ...(opts.longContext ? { "TypeSafe-Danger-Zone-Long-Context": "true" } : {}),
        },
        body,
        signal: AbortSignal.timeout(120_000),
      });
    } catch (e) {
      if (attempt >= retries) throw e;
      await Bun.sleep(delay);
      delay = Math.min(delay * 2, 30_000);
      continue;
    }
    if (res.ok) {
      const json = (await res.json()) as JevResponse;
      totalCalls++;
      totalTokens += json.usage?.input_tokens ?? 0;
      return json;
    }
    const text = await res.text();
    if ((res.status === 429 || res.status >= 500) && attempt < retries) {
      const ra = Number(res.headers.get("retry-after"));
      await Bun.sleep(ra > 0 ? ra * 1000 : delay);
      delay = Math.min(delay * 2, 30_000);
      continue;
    }
    throw new Error(`Jev ${res.status}: ${text.slice(0, 500)}`);
  }
}

export const noulOf = (a: Answer | undefined) => (a && a.type === "noul" ? a.noul : NaN);
export const probOf = (a: Answer | undefined, opt: string) =>
  a && a.type === "choice" ? (a.probabilities[opt] ?? 0) : NaN;
