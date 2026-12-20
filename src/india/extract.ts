// Text extraction for Indian Supreme Court (SCR) judgment PDFs (pdftotext -layout output).
// Produces pre-decision paragraphs only (facts + counsel submissions), with the court's
// analysis / conclusion / headnote removed. Pure functions; used by build.ts.

export type Phase = "background" | "facts" | "submissions";
export interface Para {
  num: string | null;
  heading: string | null; // inline or preceding heading
  text: string;
}
export interface KeptPara extends Para {
  phase: Phase;
  side: "petitioner" | "respondent" | null; // counsel submission side
  advocate: boolean;
}
export interface Extracted {
  format: "new" | "old";
  titleLine: string | null;
  benchNames: string[];
  docketLine: string | null;
  caption: string | null;
  issue: string | null;
  kept: KeptPara[];
  boundary: { idx: number; reason: string; text: string } | null;
  totalParas: number;
  droppedSentences: string[];
  skip?: string;
}

// ───────────── page cleanup ─────────────

const SCR_HEADER = /^\s*(\d{1,4}\s+)?\[\d{4}\]\s+(\d+|Supp\.?)\s*(\d+\s*)?S\.\s?C\.\s?R\.(\s+\d{1,4})?\s*(\d{1,4})?\s*$/;
const OLD_EVEN_HEADER = /^\s*\d{1,4}\s+SUPREME COURT REPORTS\s+\[\d{4}\]/;
const OLD_ODD_HEADER = /\s{3,}\d{1,4}\s*$/;

function stripMarginLetters(line: string): string {
  // old SCR layout: margin letters A..H at the left or right edge
  if (/^\s*[A-H]\s*$/.test(line)) return "";
  return line.replace(/^[A-H](?=\s{2,}\S)/, " ").replace(/(\S)\s{3,}[A-H]\s*$/, "$1");
}

export function cleanPages(raw: string, format: "new" | "old"): string[] {
  const pages = raw.replace(/[\x00-\x08\x0B\x0E-\x1F\u00AD\uFFFD]/g, "").replace(/\u00A0/g, " ").split("\f");
  const out: string[] = [];
  for (const pg of pages) {
    let ls = pg.split("\n");
    if (format === "old") ls = ls.map(stripMarginLetters);
    // header
    let i = 0;
    while (i < ls.length && !ls[i]!.trim()) i++;
    const first = ls[i] ?? "";
    if (SCR_HEADER.test(first) || OLD_EVEN_HEADER.test(first) || (format === "old" && OLD_ODD_HEADER.test(first) && /[A-Z]{3,}/.test(first))) {
      // drop header block up to first blank line
      while (i < ls.length && ls[i]!.trim()) i++;
      if (format === "new") {
        // then the running title / "Digital Supreme Court Reports" block
        let j = i;
        while (j < ls.length && !ls[j]!.trim()) j++;
        let k = j;
        while (k < ls.length && ls[k]!.trim()) k++;
        const block = ls.slice(j, k);
        const isTitle =
          block.length > 0 && block.length <= 4 && k < ls.length &&
          (block.some((l) => /Supreme Court Reports/i.test(l)) || block.every((l) => /^\s{6,}\S/.test(l)) ||
            (block.every((l) => /^\s{3,}\S/.test(l) && !PARA_START.test(l)) && /\sv(?:s)?\.\s|\bIn Re\b|^\s*In the matter/i.test(block.join(" "))));
        if (isTitle) i = k;
      }
      ls = ls.slice(i);
    }
    // footnotes: after a run of >=2 blank lines, block starting with "N   text"
    const fnNums: string[] = [];
    for (let b = ls.length - 1; b > 1; b--) {
      if (!ls[b]!.trim() && !ls[b - 1]!.trim() && ls[b + 1] !== undefined && /^\s*\d{1,3}\s{2,}\S/.test(ls[b + 1]!) && !/^\s*\d{1,3}\.\s/.test(ls[b + 1]!)) {
        for (const l of ls.slice(b + 1)) { const m = /^\s*(\d{1,3})\s{2,}\S/.exec(l); if (m) fnNums.push(m[1]!); }
        ls = ls.slice(0, b);
        break;
      }
    }
    // remove footnote reference markers glued to the preceding word ("Madras1", "18603")
    if (fnNums.length) {
      let body = ls.join("\n");
      for (const n of fnNums) {
        const re = new RegExp(`(?<!\\b(?:[Nn]os?|[Rr]s|[Ss]|[Aa]rt|[Ss]ec|[Cc]l|[Pp]ara|[Rr]ule|[Ee]xh?|[Oo]|[Rr]|PW|DW)\\.?\\s?-?)(?<=[A-Za-z)\\]’”'.,;:]|\\b(?:1[89]\\d\\d|20\\d\\d))${n}(?=[\\s,.;:’”')\\]]|$)`);
        body = body.replace(re, "");
      }
      ls = body.split("\n");
    }
    // "* Author" footer on first page; page number lines (old format)
    ls = ls.filter((l) => !/^\s*\*\s*Author\s*$/.test(l) && !/^\s*\d{1,4}\s*$/.test(l));
    out.push(ls.join("\n"));
  }
  return out;
}

// ───────────── front matter ─────────────

const norm = (s: string) => s.replace(/\s+/g, " ").trim();

function between(text: string, start: RegExp, end: RegExp): string | null {
  const m = start.exec(text);
  if (!m) return null;
  const rest = text.slice(m.index + m[0].length);
  const e = end.exec(rest);
  return norm(e ? rest.slice(0, e.index) : rest.slice(0, 1500));
}

// ───────────── paragraphs ─────────────

const PARA_START = /^\s{0,12}(\d{1,3}\.(?:\d{1,2}\.){0,3}(?:\d{1,2})?)\s+(?=\S)/;
const HEADING_WORDS =
  /^(?:[A-Z]\.|[IVX]{1,4}\.|\(?[a-z]\)|\d{1,2}\.)?\s*(?:brief\s+|relevant\s+|factual\s+|the\s+)?(facts?|factual (?:aspects?|background|matrix|narrative)|background|submissions?|contentions?|arguments?|rival (?:submissions|contentions)|analysis|discussion|consideration|issues?|questions?|reasons?|reasoning|findings?|conclusions?|our (?:view|analysis|findings?)|evaluation|determination|decision|directions?|epilogue|summary|relief|prologue|introduction|preface|preamble)\b[^.]{0,80}$/i;

