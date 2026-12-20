# Indian Supreme Court data: sources and findings

Verified 2026-12-20 via curl. Not verified: anything marked (unverified).

## 1. AWS Open Data: Indian Supreme Court Judgments (best option for bulk + post-2025)

- Registry: https://registry.opendata.aws/indian-supreme-court-judgments/
- Repo: https://github.com/vanga/indian-supreme-court-judgments (README + dataset_sizes.csv)
- Bucket: `s3://indian-supreme-court-judgments` (region ap-south-1). Public, no account needed.
- License: CC-BY-4.0. Source: ecourts / scr.sci.gov.in via Dattam Labs. Bi-monthly updates. ~35K English judgments, 1950 to present.
- Access (aws CLI is NOT installed on this machine; use HTTP instead):
  - CLI: `aws s3 ls s3://indian-supreme-court-judgments/data/tar/ --no-sign-request`
  - HTTP: `https://indian-supreme-court-judgments.s3.amazonaws.com/<key>`
  - Listing via HTTP: `curl -s "https://indian-supreme-court-judgments.s3.amazonaws.com/?list-type=2&prefix=data/tar/year=2025/english/&delimiter=/"`

### Layout
```
data/tar/year=YYYY/english/english.tar (or part-*.tar when >1GB) + english.index.json
data/tar/year=YYYY/regional/regional.tar + regional.index.json
data/pdf/year=YYYY/english/<case>.pdf          (individual objects, avoid bulk sync)
metadata/parquet/year=YYYY/metadata.parquet    (one row per judgment)
metadata/tar/year=YYYY/metadata.tar + metadata.index.json
metadata/json/year=YYYY/<case>.json            (individual objects)
```
Text: the sources are PDFs. No plain-text or JSON full text is provided. You need PDF-to-text (`pdftotext`, which is installed at /opt/homebrew/bin/pdftotext).

### Parquet schema (metadata.parquet, verified on 2025: 897 rows)
title, petitioner, respondent, description, judge, author_judge, citation, case_id, cnr, decision_date (DD-MM-YYYY string), disposal_nature, court, available_languages, raw_html, path, nc_display, scraped_at, year

Key fields:
- `disposal_nature` IS the ground-truth outcome field. Values observed in 2025:
  Appeal(s) allowed 418, Dismissed 193, Disposed off 152, (blank) 47, Case Partly allowed 41, Case Allowed 19, Directions issued 18, Reference answered 4, Rejected 3, Matter referred to larger bench 2.
  Caveats: "Disposed off" is ambiguous (drop it or map it to none). Blank rows need dropping. "Appeal(s) allowed" / "Case Allowed" / "Dismissed" / "Rejected" are the main labels. Partly allowed is its own class.
- `path` is the file stem, e.g. `2025_1_81_92` -> PDF `2025_1_81_92_EN.pdf`. Use it to join metadata to the tar member name.
- `petitioner`/`respondent` give party roles, usable as "who is appellant".
- `judge`, `author_judge`: bench.
- `citation` ([2025] 1 S.C.R. 81), `case_id` (2025 INSC 24), `cnr`, `decision_date`, `court`.
- Missing: case type (Civil/Criminal Appeal, SLP, etc.) is NOT a separate column. Extract it from the PDF title line ("CIVIL APPELLATE JURISDICTION: Civil Appeal No. 47 of 2025") or from case_id/title.

Sample file: `data/samples/india/parquet/year=2025/metadata.parquet` (969 KB, full 2025 metadata).

### Sizes
- 2024 parquet: 895 KB. 2025 parquet: 970 KB.
- 2025 english.tar: 176.9 MB (897 files). Full 2025 index: `data/tar/year=2025/english/english.index.json` (30 KB).
- Total corpus ~52 GB (see dataset_sizes.csv for each year). Approx 1950-1990 small (<1 GB/yr), recent years roughly 1-2 GB/yr in English.

### Partial download trick (used for sample)
HTTP range request on the tar (works, no full download):
```
curl -s -r 0-3000000 -o head.tar https://indian-supreme-court-judgments.s3.amazonaws.com/data/tar/year=2025/english/english.tar
tar -xf head.tar -C <new-empty-dir> 2025_1_81_92_EN.pdf
```
(A truncated tar still extracts complete leading members. The last member gives "Truncated input file", which is harmless.)

Sample PDFs in `data/samples/india/judgments_2025/`: `2025_1_81_92_EN.pdf` + `.txt`, `2025_1_230_238_EN.pdf` + `.txt`. Total ~300 KB.

## 2. ILDC (Indian Legal Documents Corpus, ACL 2021)

- Paper: Malik et al., "Corpus for Judgment Prediction and Explanation" (arXiv 2105.13562). Could not fetch the abstract (arxiv API blocked from here).
- GitHub `Exploration-Lab/ILDC`: 404 on raw README (main/master). Repo may be private or moved (unverified).
- HF mirrors found (public, MIT): `anuragiiser/ILDC_expert` (has `JPE_HUMAN_EVAL_54.csv` only, no judgments), `jayadityagandham9/ILDC_35k_COMPLETE` (returned "Entry not found").
- Access: I believe ILDC is available on request via a form from the authors (unverified). Check the paper or repo.
- Labels: accepted / rejected (appeal outcome). Covers Supreme Court and Delhi High Court. Years roughly 1947-2019 (unverified).
- Leakage: I believe the final decision paragraph is removed from input documents (unverified). Check before relying on it. Without access you can't confirm.

## 3. Other options

