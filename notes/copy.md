# Copy deck (use verbatim; you may shorten, never embellish)

Rules for ANY text not listed here (tooltips, aria labels, empty states, dynamic sentences):
- Short declarative sentences. Say the thing once.
- No em dashes in prose. No "not X, but Y". No triplets for rhythm. No "quietly", "simply", "here's", "the real story", "it turns out", "dive", "unpack", "sharper", "listens".
- Never write "OT2024" etc. in user-facing text. Say "the 2024 term" or the year cases were decided. Charts by term: label the year the rulings came out, e.g. "2025", axis title "Year decided".
- "Petitioner" = the side that appealed to the Supreme Court. Use the actual party names whenever a case is on screen.
- Numbers come from data/site/index.json; the figures below are current values, wire them to data.

---

## Masthead / hero (front page)

Nameplate: **Jev v. The Court**

Dateline bar (one line, small caps, rules above and below):
`Vol. I, No. 1` · `{Weekday, Month D, YYYY of generatedAt}` · `905 cases` · `Cost to print: $2.23`

Lead headline:
**AI correctly predicts 79% of Supreme Court rulings it couldn't have memorized**

Deck (subhead):
We gave Jev the oral arguments and kept the rulings from it. On the Court's two most recent terms, cases it couldn't have memorized, it beat the obvious guess by 12 points.

Stat strip (label above, big number below):
- `Right on recent cases` **79%** · small: `119 cases, 2024 and 2025 terms`
- `Always pick the petitioner` **67%** · small: `same cases`
- `Right on all U.S. cases` **84%** · small: `664 cases since 2015, includes ones it may remember`
- `Still waiting on a ruling` **20**

Buttons: `Replay a case` · `See the 20 open calls`

Hero mini chart caption: `{Case name}, {year decided}. Jev's estimate that {petitioner short name} wins, as the argument went on.`
End label on mini chart: `{n}% {party it favors}`

---

## 01 · The Replay

Kicker: `The Replay`
Headline: **Watch Jev's estimate move through an argument**
Dek: Pick a case. The pink line is Jev's estimate that the petitioner wins, updated after each part of the oral argument. The ruling appears at the end.

Search placeholder: `Search {n} cases by name, docket or year`
Pick groups: `Recent cases` · `Biggest misses` · `Biggest swings` · `Closest votes`

Readout label (live): `Jev's estimate`  → e.g. `64% Skrmetti`
Transcript panel title: `Transcript` · right side `Part {k} of {N}`
Section names in the track: `Facts` · `Petitioner` · `Amicus` · `Respondent` · `Rebuttal` · (`Reargument` if present)

Verdict panel (after reveal):
- `The Court ruled for` **{party}** · `{Affirmed / Reversed…} · {6–3} · {date}`
- `Jev's final call` **{n}% {party}**
- `Before the argument: {n}% {party}.` and if flips>0: `Switched sides {k} time(s) during the argument.`
- Result: **Called it.** or **Missed.** · `{k} of 9 justices called right`
- `From the case name alone, Jev guessed {n}% {party}.`

Bench legend: `Fill: Jev's estimate of how each justice votes. Mark: how they actually voted.`
Button labels: `Play` / `Pause` / `Replay` / `Copy link`
Stamp text keep: `UNSEALED`

---

## 02 · The Scoreboard

Kicker: `The Scoreboard`
Headline: **Jev beat the obvious guess by {12} points**

Toggle (two segments): `Recent cases · 119` | `All cases · 664`

Dek (recent):
These are the 119 cases from the Court's 2024 and 2025 terms. Given only a case's name, Jev can't say who won, so it isn't recalling answers. The petitioner wins about two out of three cases, so always picking the petitioner scores 67%. That is the number to beat.

Dek (all):
Every U.S. case we ran, from the 2015 term on. Jev remembers some of the older ones, so read this as a best case.

Bar labels:
- `Jev, after the argument`
- `Always pick the petitioner`
- `Jev, facts only`
- `Jev, case name only`
- `Jev, yes/no question only`
- `Jev, two-option question only`
- `Jev, majority of its justice calls`

Context line (small, under bars):
Other studies, different cases: a 2017 statistical model (Katz, Bommarito and Blackman) got about 70%. A 2004 panel of legal experts (Ruger et al.) got about 59%.

Sub-chart label: **Accuracy rises as Jev reads more of the argument**
Sub-chart caption: `Accuracy by how much of the argument Jev had read`
x-axis: `Facts only` → `Full argument`
AUC line: `Before the argument, Jev can barely tell winners from losers (AUC {0.59}, where 0.5 is guessing). After it: {0.86}.`

---

## 03 · Calibration

Kicker: `Calibration`
Headline: **When Jev says 80%, does it happen 80% of the time?**
Dek:
Jev doesn't just pick a side. It gives a number: its estimate that the petitioner wins. 75% means three to one for the petitioner. We grouped the cases by that number and checked how often the petitioner actually won. Dots on the diagonal mean the numbers can be taken at face value.

Axes: x `Jev's estimate that the petitioner wins` · y `How often the petitioner actually won`
Diagonal label: `Perfect calibration`
Dot tooltip: `Jev said {lo}–{hi}% in {n} cases. The petitioner won {k}% of them.`

