# India dataset pipeline (Supreme Court of India, verdict hidden)

Output: **221 clean cases** in `data/cases/in/<id>.json` (CaseFile contract, `src/lib/types.ts`). There are 7 leak-flagged cases in `data/cases/in-excluded/`, with the reason recorded in `meta.leakFlags`.
Source: AWS Open Data "Indian Supreme Court Judgments" (CC-BY-4.0). Labels come from parquet `disposal_nature`.

## How to run (all steps are cached and resumable)
```
bun src/india/fetch.ts        # parquet 2023-2026 + sample + PDFs (data/pdf/year=Y/english/<path>_EN.pdf) + pdftotext -layout
bun src/india/build.ts        # extract -> Jev paragraph refine -> chunk -> data/cases/in/  (use --no-jev for regex-only)
bun src/india/leakcheck.ts    # Jev Noul per chunk/header/whole + regex grep; moves failures to data/cases/in-excluded/
bun src/india/show.ts <id> [--truth]   # read a case
```
Files: `src/india/{fetch,extract,build,jevscore,leakcheck,show}.ts`. Intermediate files are in `data/raw/india/`: `parquet/`, `pdf/`, `txt/`, `sample.json`, `fetch-stats.json`, `build-report.json` (per-case boundary reason, dropped sentences, Jev refine actions), `leakcheck.json`, `leak-cache.json`.
Dependency added: `hyparquet` (pure-JS parquet reader). Jev cost for everything so far: under $0.10.

## Counts at each stage
| stage | count |
|---|---|
| parquet rows (2023 / 2024 / 2025 / 2026) | 856 / 782 / 897 / 277 (2026 exists, through ~Nov 2026) |
| usable binary label (Appeal(s) allowed, Case Allowed → petitioner; Dismissed, Rejected → respondent) | 618 / 513 / 633 / 208 |
| dropped labels | Disposed off, Case Partly allowed, blank, Directions issued, Reference answered, referred to larger bench, IA disposed, Dismissed as withdrawn |
| sampled (all 208 usable 2026 cases + 70 from 2025 + 15 from 2024 + 15 from 2023, seeded shuffle, natural class balance) | 308 |
| PDFs downloaded (individual objects exist for all years; no tar trick needed) + txt | 308 / 308 |
| extraction OK (regex) | 241 |
| skipped at extraction | too little text (<250 words) 43, boundary at para 0–1 18, too few paragraphs 4, too little facts 1, old-format parse fail 1 |
| after Jev paragraph refine | 228 (13 more fell under 250 words after truncation, 2 more under the 80-word facts minimum) |
| Jev leak gate (final) | **221 kept**, 7 excluded |

Excluded by the final gate: `in-2026_6_410_423` (reasoning 0.54), `in-2026_5_210_220` (leak 0.71), `in-2026_9_112_124` (reasoning 0.51), `in-2026_3_448_464` (leak 0.62), `in-2026_8_104_159` (reasoning 0.56), `in-2026_3_45_67` (reasoning 0.52), `in-2026_1_191_205` (reasoning 0.56).

## Final set
- **Label balance:** petitioner (appellant) wins 148 (67%), respondent wins 73 (33%). Dispositions: Appeal(s) allowed 144, Case Allowed 4, Dismissed 73. This is the natural base rate. A constant "allowed" predictor scores 67%, so compare Jev against that.
- **Years:** 2026: 143 (95 P / 48 R), 2025: 58 (41/17), 2024: 12 (6/6), 2023: 8 (6/2).
- **Case types:** Civil Appeal ~129, Criminal Appeal ~83, SLP / Writ Petition ~9. petitionerLabel: Appellant 214, Petitioner 7.
- **Length:** words per case mean 1093, median 827, min 250, p90 2155, max 7395. Chunks: mean 4.8 (4: 153, 5: 26, 6: 19, 7–10: 23).
- **Sections:** `Background`, `Facts`, `Appellant's submissions` / `Petitioner's submissions`, `Respondent's submissions`, `Submissions` (unattributed). Labels look like "Facts 2/3", "App. 1/2", "Resp. 1/1".
- **Submissions present** (also stored in `meta.leakFlags` as `submissions=…`): both sides 57, appellant only 15, respondent only 10, **none 139** (facts/procedural history only).
- `question`: the headnote "Issue for Consideration" when it is neutral (passes a regex for loaded words such as erred, grave, rightly, illegal, held). Otherwise it is "Should the Supreme Court allow this appeal/petition?" (61 cases).
- `bench`: taken from the PDF "[A* and B, JJ.]" line, falling back to parquet/raw_html Coram. 208 two-judge, 13 three-judge.
- `meta.leakFlags`: `submissions=…`, `leakMax=<score>@<chunk>`, `leakWhole`, `reasonMax`, `reasonWhole`, `regex=none`. Kept cases: leakMax mean 0.03 (max 0.26), reasonMax mean 0.10 (max 0.49; 19 cases > 0.3).