function isHeadingLine(t: string) {
  const s = t.trim();
  if (!s || s.length > 90) return false;
  if (PARA_START.test(t) && /\.\s/.test(s.slice(0, 6)) && s.split(/\s+/).length > 12) return false;
  const letters = s.replace(/[^A-Za-z]/g, "");
  const upperRatio = letters.length ? letters.replace(/[^A-Z]/g, "").length / letters.length : 0;
  if (upperRatio > 0.85 && letters.length >= 4 && s.split(/\s+/).length <= 12 && !/[.;,]\s*$/.test(s)) return true;
  if (HEADING_WORDS.test(s.replace(/[:–-]\s*$/, "")) && s.split(/\s+/).length <= 10 && !/[.;,]$/.test(s)) return true;
  return false;
}

function joinLines(lines: string[]): string {
  let out = "";
  for (const raw of lines) {
    const l = raw.trim();
    if (!l) continue;
    if (!out) out = l;
    else if (/[A-Za-z]-$/.test(out) && /^[a-z]/.test(l)) out += l; // hyphen continuation
    else out += " " + l;
  }
  return out.replace(/\s+/g, " ").trim();
}

export function splitParas(body: string): Para[] {
  const lines = body.split("\n");
  const paras: Para[] = [];
  let cur: { num: string | null; heading: string | null; lines: string[] } | null = null;
  let pendingHeading: string | null = null;
  let lastNum = 0;
  const flush = () => {
    if (cur) {
      const text = joinLines(cur.lines);
      if (text) paras.push({ num: cur.num, heading: cur.heading, text });
    }
    cur = null;
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    if (!line.trim()) continue;
    // old-format running heads: "TITLE v. TITLE   555" / "SHARMA AND ORS. [M. R. SHAH, J.]"
    if (/^\s*[A-Z0-9][A-Z0-9 .&,'’()\/@-]{3,}\s+v(?:s)?\.\s+[A-Z0-9 .&,'’()\/@-]+\s+\d{1,4}\s*$/.test(line) || /^\s*[A-Z0-9 .&,'’()\/@-]{3,}\[[A-Z. ]+,\s*(?:J|JJ|CJI)\.\]\s*$/.test(line)) continue;
    const m = PARA_START.exec(line);
    let isNew = false;
    if (m) {
      m[1] = m[1]!.replace(/\.$/, "");
      const top = parseInt(m[1]!.split(".")[0]!, 10);
      // plausible numbering: main number within +3 of last or sub-number of current
      if (m[1]!.includes(".") ? Math.abs(top - lastNum) <= 1 : top >= lastNum && top <= lastNum + 3) isNew = true;
      // footnote-like or list inside quotes? require text after number to start with letter/quote/(
      if (isNew && !/^[A-Za-z“"‘'(\[]/.test(line.slice(m[0].length))) isNew = false;
    }
    if (!isNew && isHeadingLine(line) && (i === 0 || !lines[i - 1]!.trim() || /[.:]\s*$/.test(lines[i - 1]!) || PARA_START.test(lines[i + 1] ?? ""))) {
      flush();
      pendingHeading = norm(line);
      paras.push({ num: null, heading: pendingHeading, text: "" });
      continue;
    }
    if (isNew) {
      flush();
      const num = m![1]!;
      lastNum = parseInt(num.split(".")[0]!, 10);
      cur = { num, heading: pendingHeading, lines: [line.slice(m![0].length)] };
      pendingHeading = null;
    } else {
      if (!cur) cur = { num: null, heading: pendingHeading, lines: [] };
      cur.lines.push(line);
    }
  }
  flush();
  // inline headings "3. Facts: The appellant..." / "14. Analysis: In our view"
  for (const p of paras) {
    const im = /^([A-Z][A-Za-z’'& ]{2,45}?)\s*[:–]\s+(?=\S)/.exec(p.text);
    if (im && HEADING_WORDS.test(im[1]!)) {
      p.heading = im[1]!;
      p.text = p.text.slice(im[0].length);
    }
  }
  return paras;
}

// ───────────── boundary detection ─────────────

const ANALYSIS_HEAD =
  /^(?:[A-Z]\.|[IVX]{1,4}\.|\(?[a-z]\)|\d{1,2}\.)?\s*(?:the\s+)?(analysis|discussion|consideration|considerations|issues?|questions?|points?\s+for|reasons?|reasoning|findings?|conclusions?|our (?:view|analysis|findings?|consideration|reasoning|opinion)|evaluation|determination|decision|directions?|epilogue|relief|analysis\b.*|discussion\b.*|view of (?:the|this) court|court'?s? (?:view|analysis|reasoning)|merits|on merits|re:?\s*issue|issue\s+no|question\s+no|point\s+no)\b/i;

const ANALYSIS_START = new RegExp(
  "^(?:" +
    [
      "we have (?:given|heard|considered|carefully|gone|perused|bestowed|examined|thoughtfully|anxiously|duly|also|meticulously|closely|minutely|scrutini[sz]ed|analy[sz]ed|weighed|deliberated|cautiously|dispassionately|noted|taken)",
      "having (?:heard|considered|regard|gone|perused|examined|carefully|given|bestowed|taken|analy[sz]ed|weighed)",
      "heard (?:the )?(?:learned|ld\\.?) (?:senior )?(?:counsel|advocates?)",
      "in our (?:view|opinion|considered|humble|estimation|assessment|understanding)",
      "we are (?:of the|not|unable|inclined|satisfied|persuaded|in agreement|in complete|conscious|mindful|afraid|constrained|now|therefore|thus|clearly|firmly|fully|also|convinced|in respectful)",
      "we (?:find|hold|agree|disagree|do not|cannot|may|shall|now|would|will|must|need|propose|deem|see|have no|are|note|notice|observe|reiterate|record|consider|think|accordingly|therefore|thus|also|first|then|turn|proceed|begin|start|examine|discuss|answer|conclude|direct|allow|dismiss|set aside|quash|uphold|affirm|reverse|hasten|should|could)\\b",
      "upon (?:hearing|consideration|perusal|careful|a careful|due)",
      "on (?:a )?(?:careful|perusal|consideration|due consideration|considering|going through|an? (?:overall|holistic|careful|conjoint))",
      "after (?:hearing|considering|going|perusing|careful|a careful|due|having)",
      "the (?:short|only|main|core|primary|principal|central|sole|moot|seminal|pivotal|key|neat|first|limited|narrow|precise|real|fundamental|crucial|important|critical|substantial|basic|vital) (?:question|issue|point|controversy|grievance|dispute|challenge|lis)",
      "the (?:questions?|issues?|points?) (?:that|which|for|arising|involved|to be|requiring|falling|before us|raised|in this|in the present|of law)",
      "in (?:view|light|the light|the view) of (?:the|this|what|our|above|aforesaid|foregoing|these)",
      "for the (?:reasons|foregoing|aforesaid|above)",
      "(?:thus|hence|accordingly|consequently|therefore|resultantly|in the result|in conclusion|in sum|in summation|to sum up|summing up|in the upshot|as a result|ergo)[,:\\s]",
      "it is (?:well[- ]settled|settled|trite|axiomatic|apparent|evident|manifest|clear|thus|therefore|also|necessary|pertinent|significant|relevant|important|useful|apposite|appropriate|now|true|so|beyond|not possible|not necessary|difficult|noteworthy|worth|imperative|amply)",
      "before (?:we|proceeding|adverting|dealing|considering|examining|parting|delving|going|analy[sz]ing|answering|addressing)",
      "let us",
      "now,? (?:we|coming|turning|let|the (?:question|issue|point))",
      "coming (?:to|back)",
      "turning (?:to|now)",
      "to (?:appreciate|answer|deal|decide|examine|consider|address|resolve|determine|understand|test|adjudicate|recapitulate|summari[sz]e|conclude|begin)",
      "at the (?:outset|very outset)",
      "insofar as|in so far as|so far as|as far as",
      "this court (?:is|has (?:carefully|considered|heard|gone|perused|examined|given)|finds|holds|deems|would|will|shall|cannot|must|may|need|notes|observes|considers|having)",
      "the (?:law|legal position|position of law|principles?|ratio|settled position|test|scope|ambit|object|purpose|scheme|jurisprudence) (?:is|are|on|of|regarding|relating|governing|in this|laid)",
      "a (?:careful|plain|bare|conjoint|close|perusal|reading)",
      "(?:a )?perusal of",
      "(?:on|upon) (?:a )?(?:plain|bare|careful|close|conjoint) reading",
      "learned counsel (?:for|on behalf of) the (?:parties|both)",
      "considering (?:the|this|these|all)",
      "taking (?:into|note)",
      "admittedly",
      "undisputedly",
      "concededly",
      "evidently",
      "clearly",
      "ex facie",
      "prima facie",
      "this (?:appeal|petition|case|matter) (?:raises|involves|presents|concerns|requires|turns)",
      "we would",
    ].join("|") +
    ")",
  "i",
);

const ATTRIB = /\b(submit(?:s|ted)?|submission|contend(?:s|ed)?|contention|argu(?:e|es|ed|ing)|argument|urg(?:e|es|ed)|pointed out|points out|plead(?:s|ed)?|pray(?:s|ed)?|placed reliance|reli(?:es|ed) (?:up)?on|canvass(?:es|ed)?|assert(?:s|ed)|maintain(?:s|ed)|stat(?:es|ed) that|emphasi[sz](?:es|ed)|stress(?:es|ed)|vehemently|according to (?:the )?(?:learned )?(?:senior )?counsel|according to (?:him|her|them)|it is the case of|it was (?:further )?(?:submitted|contended|argued|urged|pointed out))\b/i;
const COUNSEL = /\b(counsel|advocate|solicitor general|attorney general|a\.?s\.?g\.?|a\.?a\.?g\.?|amicus|senior advocate|sr\.? adv|learned (?:senior )?counsel|ld\.? counsel)\b/i;

// side of a submission paragraph
export interface PartyNames { petitioner: string; respondent: string }
function sideOf(text: string, prevSide: "petitioner" | "respondent" | null, parties?: PartyNames): "petitioner" | "respondent" | "amicus" | null | undefined {
  const head = text.slice(0, 400);
  if (/^(?:on the other hand|per contra|in response|in reply|countering|refuting|opposing|controverting|repelling|rebutting|resisting)/i.test(head) || /\b(on the other hand|per contra)\b/i.test(head.slice(0, 120))) {
    if (prevSide) return prevSide === "petitioner" ? "respondent" : "petitioner";
  }
  const m =
    /(?:counsel|advocate|general|a\.?s\.?g\.?|a\.?a\.?g\.?|adv\.?|appearing|on behalf|for|representing)\s+(?:(?:appearing|on behalf of|for|representing)\s+)?(?:the\s+)?(?:learned\s+)?(?:(?:original|contesting|private|first|second|sole)\s+)?(appellants?|petitioners?|respondents?|applicants?|complainants?|state|union|accused|assessee|revenue|department|tenants?|landlords?|claimants?|employer|employees?|workm[ae]n|insurer|insurance company|plaintiffs?|defendants?|bank|corporation|authority|company)\b/i.exec(head) ??
    /^(?:the\s+)?(appellants?|petitioners?|respondents?)(?:\s+no\.?\s*\d+)?\s+(?:has|have|had)?\s*(?:submitted|contended|argued|urged)/i.exec(head);
  if (/amicus/i.test(head) && !m) return "amicus";
  if (!m) {
    const m2 = /^(?:the\s+)?(?:learned\s+)?(?:counsel\s+for\s+the\s+)?(appellants?|petitioners?|respondents?)\b/i.exec(head) ?? /\b(?:on behalf of|for) the (appellants?|petitioners?|respondents?)\b/i.exec(head);
    if (m2) return /^respondent/i.test(m2[1]!) ? "respondent" : "petitioner";
  }
  if (m) {
    const w = m[1]!.toLowerCase();
    if (/^(appellant|petitioner|applicant)/.test(w)) return "petitioner";
    if (/^respondent/.test(w)) return "respondent";
    if (parties) {
      const key = w.replace(/s$/, "");
      const inP = new RegExp(`\\b${key}`, "i").test(parties.petitioner);
      const inR = new RegExp(`\\b${key}`, "i").test(parties.respondent);
      if (inP && !inR) return "petitioner";
      if (inR && !inP) return "respondent";
    }
    return null;
  }
  return undefined;
}

const SUBM_HEAD = /submission|contention|argument|rival|on behalf of|for the (?:appellant|petitioner|respondent)|case of the (?:appellant|petitioner|respondent)|stand of|reply|rejoinder/i;
const FACTS_HEAD = /fact|background|introduction|prologue|preface|preamble|genesis|history|brief|matrix|narrative|proceedings|lis|the case|impugned|dispute|litigation|chronology/i;
const CONTINUATION = /^(?:it (?:is|was|has been) (?:also |further |then |next |lastly |additionally |finally |thus |therefore |strenuously |vehemently )?(?:submitted|contended|argued|urged|pointed out|stated|pleaded|emphasi[sz]ed|asserted|canvassed|averred|highlighted|brought to (?:our|the) notice|sought to be|the (?:case|stand|submission|contention|argument))|(?:he|she|they|mr\.|ms\.|mrs\.|dr\.|shri|smt\.|sri|sh\.) |(?:the )?(?:learned |ld\.? )?(?:senior )?(?:counsel|advocate|a\.?s\.?g|solicitor|attorney)|further(?:more)?,? |additionally|lastly|finally,? |in (?:support|furtherance|addition|the alternative|rebuttal|reply|response|sum)|alternatively|moreover|reliance (?:is|was|has been) placed|(?:per contra|on the other hand|on behalf of|from the other side|countering|refuting|opposing|controverting|repelling|rebutting|resisting|supporting)\b|(?:a|the) (?:further|primary|principal|main|next|second|third|other|alternative|additional|last|final|first) (?:submission|contention|argument|limb|plea|ground|plank|point)|(?:the )?(?:thrust|gist|sum and substance|crux|essence|main plank|burden) of|according to (?:him|her|them|the learned|learned|the counsel|counsel|the appellant|the respondent|the petitioner)|that (?:the|a|an|there|it|in|no|since|even|once|as|this)\b|(?:\(?[ivx]{1,5}\)|\(?[a-z]\)|[a-z]\.|[ivx]{1,5}\.)\s)/i;
const COUNSEL_SAYS = /\b(?:counsel|advocate|solicitor general|attorney general|a\.?s\.?g\.?|a\.?a\.?g\.?|amicus(?: curiae)?|sr\.? adv\.?|senior advocate)\b[^.“”"]{0,220}?\b(?:submit(?:s|ted)?|contend(?:s|ed)?|argu(?:e|es|ed)|urg(?:e|es|ed)|made (?:the following|elaborate|detailed|extensive) (?:submissions|arguments)|advanced|addressed|pointed out|points out|relie[sd]|placed reliance|canvass(?:es|ed)?|refuted|countered|opposed|supported|questioned|assail(?:s|ed)|challenged|took us|drew (?:our|the) attention|invited (?:our|the) attention|brought to (?:our|the) notice|asserted|stated|emphasi[sz]ed|highlighted|defended|justified|prayed|implored|reiterated|insisted|sought to|would (?:submit|contend|argue|urge))\b/i;
const SAID_BY_COUNSEL = /\b(?:it (?:is|was|has been) (?:also |further )?(?:submitted|contended|argued|urged|pointed out)|submissions? (?:were|was|have been) (?:made|advanced)|(?:is|are|was|were) (?:vehemently |strenuously |also |stoutly )?(?:submitted|contended|argued|urged|opposed|supported|resisted|countered|defended)) (?:by|on behalf of)\b/i;
const PARTY = /\b(?:appellants?|petitioners?|respondents?|applicants?|state|union of india|accused|complainant|revenue|assessee|claimants?|insurer|defendants?|plaintiffs?)\b/i;
const PARTY_SUBM = /^(?:the\s+)?(?:appellants?|petitioners?|respondents?|applicants?|state|complainant|accused)(?:\s+no\.?\s*\d+)?[^.]{0,60}\b(?:submit|contend|argu|urg|plead)/i;
const LOWER_FORUM = /before the (?:high court|trial court|tribunal|commission|appellate|district|sessions|magistrate|single judge|division bench|learned single|authority|nclt|nclat|arbitra)|in (?:the|its|his|their) (?:writ petition|suit|plaint|complaint|application|reply|written statement|appeal before|counter|objections?)/i;

/** strong = clearly counsel arguing before this Court (enter submissions phase); weak = continuation inside it */
export function isSubmission(text: string, weak = false): boolean {
  const h = text.slice(0, 500);
  if (/^(?:before|by|in) the (?:high court|trial court|tribunal|commission|appellate)/i.test(h)) return false;
  const cs = COUNSEL_SAYS.exec(h) ?? SAID_BY_COUNSEL.exec(h);
  if (cs) {
    const sent = h.slice(Math.max(0, h.lastIndexOf(".", cs.index) + 1), cs.index + cs[0].length + 120);
    if (!LOWER_FORUM.test(sent) || /before (?:us|this court)/i.test(sent)) return true;
  }
  if (/\b(?:submit|contend|argu|urg)\w*\b[^.]{0,30}\bbefore (?:us|this court)\b/i.test(h)) return true;
  if (PARTY_SUBM.test(h) && !LOWER_FORUM.test(h.slice(0, 250))) return true;
  if (weak) {
    if (CONTINUATION.test(text)) return true;
    if (ATTRIB.test(h) && PARTY.test(h)) return true;
  }
  return false;
}

const STRONG_COURT_VOICE = /\b(?:we (?:are|will|can|could|should|feel|propose|intend|do|have decided|have (?:also |carefully |thus )?(?:gone|seen|considered|perused|examined|noted|found|already)|do not|don't|cannot|can not|are (?:not |unable|of the|inclined|satisfied|persuaded|convinced|in agreement|in respectful|constrained|afraid|conscious|mindful|concerned with|clear|fortified)|find|hold|agree|disagree|would like|proceed|shall|now|have (?:considered|given|carefully|examined|perused|gone|bestowed|analy[sz]ed|scrutini[sz]ed|noticed|already|no hesitation|to (?:examine|consider|decide|see|deal))|may (?:now|briefly|also|note|refer|usefully|advert|observe|notice|at this|here|profitably|gainfully|first)|need (?:to|not)|must|think|deem|see no|see any|have to|will (?:now|first|deal|examine|consider)|would (?:now|first|deal|examine|consider|also)|accordingly|therefore|thus|are therefore|also (?:find|note|notice|observe|hold)|note|notice|observe|reiterate|consider it|answer|conclude|direct|allow|dismiss|set aside|quash|uphold|affirm|reverse|remit|remand|turn|begin|start|first|examine|discuss|deal|hasten|record|reproduce|extract|quote)|in our (?:view|opinion|considered|humble|estimation|assessment|understanding)|as we (?:proceed|shall|have|see|find|noted)|our (?:view|analysis|conclusion|opinion|findings?|answer|reasoning|discussion|determination|decision|judgment)|this court (?:is of|finds|holds|is inclined|is not inclined|is satisfied|is unable|is constrained|deems|considers it|is persuaded|is convinced|has (?:carefully|considered|given|examined|perused|gone)))\b/i;

export function hasCourtVoice(text: string): RegExpExecArray | null {
  const unq = text.replace(/[“"][^”"]{0,4000}[”"]/g, " ").replace(/‘[^’]{40,4000}’/g, " ");
  return STRONG_COURT_VOICE.exec(unq);
}

export interface Segment { idx: number; reason: string; phases: Phase[] }

/** One pass over paragraphs: assigns phase (background/facts/submissions) and finds where the court's own
 *  analysis begins. Returns null if no boundary (=> we can't guarantee no leak). */
export function segment(paras: Para[]): Segment | null {
  let substantive = 0;
  let phase: Phase = paras.some((p, i) => i < 30 && p.heading && /fact/i.test(p.heading)) ? "background" : "facts";
  const phases: Phase[] = [];
  let lastSubmParent: string | null = null;
  let issueMode = false;
  const nextSubm = (i: number) => {
    for (let j = i + 1; j < Math.min(paras.length, i + 3); j++) {
      const q = paras[j]!;
      if (q.heading && !q.text) { if (SUBM_HEAD.test(q.heading) && !ANALYSIS_HEAD.test(q.heading)) return true; continue; }
      if (q.heading && SUBM_HEAD.test(q.heading)) return true;
      return isSubmission(q.text);
    }
    return false;
  };
  for (let i = 0; i < paras.length; i++) {
    const p = paras[i]!;
    const headingHere = p.heading && (!p.text || i === 0 || paras[i - 1]?.heading !== p.heading) ? p.heading : null;
    if (headingHere) {
      const hh = headingHere.replace(/[:–-]\s*$/, "");
      const lowerHead = /\b(?:high court|trial court|tribunal|clb|nclt|nclat|single judge|division bench|appellate|lower|courts? below|commission|authority|sessions|magistrate|district|arbitra\w*|impugned|labour court|executing court|civil court|forum|adjudicating|assessing|commissioner)\b/i.test(hh) && !/\bthis court|our\b/i.test(hh);
      if (SUBM_HEAD.test(hh) && !/analysis|discussion|consideration|finding|conclusion|reason/i.test(hh)) phase = "submissions";
      else if (lowerHead && phase !== "submissions") { phase = "facts"; }
      else if (phase !== "submissions" && /^(?:[A-Z]\.|[IVX]{1,4}\.|\d{1,2}\.)?\s*(?:the\s+)?(?:(?:short|main|core|limited|sole|only)\s+)?(?:issues?|questions?|points?)(?:\s+(?:for|before|of|involved|arising|that arise|raised|to be))?\b[^.]{0,40}$/i.test(hh) && !/\b(?:our|answer|finding|decision|determination|discussion|analysis)/i.test(hh)) {
        // soft boundary: only issue statements or counsel submissions may follow
        issueMode = true;
        if (!p.text) { phases.push(phase); continue; }
      }
      else if (ANALYSIS_HEAD.test(hh) && !/^(?:[A-Z]\.|[IVX]{1,4}\.|\d{1,2}\.)?\s*(?:the\s+)?(?:brief\s+)?(?:facts?|background)/i.test(hh))
        return { idx: i, reason: `heading: ${headingHere}`, phases };
      else if (phase === "submissions") return { idx: i, reason: `non-submission heading after submissions: ${headingHere}`, phases };
      else if (FACTS_HEAD.test(hh)) phase = /fact/i.test(hh) ? "facts" : phase === "background" ? "background" : "facts";
      if (!p.text) { phases.push(phase); continue; }
    }
    const t = p.text.replace(/^[“"‘'(]+/, "");
    const subm = isSubmission(t, phase === "submissions");
    if (issueMode && !subm) {
      const issueStmt = (/\bwhether\b|\?\s*$/i.test(t) || /^\(?[ivx]{1,4}\)|^\(?[a-h]\)/i.test(t)) && t.split(/\s+/).length < 150 && !hasCourtVoice(t);
      if (issueStmt) { phases.push(phase); continue; }
      return { idx: i, reason: `after issues heading: ${t.slice(0, 60)}`, phases };
    }
    if (subm) issueMode = false;
    const parent = p.num?.includes(".") ? p.num.split(".")[0]! : null;
    const isHeard = /^(?:we have (?:also )?heard|heard|having heard|we heard)\b/i.test(t);
    if (isHeard) {
      const short = t.split(/\s+/).length < 70;
      const evaluative = /\b(?:perused|considered|gone through|examined|scrutini|analy[sz])\w*\b[^.]*$/i.test(t.split(/(?<=\.)\s/)[0] ?? "") && /\b(?:we|our)\b/i.test(t.slice(30));
      if (substantive === 0 && short) { phases.push(phase); continue; } // "1. Heard learned counsel for the parties."
      if (short && nextSubm(i)) { phase = "submissions"; phases.push(phase); continue; }
      const rest = t.replace(/^[^.]*(?:\.|$)/, "");
      if (hasCourtVoice(rest)) return { idx: i, reason: `court-voice in heard para: ${t.slice(0, 60)}`, phases };
      if (subm && !short) { phase = "submissions"; phases.push(phase); lastSubmParent = p.num?.split(".")[0] ?? null; continue; }
      return { idx: i, reason: `heard+no submissions follow: ${t.slice(0, 60)}${evaluative ? " (eval)" : ""}`, phases };
    }
    const cv = hasCourtVoice(t);
    if (cv && substantive <= 1 && !subm) { phases.push("drop" as Phase); substantive++; continue; } // intro paragraph that previews the outcome
    if (cv && !(isHeard && t.split(/\s+/).length < 70)) return { idx: i, reason: `court-voice: …${t.slice(Math.max(0, cv.index - 20), cv.index + 50)}`, phases };
    const firstSent = t.split(/(?<=[.?!])\s+(?=[A-Z“"‘(])/)[0] ?? t;
    const procedural = /^(?:hence|thus|therefore|accordingly|consequently|in (?:the )?light of the aforesaid developments|in (?:these|such) circumstances|it is in (?:these|this)|that is how|this is how)\b/i.test(t) && t.split(/\s+/).length < 80 &&
      /\b(?:prefer(?:s|red)?|fil(?:ed|es)|approach(?:ed|es)?|before (?:this|the supreme) court|before us|present (?:appeal|petition|special leave)|this (?:appeal|petition)|instant (?:appeal|petition)|special leave|assail\w*|challeng\w*|aggrieved|engaged|moved)\b/i.test(t) && !hasCourtVoice(t);
    const counselSummary = (isSubmission(firstSent) || /\bit (?:was|is|has been) (?:further |also |thus |therefore |accordingly )?(?:submitted|contended|argued|urged|prayed|pointed out|canvassed)\b/i.test(firstSent) ||
      /\b(?:counsel|advocate|a\.?s\.?g|solicitor general)\b[^.]{0,200}\b(?:submit|contend|argu|urg|pray|implor|sought|seek|conclud|sum|reiterat|insist)\w*/i.test(firstSent)) && !hasCourtVoice(t);
    if (procedural) { phases.push(phase); if (!/^(?:leave granted|delay condoned)/i.test(t)) substantive++; continue; }
    if (counselSummary && (phase === "submissions" || isSubmission(t))) { phase = "submissions"; lastSubmParent = p.num?.split(".")[0] ?? lastSubmParent; phases.push(phase); substantive++; continue; }
    if (ANALYSIS_START.test(t) && !(subm && !/^(?:we|in our|this court|having|in view|in light|for the reasons|thus|hence|accordingly|consequently|therefore)/i.test(t))) {
      if (/^(?:leave granted|delay condoned)/i.test(t)) { phases.push(phase); continue; }
      return { idx: i, reason: `start: ${t.slice(0, 60)}`, phases };
    }
    if (subm) { phase = "submissions"; lastSubmParent = p.num?.split(".")[0] ?? lastSubmParent; }
    else if (phase === "submissions") {
      // a non-attributed paragraph after the submissions began: allowed only as a sub-paragraph / continuation of a submission
      const isSub = parent !== null && parent === lastSubmParent;
      const unnumbered = p.num === null;
      if (!isSub && !unnumbered) return { idx: i, reason: `non-attributed para after submissions: ${t.slice(0, 60)}`, phases };
    }
    if (!/^(?:leave granted|delay condoned|permission to file|issue notice)/i.test(t)) substantive++;
    phases.push(phase);
  }
  return null;
}

// ───────────── sentence-level outcome filter ─────────────

const ABBR = /(?:\b(?:No|Nos|Mr|Mrs|Ms|Dr|Smt|Shri|Sh|Ltd|Pvt|Co|Corpn|Ors|Anr|vs|v|Rs|S|Ss|Sec|Secs|Art|Arts|Cl|Para|Paras|para|paras|Sr|Adv|Advs|Hon|Hon'ble|i\.e|e\.g|viz|etc|Cr|Crl|Civ|Govt|Dept|Addl|Spl|Dy|Jt|Asstt|Asst|Dist|Distt|Supp|Vol|pp|p|ibid|cf|St|Mt|Bros|Inc|Jr|Prof|Gen|Col|Lt|Capt|Maj|Ex|Exh|Ext|Ex\.P|u\/s|r\/w|w\.e\.f|Ld|ld|Spl|SCC|SCR|AIR|INSC|Misc|Cri|Ref|Regd|Approx|approx|Sl|S\.No|Sub|Ch|O|r|R|Or|J|JJ|CJ|CJI)|\b[A-Z])\.$/;

export function splitSentences(text: string): string[] {
  const parts = text.split(/(?<=[.?!][’”"')\]]?)\s+(?=[A-Z“"‘(\[])/);
  const out: string[] = [];
  for (const part of parts) {
    if (out.length && (ABBR.test(out[out.length - 1]!) || /\d\.$/.test(out[out.length - 1]!) && /^\d/.test(part))) out[out.length - 1] += " " + part;
    else out.push(part);
  }
  return out;
}

const OUTCOME_VERB = String.raw`(?:allow(?:s|ed|ing)?|dismiss(?:es|ed|ing)?|set(?:s|ting)? aside|quash(?:es|ed|ing)?|uph(?:e|o)lds?|affirm(?:s|ed|ing)?|revers(?:e|es|ed|ing)|restor(?:e|es|ed|ing)|remand(?:s|ed|ing)?|remit(?:s|ted|ting)?|interfer(?:e|es|ed|ence|ing)|reject(?:s|ed|ing)?|grant(?:s|ed|ing)?|declin(?:e|es|ed|ing)|sustain(?:s|ed)?|modif(?:y|ies|ied)|direct(?:s|ed)?|acquit(?:s|ted)?|convict(?:s|ed)?)`;

const ALWAYS_DROP: [RegExp, string][] = [
  // first-person plural: the bench's own voice (kept only for whitelisted procedural sentences below)
  [/\b(?:we|our|ourselves)\b/i, "court-voice(we/our)"],
  [new RegExp(String.raw`\bus\b.{0,60}\b${OUTCOME_VERB}\b|\b${OUTCOME_VERB}\b.{0,60}\bby us\b`, "i"), "us+outcome"],
  [/\b(?:result of the case|headnotes? prepared by|no order as to costs?|pending (?:interlocutory )?applications?,? if any|stand(?:s)? disposed of|appeals? (?:is|are|stands?) (?:hereby )?(?:allowed|dismissed|disposed)|petitions? (?:is|are|stands?) (?:hereby )?(?:allowed|dismissed|disposed)|in the result|resultantly,? (?:the )?(?:appeal|petition|impugned|order|judgment)|ordered accordingly)\b/i, "operative"],
  [/\b(?:for the (?:foregoing|aforesaid|above|aforementioned) (?:reasons|discussion)|hereinafter (?:stated|recorded|discussed|given|set out)|for (?:the )?reasons (?:stated|recorded|given|mentioned|discussed|to follow|that follow)|as (?:discussed|held|noticed|observed) (?:above|hereinabove|hereinbelow|below)|in view of the (?:above|foregoing|aforesaid|discussion)|in (?:the )?light of the (?:above|foregoing|aforesaid|discussion)|as we shall|shall be discussed|discussed (?:hereinafter|later|below))\b/i, "court-reasoning-ref"],
];
const DROP_UNLESS_ATTRIBUTED: [RegExp, string][] = [
  [/\b(?:appeals?|petitions?|applications?|sl[p]s?)\b.{0,40}\b(?:is|are|stands?|must|deserves?|deserve|should|shall|ought|has to|have to|is liable|are liable|would|will|merits?|needs? to)\b.{0,30}\b(?:allowed|dismissed|rejected|accepted|succeed|fail|disposed)\b/i, "appeal-outcome"],
  [/\b(?:impugned|high court'?s?|tribunal'?s?|trial court'?s?|appellate court'?s?|lower courts?'?|courts? below)\b.{0,80}\b(?:is|are|stands?|deserves?|deserve|must|cannot|can ?not|is liable|are liable|is hereby|are hereby|would have to|has to|have to|needs? to|ought)\b.{0,40}\b(?:set aside|quashed|upheld|affirmed|sustained|sustainable|unsustainable|untenable|interfered|erroneous|bad in law|illegal|perverse|correct|justified|unjustified|faulted|restored|reversed|maintained|legal|valid|invalid)\b/i, "lower-order-evaluation"],
  [/\b(?:cannot be (?:accepted|countenanced|sustained|upheld|faulted|appreciated)|not acceptable|(?:has|have|carries|carry) (?:no )?(?:force|merit|substance)|no force|without force|misplaced|misconceived|does not hold water|well taken|is fortified|find(?:s)? favour|impress(?:es)? us|liable to be (?:set aside|quashed|dismissed|allowed|rejected)|no merit|devoid of (?:any )?merit|lacks? (?:any )?merit|without (?:any )?merit|merits? acceptance|well[- ]founded|has (?:no )?substance|no substance|no infirmity|no illegality|no (?:manifest )?error|cannot be faulted|rightly|wrongly|erred|erroneously|committed (?:a |an )?(?:grave |manifest |serious )?error|error apparent|misdirected|misconstrued|perverse|unsustainable|untenable|cannot be sustained|cannot stand|not sustainable|fell into error|patent(?:ly)? illegal)\b/i, "evaluative"],
  [/\b(?:we conclude|in conclusion|to conclude|answer(?:ed)? (?:the|in the) (?:question|issue|reference)|it is (?:hereby )?held|(?:is|are) hereby)\b/i, "holding"],
  [/\b(?:this court|the supreme court|this bench)\b.{0,40}\b(?:finds?|holds?|is of the|is inclined|is not inclined|is satisfied|is unable|deems|considers|concludes|is constrained|is persuaded|is convinced|would|will|shall|cannot|must)\b/i, "court-voice(this court)"],
];

const LOWER_REPORT = /\b(?:high court|trial court|tribunal|learned (?:single )?judge|single judge|sessions (?:court|judge)|magistrate|courts? below|division bench|appellate (?:court|authority|tribunal)|commission|forum|authority|nclt|nclat|arbitrator|arbitral tribunal|district (?:court|judge)|civil court|first appellate court|it)\b[^.]{0,200}\b(?:held|holding|observed|observing|opined|found|finding|concluded|concluding|noted|noting|reasoned|was of the view|took the view|recorded|returned|ruled|declared|dismissed|allowed|rejected|quashed|set aside|upheld|affirmed|reversed|granted|refused)\b/i;
const WHITELIST = [
  /^(?:\d+\.\s*)?(?:we have|have) heard (?:the )?(?:learned |ld\.? )?(?:senior )?(?:counsel|advocates?|parties|the parties|submissions|arguments)[^.]{0,120}\.?$/i,
  /^(?:\d+\.\s*)?with the consent of (?:the )?(?:learned )?(?:counsel|parties)[^.]{0,40}, (?:we|the matter)[^.]{0,60}(?:heard|taken up)[^.]{0,60}\.?$/i,
];

export function filterSentences(text: string, advocate: boolean, dropped: string[]): string {
  const sents = splitSentences(text);
  const keep: string[] = [];
  for (const s of sents) {
    let reason: string | null = null;
    if (!WHITELIST.some((w) => w.test(s.trim()))) {
      for (const [re, why] of ALWAYS_DROP) if (re.test(s)) { reason = why; break; }
      if (!reason) {
        const lowerReport = LOWER_REPORT.test(s) && !/\b(?:has|have|had) (?:clearly |also |thus )?(?:erred|committed)|\b(?:is|are) (?:clearly )?(?:erroneous|unsustainable|untenable|perverse)\b/i.test(s);
        const attributed = advocate || lowerReport || (ATTRIB.test(s) && !/\b(?:we|this court)\b/i.test(s));
        if (!attributed) for (const [re, why] of DROP_UNLESS_ATTRIBUTED) if (re.test(s)) { reason = why; break; }
      }
    }
    if (reason) dropped.push(`[${reason}] ${s.slice(0, 200)}`);
    else keep.push(s);
  }
  return keep.join(" ").trim();
}

// ───────────── main extraction ─────────────

export function extract(raw: string, parties?: PartyNames): Extracted {
  raw = raw.normalize("NFKC");
  const format: "new" | "old" = /Judgment\s*\/\s*Order\s+of\s+the\s+Supreme\s+Court/i.test(raw) ? "new" : "old";
  const pages = cleanPages(raw, format);
  const text = pages.join("\n");
  const res: Extracted = { format, benchNames: [], titleLine: null, docketLine: null, caption: null, issue: null, kept: [], boundary: null, totalParas: 0, droppedSentences: [] };

  // title + docket from first page top
  const firstLines = (raw.split("\f")[0] ?? "").split("\n").map((l) => (format === "old" ? stripMarginLetters(l) : l));
  const di = firstLines.findIndex((l) => /^\s*\((?:[A-Za-z .()/'-]*?)(?:No|Nos)\.?\s*[\d.,\s-]+.*of\s+\d{4}/i.test(l) || /^\s*\((?:Civil|Criminal|Writ|Special|Transfer|Review|Curative|Contempt|Original|Arbitration|Election|Suo|Reference|Diary|SLP|Misc)/i.test(l));
  if (di > 0) {
    let j = di;
    const dl = [firstLines[j]!];
    while (!/\)\s*$/.test(dl.join(" ").trim()) && j + 1 < firstLines.length && j - di < 3) dl.push(firstLines[++j]!);
    res.docketLine = norm(dl.join(" ")).replace(/^\(|\)$/g, "");
    const tl: string[] = [];
    for (let k = di - 1; k >= 0; k--) {
      const l = firstLines[k]!;
      if (!l.trim()) { if (tl.length) break; else continue; }
      if (SCR_HEADER.test(l) || /S\.C\.R\./.test(l) || /INSC/.test(l)) break;
      tl.unshift(l);
    }
    res.titleLine = norm(tl.join(" ")).replace(/\s+v\.\s*$/, " v.");
  }

  {
    const top = norm(firstLines.slice(0, 40).join(" "));
    const bm = /\[([A-Z][^\[\]]{2,400}?),?\s*\*?\s*(?:JJ|J|CJI)\.?\s*\]/.exec(top);
    if (bm) {
      res.benchNames = bm[1]!
        .replace(/\*/g, "")
        .replace(/,?\s*\b(?:CJI|C\.J\.I\.?|CJ)\b\.?/g, "")
        .split(/\s*,\s*|\s+and\s+/)
        .map((x) => x.trim().replace(/[,.]$/, (m) => (m === "." ? "." : "")))
        .filter((x) => x.length > 2 && /[A-Za-z]{2}/.test(x));
    }
  }
  let bodyStart: number;
  let bodyEnd: number;
  if (format === "new") {
    res.issue = between(text, /Issue(?:s)? for Consideration/i, /\n\s*(?:Headnotes|Held\s*:|List of|Case Law Cited)/i);
    res.caption = between(text, /Case Arising From/i, /\n\s*(?:Appearances for Parties|Judgment\s*\/\s*Order)/i);
    const m = /Judgment\s*\/\s*Order\s+of\s+the\s+Supreme\s+Court/i.exec(text)!;
    bodyStart = m.index + m[0].length;
  } else {
    const cm = /\n\s*((?:CIVIL|CRIMINAL|ORIGINAL|EXTRA-?ORDINARY|ADVISORY|INHERENT)[A-Z ]*JURISDICTION\s*:)/.exec(text);
    const dm = /The\s+(?:Judgment|Order|Judgement)s?\s+of\s+the\s+Court\s+(?:was|were)\s+delivered\s+by/i.exec(text) ?? /\n\s*(?:J\s*U\s*D\s*G\s*M\s*E\s*N\s*T|O\s*R\s*D\s*E\s*R)\s*\n/.exec(text);
    if (!cm || !dm) return { ...res, skip: "old-format: caption/body start not found" };
    const capEnd = /\n[^\n]*(?:Advs?\.|Advocates?|In-person|in person|Sr\. Adv)/.exec(text.slice(cm.index));
    res.caption = norm(text.slice(cm.index, cm.index + (capEnd ? capEnd.index : 400))).slice(0, 800);
    bodyStart = dm.index + dm[0].length;
  }
  const endM = /\n\s*(?:Result of the case|Headnotes prepared by|Headnotes prepared|Appeals? (?:allowed|dismissed)\.?\s*$)/im.exec(text.slice(bodyStart));
  bodyEnd = endM ? bodyStart + endM.index : text.length;
  let body = text.slice(bodyStart, bodyEnd);
  // drop "Judgment"/"Order" title + author line(s) at start
  const bl = body.split("\n");
  let s = 0;
  for (let n = 0; s < bl.length && n < 12; s++, n++) {
    const t = bl[s]!.trim();
    if (!t || /^(?:J\s*U\s*D\s*G\s*M\s*E\s*N\s*T|O\s*R\s*D\s*E\s*R|Judgment|Order|Common Judgment|Final Order)$/i.test(t)) continue;
    if (/^[A-Z][\w.'’ -]{2,60},\s*(?:J|JJ|CJI|C\.J\.I|C\.J)\.?(?:\s*\(.*\))?$/i.test(t) || /^\[?[A-Z][\w.'’ -]+,\s*J\.?\]?$/.test(t)) continue;
    break;
  }
  body = bl.slice(s).join("\n");
  // separate opinions / later judgments: stop at a second author line
  const paras = splitParas(body);
  if (res.titleLine && res.titleLine.length > 12) {
    const esc = res.titleLine.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
    const re = new RegExp(`\\s${esc}(?=\\s)`, "g");
    for (const p of paras) p.text = p.text.replace(re, "");
  }
  res.totalParas = paras.length;
  if (paras.length < 3) return { ...res, skip: "too few paragraphs" };
  const b = segment(paras);
  if (!b) return { ...res, skip: "no reasoning boundary found" };
  res.boundary = { idx: b.idx, reason: b.reason, text: (paras[b.idx]!.heading ? `[${paras[b.idx]!.heading}] ` : "") + paras[b.idx]!.text.slice(0, 160) };
  if (b.idx < 2) return { ...res, skip: `boundary too early (${b.reason})` };

  // sides for submission paragraphs
  let prevSide: "petitioner" | "respondent" | null = null;
  const parentSide: Record<string, "petitioner" | "respondent" | null> = {};
  let headingSide: "petitioner" | "respondent" | null = null;
  for (let i = 0; i < b.idx; i++) {
    const p = paras[i]!;
    const phase = b.phases[i] ?? "facts";
    if ((phase as string) === "drop") { res.droppedSentences.push(`[intro-paragraph] ${p.text.slice(0, 200)}`); continue; }
    if (p.heading && (!p.text || paras[i - 1]?.heading !== p.heading)) {
      const hs = /appellant|petitioner/i.test(p.heading) ? "petitioner" : /respondent/i.test(p.heading) ? "respondent" : null;
      headingSide = hs;
    }
    if (!p.text) continue;
    let side: "petitioner" | "respondent" | null = null;
    if (phase === "submissions") {
      const parent = p.num?.includes(".") ? p.num.split(".")[0]! : null;
      let sd: any = isSubmission(p.text, true) ? sideOf(p.text, prevSide, parties) : undefined;
      if (sd === undefined || sd === null) {
        if (parent && parentSide[parent] !== undefined) sd = parentSide[parent];
        else if (headingSide) sd = headingSide;
        else if (prevSide && CONTINUATION.test(p.text)) sd = prevSide;
        else sd = null;
      }
      if (sd === "amicus") sd = null;
      side = sd ?? null;
      if (side) prevSide = side;
      if (p.num && !p.num.includes(".")) parentSide[p.num] = side;
    }
    const advocate = side !== null;
    const filtered = filterSentences(p.text, advocate, res.droppedSentences);
    if (filtered.split(/\s+/).length < 3) continue;
    res.kept.push({ ...p, text: filtered, phase, side, advocate });
  }
  return res;
}
