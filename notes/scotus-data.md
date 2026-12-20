# SCOTUS data sources (researched 2026-12-20)

Samples saved: `data/samples/oyez_case_2024_23-191.json` (case detail), `data/samples/oyez_oral_argument_25651.json` (transcript), `data/samples/oyez_list_2025.json` (term list, 60 cases).

## 1. Oyez API (api.oyez.org) — primary source for transcripts + outcomes
Verified working, no auth. Returns JSON.

- List by term: `GET https://api.oyez.org/cases?per_page=100&filter=term:2025` (also `&page=N`). Returns array of case summaries. Term 2025 = 60 cases, 58 argued, 55 decided (last: 25-1083). Note: `timeline` can be `null` on some entries — guard it.
- Case detail: `GET https://api.oyez.org/cases/{term}/{docket}` e.g. `https://api.oyez.org/cases/2024/23-191`.
- Transcript: case.`oral_argument_audio[i].href` -> `GET https://api.oyez.org/case_media/oral_argument_audio/{id}` (e.g. `.../25651`).
  - Top keys: `id, title, media_file, transcript, public_note, unavailable, damaged, display_title`.
  - `media_file[0].href` = mp3 on S3 (ignore for text task).
  - `transcript.sections[]` (each `{start, stop, byte_start, byte_stop, turns[]}`); sections are argument segments (sample: 3 sections, 201 turns in section 0).
  - `transcript.sections[].turns[]` = `{start, stop, speaker, text_blocks[]}`.
  - `turns[].speaker` = `{ID, name, roles, identifier, ...}`.
    - **Justice**: `speaker.roles` is a non-null array with `role_title` "Associate Justice..." / "Chief Justice...", `identifier` e.g. `clarence_thomas`.
    - **Advocate / other**: `speaker.roles` is `null` (e.g. "Adam G. Unikowsky", "Edmund G. LaCour, Jr."). Same `ID` as in case.advocates[].advocate.ID.
  - `turns[].text_blocks[]` = `{start, stop, byte_start, byte_stop, text}`; concatenate text per turn. Text is Oyez-transcribed (leading spaces, no speaker tag). Timestamps in seconds from audio start.
  - Speaker-side for advocates is NOT in the turn; map via case JSON `advocates[]` (`{advocate:{ID,name}, advocate_description: "for the Petitioners" | "for the Respondent" | ...}`) matching on `advocate.ID === speaker.ID`. Also `first_party_label` ("Petitioner") / `second_party_label` ("Respondent") tell the side.
- Case detail JSON (`/cases/2024/23-191`), key paths:
  - Keep as INPUT (non-leaking pre-argument info): `name`, `docket_number`, `term`, `first_party`, `second_party`, `first_party_label`, `second_party_label`, `question` (HTML, `<p>`), `facts_of_the_case` (check — may describe lower court only), `lower_court`, `manner_of_jurisdiction`, `advocates[]`, `timeline` (Granted/Argued dates only), `heard_by`, `location`, `oral_argument_audio[]`.
  - **HIDE / LEAK (outcome-revealing)**:
    - `decisions[]` — `{description, votes[], majority_vote, minority_vote, winning_party, decision_type, href}`. `winning_party` = surname of winner (sample: `"Williams"` for "Williams v. Reed"; first_party is "Nancy Williams, et al."). `votes[].vote` = "majority"/"minority", `votes[].opinion_type`, `votes[].joining`, `votes[].member.name`. `decisions[].description` is a summary that states the holding (LEAK).
    - `timeline` entry with `event: "Decided"` (date) — leaks decision timing; drop from inputs.
    - `conclusion` (likely holding text — check, leak risk), `description` (case summary with holding — LEAK, sample says "A case in which the Court held ...").
    - `written_opinion[]`, `opinion_announcement[]` (dates / titles; "Dissenting opinion" titles reveal dissent), `citation`, `justia_url`, `argument2_url`.
    - `decided_by`, `related_cases`.
- Politeness: no documented rate limit found; no key. Single-threaded with ~1 s delay, cache raw JSON to disk, set a User-Agent. Requests returned 200 quickly from curl.
- Freshness: term 2025 listed with 60 cases, 58 argued, 55 decided as of 2026-12-20; coverage is good for OT2024/OT2025. Decisions appear in Oyez with lag — check `decisions` nonempty before using as label.