## Extraction method (anti-leak layers)
1. **Drop everything before the judgment body.** The cover and headnote block (Issue, Headnotes/Held, Case Law, Acts, Keywords, Appearances) is removed. The body starts after "Judgment / Order of the Supreme Court" (new SCR layout, all 2024–2026 files) or "The Judgment of the Court was delivered by" (old 2023 layout, which also has A–H margin letters stripped). The body ends at "Result of the case" / "Headnotes prepared by".
2. **Clean the page layout.** Remove page headers, running titles, "Digital Supreme Court Reports", footnote blocks and glued footnote markers ("Madras1"), backspace/control characters, ligatures (NFKC), and hyphenation. Paragraphs are split on "N." / "N.N" numbering and headings.
3. **Find the reasoning boundary in one pass.** The text is read as background, then facts, then submissions. The cut is at the first of:
   - an analysis-type heading (Analysis, Discussion, Consideration, Findings, Conclusion, Our view, …);
   - an analysis opener (We have given/considered…, In our view, Having heard…, The short question…, In view of the above, It is well settled…);
   - a court-voice paragraph ("we find/are of the view/may note…", "this Court is of…"; quoted material is ignored);
   - a non-attributed paragraph after counsel submissions began (this is the main "submissions → analysis" switch);
   - "We have heard…" not followed by submissions.

   Some cases are not cut: "Heard counsel" as the very first paragraph, procedural "Hence, the appellant is before this Court", counsel summary lines ("Thus, it was submitted…"), and lower-court headings ("Reasoning of the High Court"). "Issues/Questions" headings are a soft boundary: only issue statements or submissions may follow. **If no boundary is found, the case is skipped.**
4. **Sentence filter on the kept text.** Drop any first-person-plural sentence ("we/our") except procedural "We have heard counsel…". Also drop operative/costs lines, "for the reasons…", and "this Court holds/finds…". Unless counsel-attributed, also drop: present-tense outcome sentences ("appeal deserves to be allowed"), evaluations of the impugned order ("is unsustainable", "erred", "rightly"), "no merit", and similar. Lower-court reporting ("the High Court held/dismissed…") is kept as legitimate context.
5. **Jev paragraph refine (build.ts).** Every kept paragraph is scored with two Nouls: LEAK (the spec question) and REASON ("contains the Supreme Court's own analysis/findings, as opposed to facts, lower-court decisions, submissions"). A flagged prologue paragraph (first two) is dropped; this catches the editorial openers judges like ("Overzealous investigation is as fatal…"). A later paragraph flagged for REASON truncates the case at that point, because it is a missed boundary. A paragraph flagged for LEAK is dropped. In total, 61 cases were affected: 45 truncations, 13 prologue drops and 6 leak drops.
6. **Final gate (leakcheck.ts).** LEAK + REASON Noul on the header (facts+question), on every chunk, and on the whole text (all cases are under 25k tokens). Exclude if any LEAK ≥ 0.5, whole LEAK ≥ 0.5, any REASON ≥ 0.5, or the regex grep hits ("Result of the case", "appeal is allowed/dismissed", "we allow/dismiss", "no order as to costs", …). After the gate, a regex grep of the kept set finds zero hits.

