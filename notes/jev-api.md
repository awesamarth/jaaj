# TypeSafe Jev API notes (researched 2026-12-20)

Docs: https://docs.typesafe.ai (append `.md` to any page for markdown; /llms.txt index; OpenAPI at https://api.typesafe.ai/openapi.json)

## 1. Endpoint / auth / schema
- `POST https://api.typesafe.ai/v1/systemone` (US-only: `https://api.us.typesafe.ai`, 1.1x price). `GET /v1/models` lists models.
- Headers: `Authorization: Bearer $TYPESAFE_API_KEY`, `Content-Type: application/json`. Optional `Content-Encoding: gzip|zstd`.
- Body: `{model, state, questions:{<id>:{type, instructions, criteria}}, assets?}`. `state` = string | object | array (JSON). Question ids are NOT shown to the model. All questions share one state and are answered independently, in parallel.
- Choice: `{type:"choice", instructions, criteria:{optionName: "description"|null}}` (<=255 options).
  Response: `{type:"choice", choice, confidence, probabilities:{opt:p}}`
- Noul: `{type:"noul", instructions:"yes/no question OR a statement to judge", criteria?:{true:"..",false:".."}}`.
  Response: `{type:"noul", noul: P(yes/true)}` (no confidence field).
- Score also exists (ordered levels; `score`, `legend`, `probabilities`, `confidence`). Box = images.
- Response envelope: `{model, answers:{id:...}, usage:{input_tokens, output_tokens}}`.

Working example (verified):
```json
{"model":"jev-1.16.0",
 "state":{"case":"Toy v. Example","argument_excerpt":[{"speaker":"Justice B","text":"That seems a strong fact for you."}]},
 "questions":{
  "winner":{"type":"choice","instructions":"Which party will the Court rule for?",
            "criteria":{"petitioner":"The Court rules for the petitioner","respondent":"The Court rules for the respondent"}},
  "pet_wins":{"type":"noul","instructions":"The Court will rule in favor of the petitioner."}}}
```
Raw response (real):
```json
{"model":"jev-1.16.0","answers":{"winner":{"type":"choice","choice":"petitioner","confidence":1,"probabilities":{"petitioner":1,"respondent":0}},"pet_wins":{"type":"noul","noul":0.62}},"usage":{"input_tokens":477,"output_tokens":58}}
```
HTTP 200 in ~360 ms for ~480 tokens.

## 2. Limits / pricing
- Context (default): 64k tokens per-request (state + all questions), 32k per-question (state + one question). No cap on question count beyond these.
  Long context: header `TypeSafe-Danger-Zone-Long-Context: true` -> 262k both; same per-token price; slower/less accurate when long.
- Body <= 32 MiB, JSON nesting <= 64, finite numbers only. 400 `max_tokens_exceeded` if over context.
- Price: input tokens only, output free. jev-1.16.0: $0.021/Mtok until 2026-12-31 UTC, then $0.042/Mtok ($42/Btok). Trivial cost: a 30k-token call ≈ $0.001.
- Rate limits: per organization, tokens/sec + requests/sec, numbers only in console (https://console.typesafe.ai/rate-limits); 429 -> back off w/ retry-after; 529 overloaded -> retry. Increase form on support.typesafe.ai.
- Latency: ~0.35 s small request; extra questions barely add latency.

## 3. SDK
- `@typesafe-ai/sdk` (v0.7.0 installed in project; docs say Node 22+). API: `new TypeSafeClient({apiKey?, model?, defaultHeaders?})` (reads TYPESAFE_API_KEY), `client.systemOne({state, questions})`, helpers `choice(instr, {opt:null|desc})`, `noul(instr)`, `score`, `box`; result `.answers.x.choice/.noul/.probabilities`. Retries built in.
- **GOTCHA: under Bun 1.3.14 the SDK threw `TypeError: Body already used` (ERR_BODY_ALREADY_USED) in parseBody** (my call used cast `as any` ctor opts; same error likely irrespective). Raw `fetch` works fine under Bun -> recommend plain fetch + own retry (429/529 exp. backoff) + local types. Could retry SDK with a custom `fetch` or under Node.
- Python SDK: `typesafe_sdk` (not needed).

## 4. Models
- `jev-1.16.0` (Dec 16 2026, LTSafe, supported to >=Dec 2028), `jev-1.14.0` (Oct 2026), `jev-1.13.0`. Aliases: `jev-latest`->jev-1.14.0, `jev-preview`->jev-1.16.0. Pin a versioned id; probabilities shift between versions.
- **Training data cutoff: NOT documented anywhere** (searched docs). Must assume any case up to ~2025 could be memorized; probe empirically (e.g. ask Noul about known outcomes with no transcript) and prefer post-2026 / recent undecided cases or anonymize names/dates to test leakage.

## 5. State / prompting best practices
- No separate "context/system prompt" field. Only `state` (shared) + per-question `instructions`/`criteria`. Instructions/criteria can also be objects/arrays (structured).
- Use an object for state with descriptive keys (e.g. `{case_summary, question_presented, transcript_so_far:[{speaker,text}]}`). Put content in state, judgments in questions.
- Write literal, exact instructions; Jev reads literally. Put boundary cases in criteria. Avoid double negatives/indirection. No arithmetic/date comparison/counting in model.
- Choice: option order can bias toward the first option -> run both orders and average. Describe each option in `criteria`. "None of the above" works poorly; use companion Noul instead.
- Large state w/ irrelevant text hurts accuracy -> filter. Noul thresholds: 0.7 yes/0.3 no suggested; Choice has `confidence` derived from spread of probabilities (flat = low).
- Fan-out: put all questions (per-justice Noul/Choice, overall Choice) in ONE request per chunk; extra questions cost tokens only (each question adds its tokens; state counted once per question in 32k limit).
- Probabilities are trained to be calibrated (but not guaranteed per-answer). Outputs saturate to 0/1 often for Choice (observed 1.0/0.0 on toy).