## 2. Supreme Court Database (SCDB)
- Site: `https://scdb.la.psu.edu/` (PSU; `scdb.wustl.edu` returned no response in probe, treat as mirror/older).
- Latest release page confirmed: `https://scdb.la.psu.edu/data/2026-release-01/` ("Release 01", 2026). Coverage presumably through OT2024 (decided by mid-2025) — **verify** by inspecting the CSV.
- File names: not confirmed (my guessed `SCDB_2026_01_caseCentered_Citation.csv.zip` returned 404). Get exact links from the release page's download section (the HTML is JS-heavy; grep for `.csv` returned nothing — open the page in a browser or check the `data/` folder listing). Standard naming is `SCDB_<YYYY>_<rel>_caseCentered_Citation.csv.zip` and `SCDB_<YYYY>_<rel>_justiceCentered_Citation.csv.zip`.
- Key fields (SCDB codebook):
  - `caseId` (e.g. `1980-001`), `docketId`, `docket` (docket number like `23-191`? — usually docket in `docket` field, format varies), `caseName`, `usCite`, `term`, `dateDecision`.
  - `decisionDirection` (1 = liberal, 2 = conservative, 3 = unspecifiable), `partyWinning` (0 = unknown, 1 = petitioner, 2 = respondent), `caseDisposition` (e.g. 1 affirmed, 2 reversed...), `majVotes`, `minVotes`, `decisionType`, `issue`, `issueArea`, `lawType`, `petitioner`, `respondent`.
  - Justice-centered: `justice`, `justiceName`, `vote`, `direction`, `majority` (1/2).
- Join to Oyez: docket number + term. Normalize: strip whitespace (`"23-191 "` in Oyez has trailing space), compare docket strings and term. Fallback: US cite (`usCite` vs Oyez `citation.volume` + `citation.page` / year) and case name match (`first_party` vs SCDB `petitioner`). SCDB `docket` is the same docket format as Oyez.
- Use SCDB as ground truth for label; cross-check with Oyez `decisions[].winning_party` (surname) and `partyWinning`. Disagreements: prefer SCDB.

## 3. supremecourt.gov transcripts (fallback, freshest)
- Index: `https://www.supremecourt.gov/oral_arguments/argument_transcript/2025` -> HTTP 200.
- PDF pattern: `https://www.supremecourt.gov/oral_arguments/argument_transcripts/{term}/{docket}_{suffix}.pdf`, e.g. `.../2025/25-466_fd9g.pdf` (suffix is a random 4-char code, so **must scrape the index HTML** — grep `argument_transcripts/2025/[^"']+\.pdf`; note the index is an HTML table with `Sripetch v. SEC` etc.).
- Probe: `25-466_fd9g.pdf` -> 200 application/pdf. Good: OT2025 transcripts are posted.
- Pros: Fresh (OT2025 cases, post-cutoff). Cons: PDF parsing, no speaker-side metadata, no outcome labels — labels must come from SCDB (not yet covering OT2025) or Oyez once decided. Pipeline: `pdftotext -layout` then parse speaker tags (`CHIEF JUSTICE ROBERTS:`, `MR. X:`) — speaker tag format is consistent in SCOTUS transcripts.

## 4. Existing datasets
- HuggingFace search "supreme court" finds mostly non-US corpora (India, Israel, Pakistan) and `macadeliccc/US-SupremeCourtVerdicts`, `macadeliccc/US-SupremeCourt-RAG` (unverified — check contents & license before use). Not enough time to verify.
- ConvoKit `supreme-corpus` (Cornell): oral argument transcripts 2005–2012 with speaker metadata; from memory it does NOT include outcomes, so join with SCDB by docket (unverified — check before use).
- GitHub search found nothing useful quickly (search API returned empty for an OR query). Not exhaustively checked.

## Recommended pipeline
1. `fetch-oyez-terms.ts`: for term in [2010..2025], page through `/cases?filter=term:T`; cache to `data/raw/oyez/cases-T.json`. Keep only cases with `decisions.length>0`.
2. `fetch-oyez-detail.ts`: per case `/cases/{term}/{docket}` -> `data/raw/oyez/case/...json` (1 req/s).
3. `fetch-transcripts.ts`: per `oral_argument_audio[].href` -> `data/raw/oyez/audio/{id}.json`.
4. `build-dataset.ts`:
   - Turn list: `sections[].turns[]` -> `{speakerId, speakerName, role: justice|advocate, side: petitioner|respondent|null, start, stop, text}`.
   - Advocate side from `advocates[]` (ID match) or from `advocate_description`.
   - Labels from SCDB: `partyWinning` (1 petitioner / 2 respondent), `decisionDirection`, `majVotes`/`minVotes`. Fallback Oyez `decisions[].winning_party`.
   - Split by case; chunk by turns (or by N tokens) carrying `case_id, term, docket`.
5. For OT2025 cases not yet in SCDB: use supremecourt.gov PDFs for transcripts; wait for SCDB 2027 release or Oyez decisions for labels, or hold out as true out-of-sample test (post-training-cutoff).
6. Strip leak fields before any model input: `decisions`, `description`, `conclusion`, `timeline[Decided]`, `written_opinion`, `opinion_announcement`, `citation`, `justia_url`, `argument2_url`, plus any transcript text that includes the outcome (check last turn of each argument and "Opinion" text, rarely present).

## Caveats
- Oyez `oral_argument_audio` text is machine/crowd transcription; quality varies. Timestamps are useful for chunking.
- Oyez may lag SCDB on coverage; reconcile docket numbers with trimming.
- Verify SCDB CSV link and columns before building the join.