Calibration of the Nouls on hand-written probes (leak / reason): explicit "we allow the appeal" 0.99 / 0.31; court reasoning with no outcome 0.13 / 0.99; lower-court dismissal 0.02 / 0.01; counsel submissions 0.02 / 0.01; plain facts 0.01 / 0.02. The spec's LEAK question alone misses reasoning leaks, which is why REASON was added as an extra exclusion criterion.

## Spot checks
I read about 10 cases end to end and the first and last chunks of about 15 random cases. I also grepped the kept set for we/our, "this Court is/finds", erred, rightly, "no merit", and "is/are allowed/dismissed/set aside". All remaining hits are counsel submissions ("submitted that the High Court erred…"), quoted lower-court orders, or "before us". Facts and submissions read intelligibly. Counsel paragraphs are correctly tagged by side in the cases I read, including "Per contra" handling and State/Union mapped through the party names.

## Known weaknesses / caveats
- **Class imbalance:** 67% petitioner wins, which is the real SC base rate for clearly-labelled outcomes.
- **Most cases (139/221) have no counsel submissions.** Many SC judgments go straight from facts to analysis ("Heard counsel…"), or the cut is conservative. These cases are facts plus procedural history only.
- **One-sided submissions in 25 cases** (15 appellant-only, 10 respondent-only). The judgment may record only one side, or the other side was cut. This can bias a reader toward the side that is shown. Filter on `meta.leakFlags` `submissions=both` if you need balanced inputs (57 cases).
- **Pre-decision signals remain by design.** Facts often mention SC interim orders ("this Court stayed the impugned order", "released the appellant on bail", "issued notice", "Leave granted"). These are known before the decision, but they correlate with outcome. Judges' facts narration sometimes has a slant ("by a detailed and reasoned order the NCLT…").
- **`Issue for Consideration`** is written by headnote editors after the decision. I only use it when it contains no loaded wording, but its framing could still hint at the outcome.
- **Residual reasoning risk.** Reasoning that is phrased neutrally (statutory exposition without "we") can slip past the regex if it falls between submissions. The Jev REASON gate catches most of it (19 kept cases have reasonMax in 0.3–0.5), and none of the kept cases show explicit outcome statements.
- **Text artifacts:** tables are flattened into prose, some ₹ amounts are lost (glyphs), occasional stray footnote digits remain, and the occasional running head or quote is fragmented. Old-format 2023 cases (8) are a bit noisier, and side attribution there is weaker ("counsel for the assessee" stays an unattributed `Submissions` record).
- **Labels:** `disposal_nature` is the ecourts field. "Case Allowed" (4 cases) is mapped to a petitioner win. I did not cross-check it against "Result of the case" for every file.
- **Sample size:** 308 were sampled instead of ~250, to leave headroom for skips. All usable 2026 cases were taken, so 2026 dominates (143 of 221).