Note (US): Mostly yes. When Jev said {86}%, the petitioner won {91}% of the time. If anything, it is a little cautious.
Note (India): Jev puts Indian cases in the right order, but its numbers run low. When it said {55}%, the appellant won {80}% of the time. It doesn't know that India's Supreme Court allows about two of every three appeals.

Metrics row: `Brier score {0.120}` (`lower is better, guessing scores 0.25`) · `Log loss {…}` (`guessing scores 0.69`)

---

## 04 · Misses and swings

Kicker: `Misses`
Headline A: **Where Jev got it wrong**
Dek A: Sorted by how sure Jev was of the side that lost. Open any case to see where it went wrong.
Headline B: **Where Jev changed its mind**
Dek B: Sorted by how far its estimate moved during the argument.
Card: `{party} won {6–3}` · `Jev said {n}% {party}`
Empty: `No cases yet.`

---

## 05 · The Justices

Kicker: `The Justices`
Headline: **Which justices are easiest to call?**
Dek: Jev also predicted every justice's vote in every case. This is how often it was right for each one.
Auto note: `{Jackson} was the easiest at {87}%. {Thomas} and {Alito} were the hardest at {73}%.`
Card fields: `Called right` · `Cases` · `Sided with the petitioner`

---

## 06 · Memory

Kicker: `Memory`
Headline: **Did Jev already know the answers?**
Dek:
Supreme Court rulings are all over the internet, and Jev learned from the internet. So for every case we also gave it only the name and asked who won. For cases decided up to 2023, the name was often enough. For cases decided in 2025 and 2026, Jev did no better than a coin flip. Those recent cases are the ones behind our headline number.

Chart legend: `With the argument` · `Name only` · `Always the petitioner`
Shaded zone label: `Past Jev's memory`
x-axis title: `Year decided`

Optional small table (if it fits cleanly) title: `Sure of the answer from the name alone`
Rows: share of cases where the name-only guess was 75%+ confident AND right, by year decided:
2016–2023: about a third · 2024: 18% · 2025: 7% · 2026: 0%  (compute from data if you wire it; else omit)

---

## 07 · Open calls

Kicker: `Open Calls`
Headline: **Jev's calls on 20 cases the Court hasn't decided**
Dek:
The Court heard these cases this term and hasn't decided them. Jev's calls were saved on {December 19, 2026} and the file's SHA-256 fingerprint was posted publicly. Changing a single character in the file would change the fingerprint. Rulings come out by the end of June.

Ledger box: `Saved {date} {time} UTC` · `{20} predictions` · `SHA-256` `{hash}` · link `{filename}` · `Check it yourself: shasum -a 256 {filename}`
Card: `Argued {date}` · `Called {date}` · `Jev's call` **{party}** **{n}%** · status `Waiting on the Court`
Button: `Show all 20`

---

## 08 · India

Kicker: `India`
Headline: **In India, Jev needed to hear both sides**
Dek:
We took 221 recent judgments from the Supreme Court of India and cut each one off after the lawyers' arguments, removing the court's reasoning and ruling. Overall Jev did no better than always picking the appellant: 67% each. When the record included both sides' arguments, it got 74% against 63%.

Subset bar labels:
- `Both sides' arguments`
- `Facts only`
- `Appellant's arguments only`
- `Respondent's arguments only`

---

## 09 · How it works

Kicker: `Method`
Headline: **How we ran it**

1. **Hide the ruling.** U.S. cases use the oral argument transcript, which is recorded before the Court decides. Indian cases are cut down to the facts and the lawyers' arguments.
2. **Read it in parts.** Each argument is split into about a dozen parts. Jev sees the facts, then the first part, then the first two, and so on. Each time it gives the petitioner's chance of winning and each justice's likely vote.
3. **Score it.** We compare Jev's last estimate with the real ruling from the Supreme Court Database.
4. **Check for memory.** Jev also guesses every case from its name alone. If that works, it is remembering, not reading.
5. **Commit in public.** For cases still waiting on a ruling, we save Jev's calls and publish the file's fingerprint.

Caveats (heading `Caveats`):
- **Memory.** Jev knows how many older cases ended. That's why the headline only uses the two most recent terms.
- **Case summaries.** The facts for U.S. cases come from Oyez summaries, some written after the ruling. We removed sentences that state the outcome, but some slant may remain.
- **"Petitioner wins."** Partial wins and unusual outcomes are counted the way the Supreme Court Database codes them.
- **Small samples.** 119 recent cases is enough for a clear result, not for fine distinctions. Treat single-digit gaps with care.
- **India.** Some judgments mention earlier orders, like a stay being granted, that hint at the outcome. Those were public before the ruling, so we kept them.

Sources: Oyez (transcripts) · The Supreme Court Database, 2026 release 1 (rulings and votes) · Indian Supreme Court Judgments, AWS Open Data, CC-BY-4.0 · Model: TypeSafe Jev, jev-1.16.0

Footer: `An experiment with TypeSafe's Jev. Not legal advice. Not affiliated with any court.`