| Source | Access | Content | Notes |
|---|---|---|---|
| IL-TUR (`Exploration-Lab/IL-TUR`, HF) | Gated "auto" (click-through). Requires HF login/token. Not downloadable anonymously (confirmed "restricted"). | 8 tasks incl. CJPE (case judgment prediction explanation), rhetorical role, bail, statute, summarization. Multilingual (en, hi, bn, gu, ml, mr, or, pa, ta, te). Parquet. | License CC-BY-NC-SA-4.0 (non-commercial only). Has `cjpe/` and `bail/` splits. Probably pre-split. Verify the cjpe schema after you get access. |
| PredEx (`L-NLProc/PredEx`, HF) | Public, no gate. Apache-2.0. | `train.csv`, `test.csv`, plus instruction-tuning sets and LLaMA-2 predictions. Columns: `Case Name, Input, Output, Label, Count, Decision_Count`. | Input = FULL judgment text including the court's reasoning. Output includes decision + explanation. So NOT pre-stripped. You must strip before use. Good for labels. |
| `anuragiiser/PREDEX` | Public, MIT | Only `PREDEX_HUMAN_EVAL_50.csv` (50 human-eval rows). | Too small. |
| `vihaannnn/Indian-Supreme-Court-Judgements-Chunked` | Public, MIT | Chunked text + embeddings from SC PDFs. Not labeled. | Not useful for labels. |
| Kaggle `vangap/indian-supreme-court-judgments` | Kaggle account | Older API-scraped version of the same AWS source. | Same data, older. |

Recommendation: no source gives pre-split facts/arguments with a label for free, except via ILDC (gated, unverified). Build your own from AWS + disposal_nature.

## 4. Leakage stripping (SC judgment structure, from sample PDFs)

Typical layout of an English SC judgment PDF (verified in 2025_1_81_92_EN.pdf):
1. Cover/headnote (page 1-2). THIS LEAKS THE OUTCOME. Includes "Result of the case: Appeal allowed." (last line of file) and headnote bullets like "Impugned order set aside." Also headnote keywords ("Dismissed by Trial Court", "Correctness"). Drop the whole headnote block.
2. Caption: "CIVIL APPELLATE JURISDICTION: Civil Appeal No. ... From the Judgment and Order dated ... of the ... High Court". Source of case type and lower court. Safe.
3. Body begins with a bench line (e.g. "S. ABDUL NAZEER, J.") then numbered paragraphs.
4. Facts: numbered paragraphs 1-10 or so. Safe to keep. Note some facts paragraphs describe the lower court's dismissal and ordering ("the District Court dismissed ..."). This is context, not the final decision in this case, so keep it.
5. "Submissions:" / "heard the submissions of counsel" / "X, counsel for the appellant submitted ..." / "Y, counsel for respondent submitted ...". Safe to keep (arguments of each side). The sample has labelled counsel submissions at paragraphs 11-12.
6. Analysis: "We have given our thoughts ...", "Analysis", "Discussion", "Our view". LEAKS REASONING. Strip.
7. Conclusion: "20. Conclusion: In light of the above, we allow the present appeal and set aside the order ...". THIS IS THE OUTCOME. Strip. Also strip the paragraph after (directions, "There shall be no order as to costs").
8. Trailing "Result of the case: ..." and "Headnotes prepared by: ..." after the body. Strip.

Practical split for input (facts + arguments only):
- Keep from the bench/body start (after headnote/caption) up to the first paragraph that matches "Analysis|Discussion|Reasoning|Our view|We have given|we have considered|We have heard|Conclusion|In light of the above" (case-insensitive, numbered paragraph start). Then also remove the trailing "Result of the case" block.
- But "We have heard the submissions" is the boundary for arguments: keep counsel submissions, cut at the first "We have ...|Analysis|Discussion" after the submissions block.

Outcome regex (ground truth, pick one):
- Primary: parquet `disposal_nature` (no regex needed). Map: "Appeal(s) allowed" / "Case Allowed" -> allowed; "Dismissed" / "Rejected" -> dismissed; "Case Partly allowed" -> partly; drop "Disposed off", "Directions issued", blank, others.
- Cross-check in PDF text (last 60 lines): `Result of the case:\s*(.+)` (headnote; very reliable). Also `we (allow|dismiss)\w* the (present )?(appeal|petition)`, `appeal (is )?(allowed|dismissed)`, `partly allowed`.
- Note: the headnote "Result" is present in all sample PDFs, so it's a good consistency check against disposal_nature.

## Recommendation

- Recent post-2025 cases: AWS bucket, current data updated bi-monthly. Fetch `metadata/parquet/year=2026/metadata.parquet` once the year exists (not checked; 2026 listing unverified). Then get 2026 english.tar via the same HTTP pattern, since `data/tar/year=2026/` may not exist yet.
- Large labeled set: AWS metadata (disposal_nature) across 1950-2025 for labels + PDF text. Pick years 2000-2025 for scale. Labels are noisy (blank and "Disposed off" rows). Limit to Appeal(s) allowed / Dismissed / Case Partly allowed for a 3-class task.
- If you need pre-split facts/arguments out of the box and can get HF access: IL-TUR CJPE (CC-BY-NC-SA, non-commercial) or ILDC (form, unverified).
- Avoid PredEx as the training input without stripping (leaks).

## Samples in repo
- `data/samples/india/parquet/year=2025/metadata.parquet` (969 KB)
- `data/samples/india/judgments_2025/2025_1_81_92_EN.{pdf,txt}`, `2025_1_230_238_EN.{pdf,txt}` (~300 KB)
- Total under 2 MB.