## Sample extracted cases (truncated to 420 chars per turn)
```
# C.S. Prasad v. C. Satyakumar and Others  [in-2026_1_424_438]  Criminal Appeal No. 140 of 2026
bench: Sanjay Karol, Prashant Kumar Mishra | lower: High Court of Judicature at Madras
FACTS: Criminal Appeal No. 140 of 2026 before the Supreme Court of India (Criminal Appellate Jurisdiction). From the Judgment and Order dated 22.10.2024 of the High Court of Judicature at Madras in CRLOP No. 10961 of 2023. Appellant: C.S. Prasad. Respondent: C. Satyakumar and Others.
QUESTION: Should the Supreme Court allow this appeal?

=== 1. Bkgd 1/1 (Background)
[Record] The present Appeal arises out of the impugned order dated 22.10.2024 passed by the High Court of Judicature at Madras in Crl.O.P. No. 10961 of 2023 filed under Section 482 of the Code of Criminal Procedure, 1973, whereby the High Court had proceeded to quash the proceedings against respondent Nos. 1 to 3 herein in C.C. No. 2 of 2023 arising out of FIR No. 229 of 2021 registered for offences under Sections 41 […]

The appellant herein is Dr. C.S. Prasad, the de-facto complainant, whereas the accused persons are Dr. C. Satyakumar, Dr. Swarnakumari (wife of Dr. C. Satyakumar) and Shri S. Ravi Chitturi (their son), who are respondent Nos. 1 to 3 respectively in this Appeal. Dr. Ranjith Chittoori, who is respondent No. 5 herein, is the nephew of respondent No. 1 and the appellant.

=== 2. Facts 1/3 (Facts)
[Record] The record discloses that the present criminal proceedings arise out of a dispute rooted in the execution of three registered settlement deeds concerning valuable immovable properties situated in Chennai, originally owned by Late Dr. C. Satyanarayana and his wife Late Smt. C. Lakshmi Devi. The couple had three sons, namely, respondent No. 1 (elder son), the appellant herein, and Dr. C. Ranga Rao, who predece […]

During their lifetime, Late Dr. C. Satyanarayana and Late Smt. C. Lakshmi Devi are said to have executed three registered settlement deeds in respect of different properties. The first settlement deed was executed on 31.12.2010 bearing Document No. 2701 of 2010, settling property bearing R.S. Nos. 376/2 and 376/3 Part, Egmore village, Door No. 192, Poonamallee High Road, Chennai, in favour of their elder son, respond […]

In the interregnum, on 28.03.2012, Late Dr. C. Satyanarayana executed a Power of Attorney in favour of respondent No. 1, authorising him to present documents for registration. The third settlement deed dated 30.03.2012 was accordingly presented for registration through the said PoA holder. Shortly thereafter, Late Dr. C. Satyanarayana passed away on 18.04.2012, followed by the demise of his wife Late Smt. C. Lakshmi  […]

Two years later, in 2014, respondent No. 5 instituted O.S. No. 2190 of 2014 before the learned II Additional Judge, City Civil Court, Chennai, seeking declaration that the three settlement deeds dated 31.12.2010, 14.02.2012 and 30.03.2012 were null and void, along with a prayer for partition and separate possession of the properties. The appellant was arrayed as defendant No. 2 in the said suit and had entered appear […]

=== 3. Facts 2/3 (Facts)
[Record] During the pendency of civil proceedings, the appellant lodged a Police complaint on 08.01.2020, alleging fraud, impersonation and forgery in the execution of the settlement deeds. After preliminary inquiry, the Police closed the complaint on 17.03.2020, treating the dispute to be of a purely civil nature. Thereafter, the appellant invoked the jurisdiction of the Magistrate by filing Crl.M.P. No. 13803 of 20 […]

Meanwhile, upon completion of the trial in O.S. No. 2190 of 2014, the Civil Court by judgment dated 24.01.2023 dismissed O.S. No. 2190 of 2014, upholding the validity of all the three settlement deeds. Aggrieved by the said decree, respondent No. 5 preferred A.S. No. 403 of 2023 before the High Court. By interim order dated 26.07.2023, the High Court had granted an order of injunction against respondent Nos. 1 to 3 r […]

On completion of investigation in FIR No. 229 of 2021, the Police filed a Final Report (FR-18/2023) dated 11.03.2023 before the learned Special Metropolitan Magistrate-I, Special Court for Exclusive Trial of Land Grabbing Cases, Allikulam, Egmore. The learned Magistrate took cognizance of the offences, and the case was registered as C.C. No. 2 of 2023.

Earlier, respondent Nos. 1 to 3 had filed Crl.O.P. No. 16932 of 2022 before the High Court seeking quashing of the FIR No. 229 of 2021. However, the said petition was withdrawn on 28.07.2022. After cognizance was taken on the Final Report, respondent Nos. 1 to 3 again approached the High Court by filing Crl.O.P. No. 10961 of 2023 under Section 482 of the Cr.PC seeking quashment of the entire criminal proceedings pend […]

=== 4. Facts 3/3 (Facts)
[Record] Vide its order dated 22.10.2024, the High Court allowed Crl.O.P. No. 10961 of 2023 and proceeded to quash the criminal proceedings in C.C. No. 2 of 2023 qua respondent Nos. 1 to 3, holding inter alia that the ingredients of the alleged offences in FIR No. 229 of 2021 were not made out and that the allegations in the complaint amount to giving a civil dispute a criminal color. The High Court also noted that t […]

Aggrieved, the appellant has preferred the present Appeal challenging the quashing of proceedings against respondent Nos. 1 to 3 in C.C. No. 2 of 2023 arising out of FIR No. 229 of 2021.

=== 5. App. 1/1 (Appellant's submissions)
[Counsel for the appellant/petitioner] Learned counsel for the appellant has argued that the High Court had failed to take note of the fact that the PoA executed by Late Dr. C. Satyanarayana in favour of respondent No. 1 granted only limited authority for registration of the deeds. However, according to the learned counsel for the appellant, respondent No. 1 has misused the authority to execute the settlement deeds i […]

Learned counsel for the appellant further submits that the PoA and the subsequent settlement deeds are fraudulent documents and are alleged to have been obtained by deceiving Late Dr. C. Satyanarayana. Learned counsel further highlights that the High Court had failed to take note of the mental state of Late Dr. C. Satyanarayana at the time of executing the settlement deeds.

Lastly, the learned counsel for appellant submits that the High Court had erroneously quashed the proceedings against respondent Nos. 1 to 3 on the pretext that the matter was a civil dispute. Learned counsel further submits that both civil and criminal proceedings can co-exist if the ingredients of the offence alleged are made out.

=== 6. Resp. 1/1 (Respondent's submissions)
[Counsel for the respondent/respondent] Per contra, learned counsel for respondent Nos. 1 to 3 has supported the impugned order passed by the High Court quashing C.C. No. 2 of 2023 arising from FIR No. 229 of 2021. Learned counsel argues that the present petition is a misuse of criminal process to re-open a family property dispute that has already been decided in civil proceedings in its judgment dated 24.01.2023 pas […]

Learned counsel points out that the appellant had full knowledge of the transactions since the filing of the said suit, and had deliberately remained ex parte in the civil proceedings. To supplement, learned counsel further points out that the complaint dated 08.01.2020 preferred by the appellant was grossly delayed, and was filed only as a retaliatory measure after the civil litigation.

Lastly, learned counsel has submitted that the offences alleged against respondent Nos. 1 to 3 in the complaint are not made out and the same was filed by the appellant only to harass respondent nos. 1 to 3.

TRUTH: {
  winner: "petitioner",
  disposition: "Appeal(s) allowed",
  decidedAt: "2026-01-08",
} [ "submissions=both", "leakMax=0.020@chunk2", "leakWhole=0.010",
  "reasonMax=0.040@chunk2", "reasonWhole=0.010", "regex=none"
]

# K.G. Seshadri v. The Trustees of State Bank of India and Another  [in-2026_4_433_443]  Civil Appeal No. 4279 of 2026
bench: Prashant Kumar Mishra, N.V. Anjaria | lower: High Court of Judicature at Madras
FACTS: Civil Appeal No. 4279 of 2026 before the Supreme Court of India. From the Judgment and Order dated 27.04.2022 of the High Court of Judicature at Madras in WA No. 1065 of 2022. Appellant: K.G. Seshadri. Respondent: The Trustees of State Bank of India and Another.
QUESTION: Whether the appellant is entitled for pensionary benefits keeping in view the State Bank of India Employees’ Pension Fund Rules, 1955.

=== 1. Facts 1/2 (Facts)
[Record] This Appeal is directed against the impugned judgment and order dated 27.04.2022 passed by the High Court of Judicature at Madras in W.A No.1065 of 2022, whereby the Division Bench of the High Court dismissed the appeal filed by the appellant and upheld the order passed by the learned Single Judge of the High Court.

The appellant was appointed as a Clerk in the respondent-Bank and the same was confirmed after the probation period of six months i.e., from 17.02.1979 till 12.12.1998. The appellant ceased to be in the job and left for abroad in the year 1989. After returning in the year 2004, he gave a letter to re-join the service. However, the respondent-Bank turned down the said request and, vide letter dated 21.07.2008, the res […]

Aggrieved by the aforesaid letter dated 21.07.2008, the appellant filed a writ petition being W.P. No.1900 of 2008 before the High Court of Judicature at Madras. On 21.04.2009, the High Court orally directed the appellant to withdraw the case and approach the Labour Court.

Pursuant to the direction of the High Court, the appellant approached the Central Government Industrial Tribunal-cum-Labour Court, Chennai, by filing a claim petition being CP No.5 of 2010 under Section 33C(2) of the Industrial Disputes Act, 19472 and prayed the Labour Court to compute the appellant’s pension benefits @ Rs.8,11,770/- along with interest. The Labour Court vide order dated 24.09.2010 dismissed the cl […]

=== 2. Facts 2/2 (Facts)
[Record] The appellant once again approached the High Court by way of a writ petition being W.P No.25597 of 2010. The learned Single Judge vide order dated 05.11.2019 concluded that the appellant could not establish any pre-existing right with reference to the eligibility conditions prescribed under the pension scheme and confirmed the findings of the Labour Court inter alia holding that since the eligibility and oth […]

Aggrieved by the aforesaid order dated 05.11.2019 of the learned Single Judge, the appellant filed W.A. No.1065 of 2022 before the Division Bench of the High Court. The Division Bench vide its impugned judgment and order dated 27.04.2022 dismissed the writ appeal and upheld the order of the learned Single Judge taking into consideration the limited jurisdiction of the Labour Court under Section 33C(2) of the ID Act a […]

=== 3. App. 1/1 (Appellant's submissions)
[Counsel for the appellant/petitioner] Learned senior counsel appearing for the appellant would submit that appellant has completed 20 years and 3 months and 25 days of service from date of appointment/date of confirmation and, hence, he was entitled to pension as per the Pension Fund Rules, more specifically under Rule 22(i)(c) of the State Bank of India Employees’ Pension Fund Rules, 1955.

Additionally, it was argued that the respondent-Bank denied the legitimate pension by deliberate misinterpretation of Pension Fund Rules by not applying Rule 22(i)(c) of the Pension Fund Rules, which states completion of 20 years’ service, irrespective of age, the respondent-Bank is said to have approbated and reprobated in their counter affidavit that the appellant has been declared under Voluntary Cessation, but  […]

It was submitted that the respondent-Bank, even though a premier bank of Government of India, failed to notice that a normal Voluntary Retirement Scheme was introduced in the Bank on 20.09.1986, after obtaining approval from Government of India, Reserve Bank of India and Board of Directors of the Bank. The VRS was open to any employee at all point in time. So, the statement of the respondent- Bank that there was no V […]

The appellant has relied on the decisions in Assistant General Manager, State Bank of India & Ors. vs. Radhey Shyam Pandey and Rugmini Ganesh w/o Ganesh Raman Iyer vs. State Bank of India Rep. By its Chairperson to bolster his submissions.

=== 4. Resp. 1/1 (Respondent's submissions)
[Counsel for the respondent/respondent] Per contra, learned ASG appearing for the respondent-Bank would argue that the appellant is not eligible for pension as per the applicable Pension Fund Rules since he has not completed 20 years of qualifying service and neither he has completed 50 years of age. Thus, making him non-entitled for pension under Rule 22(i)(a) of the Pension Fund Rules.

Additionally, the learned ASG argued that the claim petition filed by the appellant under Section 33C(2) of the ID Act was not maintainable since such a petition can only be entertained by the Labour Court when there is a pre-existing right.

The respondent-Bank also denies the contention of the appellant regarding obtaining VRS, since there was no VRS in operation during that relevant time. Instead, it is argued that the appellant from 24.01.1998 to 11.12.1998 without informing and without availing leave started remaining unauthorizedly absent for a long period. During this period, the respondent-Bank, following the provisions of the Bipartite Settlement […]
[Record] To bolster the submissions, the respondent-Bank has relied on the decision in Municipal Corporation of Delhi vs. Ganesh Razak & Anr. and Arikaravula Sanyasi Raju vs. Branch Manager, State Bank of India, Visakhapatnam (A.P) and Ors..

TRUTH: {
  winner: "respondent",
  disposition: "Dismissed",
  decidedAt: "2026-04-08",
} [ "submissions=both", "leakMax=0.030@chunk1",
  "leakWhole=0.020", "reasonMax=0.040@chunk2",
  "reasonWhole=0.020", "regex=none"
]

```
