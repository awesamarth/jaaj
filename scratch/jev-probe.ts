// Bun auto-loads .env; key is never printed.
const key = process.env.TYPESAFE_API_KEY;
if (!key) throw new Error("no key");
const state = {
  case: "Toy v. Example",
  question_presented: "Whether a contract signed under a mistaken belief is voidable.",
  argument_excerpt: [
    { speaker: "Justice A", text: "Counsel, the mistake here was unilateral, why should petitioner escape the bargain?" },
    { speaker: "Petitioner's counsel", text: "Because respondent knew of the mistake and stayed silent." },
    { speaker: "Justice B", text: "That seems a strong fact for you." },
  ],
};
const body = {
  model: "jev-1.16.0",
  state,
  questions: {
    winner: { type: "choice", instructions: "Based on the argument so far, which party will the Court rule for?",
      criteria: { petitioner: "The Court rules for the petitioner", respondent: "The Court rules for the respondent" } },
    pet_wins: { type: "noul", instructions: "The Court will rule in favor of the petitioner." },
  },
};
const t = performance.now();
const r = await fetch("https://api.typesafe.ai/v1/systemone", {
  method: "POST",
  headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
  body: JSON.stringify(body),
});
console.log(r.status, `${Math.round(performance.now() - t)}ms`);
console.log(JSON.stringify(await r.json(), null, 2));

// SDK variant
import { choice, noul, TypeSafeClient } from "@typesafe-ai/sdk";
const client = new TypeSafeClient({ apiKey: key, model: "jev-1.16.0" } as any);
const res = await client.systemOne({ state, questions: {
  winner: choice("Which party will the Court rule for?", { petitioner: null, respondent: null }),
  pet_wins: noul("The Court will rule in favor of the petitioner."),
}} as any);
console.log("SDK:", JSON.stringify((res as any).answers));
