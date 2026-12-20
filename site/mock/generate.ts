// Mock data generator for the "Jev v. The Court" site.
// Writes contract-conformant JSON (src/lib/site-types.ts) into data/site-mock/.
// Run: bun site/mock/generate.ts
import { mkdir, rm } from "node:fs/promises";
import { join } from "node:path";
import type {
  SiteIndex,
  CountrySummary,
  CaseSummary,
  CaseDetail,
  CalibrationBin,
  JusticeScore,
  LiveCase,
} from "../../src/lib/site-types";
import type { Side } from "../../src/lib/types";

const OUT = join(import.meta.dir, "../../data/site-mock");

// ───────────── seeded RNG ─────────────
function mulberry32(a: number) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rng = mulberry32(20261219);
const rand = (a = 0, b = 1) => a + (b - a) * rng();
const randInt = (a: number, b: number) => Math.floor(rand(a, b + 1));
const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(rng() * xs.length)]!;
const gauss = () => {
  let u = 0,
    v = 0;
  while (u === 0) u = rng();
  while (v === 0) v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
};
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
const logit = (p: number) => Math.log(p / (1 - p));
const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));
const r3 = (x: number) => Math.round(x * 1000) / 1000;
const shuffle = <T,>(xs: T[]) => {
  for (let i = xs.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [xs[i], xs[j]] = [xs[j]!, xs[i]!];
  }
  return xs;
};

// ───────────── justices ─────────────
type J = { id: string; name: string; short: string; ideo: number; title: string };
const JUSTICES: Record<string, J> = {
  roberts: { id: "john_g_roberts_jr", name: "John G. Roberts, Jr.", short: "Roberts", ideo: 0.6, title: "Chief Justice Roberts" },
  kennedy: { id: "anthony_m_kennedy", name: "Anthony M. Kennedy", short: "Kennedy", ideo: 0.3, title: "Justice Kennedy" },
  thomas: { id: "clarence_thomas", name: "Clarence Thomas", short: "Thomas", ideo: 3.0, title: "Justice Thomas" },
  ginsburg: { id: "ruth_bader_ginsburg", name: "Ruth Bader Ginsburg", short: "Ginsburg", ideo: -2.7, title: "Justice Ginsburg" },
  breyer: { id: "stephen_g_breyer", name: "Stephen G. Breyer", short: "Breyer", ideo: -1.7, title: "Justice Breyer" },
  alito: { id: "samuel_a_alito_jr", name: "Samuel A. Alito, Jr.", short: "Alito", ideo: 2.5, title: "Justice Alito" },
  sotomayor: { id: "sonia_sotomayor", name: "Sonia Sotomayor", short: "Sotomayor", ideo: -2.9, title: "Justice Sotomayor" },
  kagan: { id: "elena_kagan", name: "Elena Kagan", short: "Kagan", ideo: -1.6, title: "Justice Kagan" },
  gorsuch: { id: "neil_gorsuch", name: "Neil Gorsuch", short: "Gorsuch", ideo: 1.4, title: "Justice Gorsuch" },
  kavanaugh: { id: "brett_m_kavanaugh", name: "Brett M. Kavanaugh", short: "Kavanaugh", ideo: 0.8, title: "Justice Kavanaugh" },
  barrett: { id: "amy_coney_barrett", name: "Amy Coney Barrett", short: "Barrett", ideo: 0.9, title: "Justice Barrett" },
  jackson: { id: "ketanji_brown_jackson", name: "Ketanji Brown Jackson", short: "Jackson", ideo: -2.6, title: "Justice Jackson" },
};
// seniority order (Chief first)
function benchFor(term: number): J[] {
  const k = (...ids: string[]) => ids.map((i) => JUSTICES[i]!);
  if (term <= 2017) return k("roberts", "kennedy", "thomas", "ginsburg", "breyer", "alito", "sotomayor", "kagan", "gorsuch");
  if (term <= 2019) return k("roberts", "thomas", "ginsburg", "breyer", "alito", "sotomayor", "kagan", "gorsuch", "kavanaugh");
  if (term <= 2021) return k("roberts", "thomas", "breyer", "alito", "sotomayor", "kagan", "gorsuch", "kavanaugh", "barrett");
  return k("roberts", "thomas", "alito", "sotomayor", "kagan", "gorsuch", "kavanaugh", "barrett", "jackson");
}

// ───────────── US cases ─────────────
// [term, docket, title, winner, split, d (+1 = petitioner's position is the conservative one), topic]
type Row = [number, string, string, "p" | "r", string, 1 | -1, string];
const US: Row[] = [
  [2016, "15-577", "Trinity Lutheran Church of Columbia, Inc. v. Comer", "p", "7-2", 1, "excluding a church from a state playground-resurfacing grant"],
  [2016, "15-1293", "Matal v. Tam", "r", "8-0", -1, "the disparagement clause of the Lanham Act"],
  [2016, "15-606", "Peña-Rodriguez v. Colorado", "p", "5-3", -1, "racial bias in jury deliberations"],
  [2016, "15-8049", "Buck v. Davis", "p", "6-2", -1, "race-based expert testimony at sentencing"],
  [2016, "15-1194", "Packingham v. North Carolina", "p", "8-0", -1, "barring registered sex offenders from social media"],
  [2016, "15-827", "Endrew F. v. Douglas County School District RE-1", "p", "8-0", -1, "the educational-benefit standard under the IDEA"],
  [2016, "16-341", "TC Heartland LLC v. Kraft Foods Group Brands LLC", "p", "8-0", 1, "venue in patent infringement suits"],
  [2016, "15-866", "Star Athletica, L.L.C. v. Varsity Brands, Inc.", "r", "6-2", 1, "copyright in the design of cheerleading uniforms"],
  [2016, "15-797", "Moore v. Texas", "p", "5-3", -1, "intellectual disability in capital sentencing"],
  [2016, "15-1262", "Cooper v. Harris", "r", "5-3", 1, "racial gerrymandering in North Carolina's districts"],
  [2016, "15-1189", "Impression Products, Inc. v. Lexmark International, Inc.", "p", "7-1", 1, "patent exhaustion after an authorized sale"],
  [2016, "16-466", "Bristol-Myers Squibb Co. v. Superior Court of California", "p", "8-1", 1, "specific personal jurisdiction over out-of-state claims"],
  [2017, "16-402", "Carpenter v. United States", "p", "5-4", -1, "warrantless access to cell-site location records"],
  [2017, "16-111", "Masterpiece Cakeshop, Ltd. v. Colorado Civil Rights Commission", "p", "7-2", 1, "a baker's refusal to create a wedding cake"],
  [2017, "16-1466", "Janus v. American Federation of State, County, and Municipal Employees", "p", "5-4", 1, "agency fees for public-sector unions"],
  [2017, "17-965", "Trump v. Hawaii", "p", "5-4", 1, "the presidential proclamation restricting entry"],
  [2017, "17-494", "South Dakota v. Wayfair, Inc.", "p", "5-4", 1, "state sales tax on remote sellers"],
  [2017, "16-285", "Epic Systems Corp. v. Lewis", "p", "5-4", 1, "class-action waivers in employment arbitration"],
  [2017, "16-476", "Murphy v. National Collegiate Athletic Association", "p", "6-3", 1, "the federal ban on state-authorized sports betting"],
  [2017, "16-980", "Husted v. A. Philip Randolph Institute", "p", "5-4", 1, "purging voter rolls for inactivity"],
  [2017, "15-1498", "Sessions v. Dimaya", "r", "5-4", 1, "the residual clause defining crimes of violence"],
  [2017, "16-1454", "Ohio v. American Express Co.", "r", "5-4", -1, "anti-steering rules in two-sided markets"],
  [2017, "16-1027", "Collins v. Virginia", "p", "8-1", -1, "the automobile exception and a home's curtilage"],
  [2017, "17-130", "Lucia v. Securities and Exchange Commission", "p", "7-2", 1, "the appointment of SEC administrative law judges"],
  [2017, "16-1140", "National Institute of Family and Life Advocates v. Becerra", "p", "5-4", 1, "compelled notices at crisis pregnancy centers"],
  [2018, "17-1091", "Timbs v. Indiana", "p", "9-0", -1, "incorporating the Excessive Fines Clause"],
  [2018, "18-422", "Rucho v. Common Cause", "p", "5-4", 1, "the justiciability of partisan gerrymandering"],
  [2018, "18-966", "Department of Commerce v. New York", "r", "5-4", -1, "a citizenship question on the census"],
  [2018, "17-1717", "American Legion v. American Humanist Association", "p", "7-2", 1, "a cross-shaped war memorial on public land"],
  [2018, "17-646", "Gamble v. United States", "r", "7-2", -1, "the dual-sovereignty doctrine"],
  [2018, "17-647", "Knick v. Township of Scott", "p", "5-4", 1, "federal-court access for takings claims"],
  [2018, "18-15", "Kisor v. Wilkie", "p", "9-0", 1, "deference to agency interpretations of their own rules"],
  [2018, "17-9572", "Flowers v. Mississippi", "p", "7-2", -1, "race-based peremptory strikes across six trials"],
  [2018, "17-8151", "Bucklew v. Precythe", "r", "5-4", -1, "an as-applied challenge to lethal injection"],
  [2018, "17-204", "Apple Inc. v. Pepper", "r", "5-4", 1, "consumer antitrust standing against an app store"],
  [2018, "18-302", "Iancu v. Brunetti", "r", "6-3", 1, "registration of immoral or scandalous trademarks"],
  [2018, "17-1702", "Manhattan Community Access Corp. v. Halleck", "p", "5-4", 1, "whether a public-access channel operator is a state actor"],
  [2018, "17-7505", "Madison v. Alabama", "p", "5-3", -1, "executing a prisoner with dementia"],
  [2019, "17-1618", "Bostock v. Clayton County", "p", "6-3", -1, "sexual orientation and gender identity under Title VII"],
  [2019, "18-587", "Department of Homeland Security v. Regents of the University of California", "r", "5-4", 1, "the rescission of DACA"],
  [2019, "18-1323", "June Medical Services L.L.C. v. Russo", "p", "5-4", -1, "admitting-privileges requirements for abortion providers"],
  [2019, "18-1195", "Espinoza v. Montana Department of Revenue", "p", "5-4", 1, "excluding religious schools from a scholarship program"],
  [2019, "18-9526", "McGirt v. Oklahoma", "p", "5-4", -1, "whether the Creek Reservation was disestablished"],
  [2019, "19-635", "Trump v. Vance", "r", "7-2", 1, "a state grand-jury subpoena for presidential records"],
  [2019, "19-715", "Trump v. Mazars USA, LLP", "p", "7-2", 1, "congressional subpoenas for a President's financial records"],
  [2019, "18-5924", "Ramos v. Louisiana", "p", "6-3", -1, "non-unanimous jury verdicts"],
  [2019, "19-7", "Seila Law LLC v. Consumer Financial Protection Bureau", "p", "5-4", 1, "removal protection for the CFPB director"],
  [2019, "18-556", "Kansas v. Glover", "p", "8-1", 1, "a traffic stop based on the registered owner's license"],
  [2019, "19-267", "Our Lady of Guadalupe School v. Morrissey-Berru", "p", "7-2", 1, "the ministerial exception for religious-school teachers"],
  [2019, "18-6135", "Kahler v. Kansas", "r", "6-3", -1, "abolishing the moral-incapacity insanity defense"],
  [2019, "18-877", "Allen v. Cooper", "r", "9-0", -1, "state sovereign immunity from copyright suits"],
  [2019, "19-465", "Chiafalo v. Washington", "r", "9-0", -1, "penalizing faithless presidential electors"],
  [2020, "19-123", "Fulton v. City of Philadelphia", "p", "9-0", 1, "a Catholic foster agency's exclusion from the city's program"],
  [2020, "19-1257", "Brnovich v. Democratic National Committee", "p", "6-3", 1, "Arizona's out-of-precinct and ballot-collection rules"],
  [2020, "18-956", "Google LLC v. Oracle America, Inc.", "p", "6-2", -1, "copying the Java API declaring code"],
  [2020, "19-840", "California v. Texas", "p", "7-2", -1, "the Affordable Care Act after the zeroed-out mandate"],
  [2020, "20-255", "Mahanoy Area School District v. B. L.", "r", "8-1", 1, "a school's power to punish off-campus speech"],
  [2020, "19-783", "Van Buren v. United States", "p", "6-3", -1, "the 'exceeds authorized access' clause of the CFAA"],
  [2020, "19-251", "Americans for Prosperity Foundation v. Bonta", "p", "6-3", 1, "compelled disclosure of charitable donors"],
  [2020, "20-107", "Cedar Point Nursery v. Hassid", "p", "6-3", 1, "a union-access regulation as a physical taking"],
  [2020, "19-511", "Facebook, Inc. v. Duguid", "p", "9-0", 1, "the definition of an autodialer"],
  [2020, "20-512", "National Collegiate Athletic Association v. Alston", "r", "9-0", 1, "NCAA limits on education-related benefits"],
  [2020, "19-292", "Torres v. Madrid", "p", "5-3", -1, "whether shooting a fleeing suspect is a seizure"],
  [2020, "19-5807", "Edwards v. Vannoy", "r", "6-3", -1, "retroactivity of the unanimous-jury rule"],
  [2020, "20-297", "TransUnion LLC v. Ramirez", "p", "5-4", 1, "Article III standing for class members"],
  [2021, "19-1392", "Dobbs v. Jackson Women's Health Organization", "p", "6-3", 1, "Mississippi's fifteen-week abortion ban"],
  [2021, "20-843", "New York State Rifle & Pistol Association, Inc. v. Bruen", "p", "6-3", 1, "New York's proper-cause requirement for carry licenses"],
  [2021, "20-1530", "West Virginia v. Environmental Protection Agency", "p", "6-3", 1, "the EPA's authority over power-plant emissions"],
  [2021, "21-418", "Kennedy v. Bremerton School District", "p", "6-3", 1, "a football coach's post-game prayer"],
  [2021, "20-1088", "Carson v. Makin", "p", "6-3", 1, "Maine's exclusion of religious schools from tuition aid"],
  [2021, "21-954", "Biden v. Texas", "p", "5-4", -1, "ending the Remain in Mexico policy"],
  [2021, "20-1800", "Shurtleff v. City of Boston", "p", "9-0", 1, "a religious flag on a City Hall flagpole"],
  [2021, "21-5592", "Ramirez v. Collier", "p", "8-1", -1, "a pastor's touch in the execution chamber"],
  [2021, "21-429", "Oklahoma v. Castro-Huerta", "p", "5-4", 1, "state jurisdiction over crimes in Indian country"],
  [2021, "21-499", "Vega v. Tekoh", "p", "6-3", 1, "Section 1983 suits for Miranda violations"],
  [2021, "20-1650", "Concepcion v. United States", "p", "5-4", -1, "new arguments at First Step Act resentencing"],
  [2021, "20-1009", "Shinn v. Martinez Ramirez", "p", "6-3", 1, "new evidence in federal habeas proceedings"],
  [2021, "20-219", "Cummings v. Premier Rehab Keller, P.L.L.C.", "r", "6-3", -1, "emotional-distress damages under Spending Clause statutes"],
  [2022, "20-1199", "Students for Fair Admissions, Inc. v. President and Fellows of Harvard College", "p", "6-2", 1, "race-conscious admissions at Harvard"],
  [2022, "21-476", "303 Creative LLC v. Elenis", "p", "6-3", 1, "a web designer and Colorado's public-accommodations law"],
  [2022, "22-506", "Biden v. Nebraska", "r", "6-3", -1, "the student-loan debt relief plan"],
  [2022, "21-1271", "Moore v. Harper", "r", "6-3", 1, "the independent state legislature theory"],
  [2022, "21-1086", "Allen v. Milligan", "r", "5-4", 1, "Alabama's congressional map under Section 2"],
  [2022, "21-376", "Haaland v. Brackeen", "p", "7-2", -1, "the Indian Child Welfare Act"],
  [2022, "21-454", "Sackett v. Environmental Protection Agency", "p", "9-0", 1, "wetlands as 'waters of the United States'"],
  [2022, "21-869", "Andy Warhol Foundation for the Visual Arts, Inc. v. Goldsmith", "r", "7-2", -1, "fair use and Warhol's Prince series"],
  [2022, "22-174", "Groff v. DeJoy", "p", "9-0", 1, "religious accommodation for a Sunday-off postal worker"],
  [2022, "21-1333", "Gonzalez v. Google LLC", "r", "9-0", -1, "Section 230 and algorithmic recommendations"],
  [2022, "21-1496", "Twitter, Inc. v. Taamneh", "p", "9-0", 1, "platform liability for aiding and abetting terrorism"],
  [2022, "22-138", "Counterman v. Colorado", "p", "7-2", -1, "the mental state required for true threats"],
  [2022, "21-468", "National Pork Producers Council v. Ross", "r", "5-4", 1, "California's Proposition 12 and the dormant Commerce Clause"],
  [2022, "22-58", "United States v. Texas", "p", "8-1", -1, "state standing to challenge immigration enforcement priorities"],
  [2022, "22-148", "Jack Daniel's Properties, Inc. v. VIP Products LLC", "p", "9-0", 1, "a parody dog toy and trademark law"],
  [2023, "22-451", "Loper Bright Enterprises v. Raimondo", "p", "6-2", 1, "Chevron deference"],
  [2023, "23-939", "Trump v. United States", "p", "6-3", 1, "presidential immunity from criminal prosecution"],
  [2023, "23-719", "Trump v. Anderson", "p", "9-0", 1, "Section 3 of the Fourteenth Amendment and ballot access"],
  [2023, "22-859", "Securities and Exchange Commission v. Jarkesy", "r", "6-3", -1, "jury trials for SEC civil penalties"],
  [2023, "23-411", "Murthy v. Missouri", "p", "6-3", -1, "government pressure on social-media moderation"],
  [2023, "22-277", "Moody v. NetChoice, LLC", "p", "9-0", 1, "state laws restricting platform content moderation"],
  [2023, "23-175", "City of Grants Pass v. Johnson", "p", "6-3", 1, "punishing public camping by homeless people"],
  [2023, "23-5572", "Fischer v. United States", "p", "6-3", -1, "the obstruction statute and January 6 defendants"],
  [2023, "22-976", "Garland v. Cargill", "r", "6-3", -1, "whether bump stocks are machineguns"],
  [2023, "23-235", "Food and Drug Administration v. Alliance for Hippocratic Medicine", "p", "9-0", -1, "standing to challenge mifepristone approvals"],
  [2023, "23-108", "Snyder v. United States", "p", "6-3", 1, "gratuities to state and local officials"],
  [2023, "22-915", "United States v. Rahimi", "p", "8-1", -1, "disarming people under domestic-violence restraining orders"],
  [2023, "22-448", "Consumer Financial Protection Bureau v. Community Financial Services Association of America", "p", "7-2", -1, "the CFPB's funding mechanism"],
  [2023, "22-1008", "Corner Post, Inc. v. Board of Governors of the Federal Reserve System", "p", "6-3", 1, "when APA claims accrue"],
  [2023, "22-807", "Alexander v. South Carolina State Conference of the NAACP", "p", "6-3", 1, "South Carolina's First Congressional District"],
  [2024, "23-477", "United States v. Skrmetti", "r", "6-3", -1, "Tennessee's ban on gender-affirming care for minors"],
  [2024, "24-656", "TikTok Inc. v. Garland", "r", "9-0", -1, "the divest-or-ban law for TikTok"],
  [2024, "23-1122", "Free Speech Coalition, Inc. v. Paxton", "r", "6-3", -1, "age verification for adult websites"],
  [2024, "24-297", "Mahmoud v. Taylor", "p", "6-3", 1, "parental opt-outs from LGBTQ-themed storybooks"],
  [2024, "23-1038", "Food and Drug Administration v. Wages and White Lion Investments, LLC", "p", "9-0", 1, "the FDA's denial of flavored e-cigarette applications"],
  [2024, "23-852", "Bondi v. VanDerStok", "p", "7-2", -1, "ATF's rule on ghost-gun kits"],
  [2024, "24-316", "Kennedy v. Braidwood Management, Inc.", "p", "6-3", -1, "the appointment of the Preventive Services Task Force"],
  [2024, "23-1039", "Ames v. Ohio Department of Youth Services", "p", "9-0", 1, "the 'background circumstances' rule for majority-group plaintiffs"],
  [2024, "23-1141", "Smith & Wesson Brands, Inc. v. Estados Unidos Mexicanos", "p", "9-0", 1, "Mexico's suit against American gun makers"],
  [2024, "22-7466", "Glossip v. Oklahoma", "p", "5-3", -1, "a capital conviction resting on false testimony"],
  [2024, "23-1275", "Medina v. Planned Parenthood South Atlantic", "p", "6-3", 1, "a private right to enforce Medicaid's free-choice-of-provider provision"],
  [2024, "24-154", "Catholic Charities Bureau, Inc. v. Wisconsin Labor and Industry Review Commission", "p", "9-0", 1, "a religious exemption from unemployment taxes"],
  [2024, "23-191", "Williams v. Reed", "p", "5-4", -1, "exhausting state remedies before a Section 1983 suit"],
  [2024, "23-621", "Lackey v. Stinnie", "p", "6-3", 1, "attorney's fees after a preliminary injunction"],
  [2025, "24-1287", "Learning Resources, Inc. v. Trump", "p", "6-3", -1, "tariffs under the International Emergency Economic Powers Act"],
  [2025, "24-539", "Chiles v. Salazar", "p", "8-1", 1, "Colorado's ban on conversion therapy for minors"],
  [2025, "24-109", "Louisiana v. Callais", "p", "6-3", 1, "a second majority-Black district under the Voting Rights Act"],
  [2025, "24-38", "Little v. Hecox", "p", "6-3", 1, "Idaho's law on transgender athletes in girls' sports"],
  [2025, "25-332", "Trump v. Slaughter", "p", "6-3", 1, "the President's power to remove FTC commissioners"],
  [2025, "24-568", "Bost v. Illinois State Board of Elections", "p", "7-2", 1, "a candidate's standing to challenge ballot-receipt rules"],
  [2025, "24-781", "First Choice Women's Resources Centers, Inc. v. Platkin", "p", "9-0", 1, "a state subpoena for a pregnancy center's donor records"],
  [2025, "24-813", "Hencely v. Fluor Corp.", "r", "5-4", 1, "tort suits against military contractors"],
  [2025, "24-5774", "Villarreal v. Texas", "r", "7-2", -1, "barring a defendant from conferring with counsel overnight"],
  [2025, "24-624", "Case v. Montana", "r", "9-0", -1, "warrantless entry under the emergency-aid exception"],
  [2025, "24-482", "Ellingburg v. United States", "p", "9-0", -1, "restitution and the Ex Post Facto Clause"],
  [2025, "23-1197", "Hamm v. Smith", "p", "5-4", 1, "multiple IQ scores in Atkins claims"],
];


const SG: Record<number, string> = {
  2016: "Jeffrey B. Wall", 2017: "Noel J. Francisco", 2018: "Noel J. Francisco", 2019: "Noel J. Francisco",
  2020: "Elizabeth B. Prelogar", 2021: "Elizabeth B. Prelogar", 2022: "Elizabeth B. Prelogar", 2023: "Elizabeth B. Prelogar",
  2024: "Sarah M. Harris", 2025: "D. John Sauer", 2026: "D. John Sauer",
};
const ADVOCATES = [
  "Paul D. Clement", "Lisa S. Blatt", "Neal Kumar Katyal", "Seth P. Waxman", "Erin E. Murphy", "Kannon K. Shanmugam",
  "Jonathan F. Mitchell", "Pamela S. Karlan", "David D. Cole", "Roman Martinez", "Jeffrey L. Fisher", "Adam G. Unikowsky",
  "Michael R. Dreeben", "Edmund G. LaCour, Jr.", "Scott A. Keller", "Kristen K. Waggoner", "Brian H. Fletcher",
  "Elizabeth B. Prelogar", "Judd E. Stone II", "Deepak Gupta", "Easha Anand", "Allon Kedem", "Hashim M. Mooppan",
  "Lindsay C. Harrison", "Aaron M. Panner", "Michael B. Kimberly", "Ilana H. Eisenstein", "Daniel L. Geyser",
];

// ───────────── excerpt templates ─────────────
const JQ = [
  "Counsel, what's the limiting principle? If we accept your reading of {T}, where does it stop?",
  "Let me ask you about the text. Where in the statute does it actually say that?",
  "Isn't that essentially the argument we rejected a few terms ago?",
  "I'm trying to understand the rule you want us to write. Give it to me in one sentence.",
  "Suppose we disagree with you on the history. Do you still win?",
  "What do we do with the fact that every court of appeals to look at this has gone the other way?",
  "You keep saying 'reasonable,' but who decides what's reasonable here?",
  "How does this actually play out on the ground? Walk me through a typical case.",
  "Doesn't your position require us to overrule precedent, at least in part?",
  "I think your friend on the other side has a pretty good answer to that.",
  "That seems like a big ask. Why should we be the ones to do it rather than Congress?",
  "Is there anything in the record on that point, or is this speculation?",
  "Can I take you back to the standing question for a moment?",
  "So under your rule, {R} loses even if they did everything right?",
  "What's the harm in vacating and letting the court below sort this out?",
  "I'm not sure I follow. Are you conceding that point or not?",
  "That's a fairly aggressive reading of {T}, isn't it?",
  "Help me with the remedy. Assume you're right — what exactly do we order?",
  "Well, but the consequences of your view seem enormous. Should that worry us?",
  "If the answer is that simple, why did it take thirty years for anyone to raise it?",
  "Let me give you a hypothetical, and tell me which side of the line it falls on.",
  "The government's brief takes a middle position. Do you accept it?",
];
const PET = [
  "Mr. Chief Justice, and may it please the Court: the decision below gets {T} wrong, and no other circuit has followed it.",
  "Justice {J}, the limiting principle is the text itself. We're not asking for anything more.",
  "Respectfully, no. Our rule is considerably narrower than that.",
  "The answer is in the structure of the statute, not in any one word.",
  "History points in one direction here, and it's ours.",
  "Even if the Court disagrees on that, we still prevail on the second question presented.",
  "That's a fair concern, Your Honor, but the record forecloses it.",
  "We're not asking the Court to overrule anything. We're asking it to apply what it said.",
  "The court below treated {T} as if it were settled. It isn't.",
  "If I could, I'd like to reserve the balance of my time.",
];
const RESP = [
  "Mr. Chief Justice, and may it please the Court: {P}'s rule would upend decades of settled practice on {T}.",
  "My friend's limiting principle isn't a limiting principle at all.",
  "Congress knew how to write that rule, and it chose not to.",
  "The court below applied the standard this Court set out, and it applied it correctly.",
  "There are real-world consequences, Justice {J}, and they cut sharply against {P}.",
  "I'd point the Court to page 34 of the joint appendix.",
  "Justice {J}, I don't think that's quite right, and here's why.",
  "We'd accept a remand, but the better course is to affirm.",
  "Nothing in our position requires the Court to break new ground.",
  "The question isn't whether the policy is wise. It's who gets to decide.",
];
const REB = [
  "Just three quick points in rebuttal.",
  "My friend said the text is clear. It is — it's clear for us.",
  "Justice {J} asked what the rule would be. The rule is the one on page one of our brief.",
  "Unless the Court has further questions, we ask that the judgment be reversed.",
];

function fill(s: string, ctx: { T: string; P: string; R: string; J: string }) {
  return s.replace(/\{T\}/g, ctx.T).replace(/\{P\}/g, ctx.P).replace(/\{R\}/g, ctx.R).replace(/\{J\}/g, ctx.J);
}
function shortParty(s: string) {
  let x = s.replace(/,? (Inc|LLC|L\.L\.C|Ltd|Co|Corp|P\.L\.L\.C|LLP)\.?$/i, "");
  x = x.replace(/^(The )/, "");
  if (x.length > 28) {
    const w = x.split(" ");
    if (/^(Department|Food|Securities|Consumer|National|American|Students|Andy|Catholic|Oklahoma|First|Federal)/.test(x)) {
      const ab: Record<string, string> = {
        "Department of Commerce": "Commerce", "Department of Homeland Security": "DHS",
        "Food and Drug Administration": "FDA", "Securities and Exchange Commission": "SEC",
        "Consumer Financial Protection Bureau": "CFPB", "National Collegiate Athletic Association": "NCAA",
        "National Institute of Family and Life Advocates": "NIFLA", "National Pork Producers Council": "Pork Producers",
        "Students for Fair Admissions": "SFFA", "Andy Warhol Foundation for the Visual Arts": "Warhol Foundation",
        "American Legion": "American Legion", "Americans for Prosperity Foundation": "AFP Foundation",
        "Catholic Charities Bureau": "Catholic Charities", "First Choice Women's Resources Centers": "First Choice",
      };
      for (const [k, v] of Object.entries(ab)) if (x.startsWith(k)) return v;
    }
    return w.slice(0, 3).join(" ");
  }
  return x;
}

// rejection-sample p so that P(truth | p) ≈ p, then sharpen a touch (overconfidence)
function sampleCalibrated(tv: number, center: number, spread: number, sharpen: number) {
  for (let k = 0; k < 1000; k++) {
    const p = sigmoid(logit(center) + gauss() * spread);
    if (rng() < (tv ? p : 1 - p)) return clamp(sigmoid(logit(p) * sharpen), 0.04, 0.96);
  }
  return tv ? 0.6 : 0.4;
}

// ───────────── trajectory ─────────────
function trajectory(n: number, prior: number, final: number, drama: number) {
  // Brownian bridge in logit space + optional mid-argument excursion
  const a = logit(prior), b = logit(final);
  const ps: number[] = [];
  let w = 0;
  const walk: number[] = [0];
  for (let i = 1; i < n; i++) walk.push((w += gauss() * 0.26));
  const wEnd = walk[n - 1]!;
  const peakAt = rand(0.35, 0.7);
  const peakAmp = drama * (b >= 0 ? -1 : 1) * rand(0.8, 1.6);
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const bridge = walk[i]! - t * wEnd;
    const bump = peakAmp * Math.exp(-((t - peakAt) ** 2) / (2 * 0.12 ** 2));
    // ease toward the final: more weight late in the argument
    const base = a + (b - a) * (t * t * (3 - 2 * t));
    ps.push(clamp(sigmoid(base + bridge + bump), 0.03, 0.97));
  }
  ps[0] = prior;
  ps[n - 1] = final;
  return ps.map(r3);
}
const swingOf = (xs: number[]) => r3(Math.max(...xs) - Math.min(...xs));
const flipsOf = (xs: number[]) => {
  let f = 0;
  for (let i = 1; i < xs.length; i++) if ((xs[i - 1]! - 0.5) * (xs[i]! - 0.5) < 0) f++;
  return f;
};

function isoDate(y: number, m: number, d: number) {
  return new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10);
}

// ───────────── build US ─────────────
type Built = { summary: CaseSummary; detail: CaseDetail; jpreds: { id: string; p: number; vote?: Side }[]; memoP: number };

function buildUS(row: Row): Built {
  const [term, docket, title, w, split, d, topic] = row;
  const [petitioner, respondent] = title.split(" v. ") as [string, string];
  const P = shortParty(petitioner), R = shortParty(respondent);
  const truth: Side = w === "p" ? "petitioner" : "respondent";
  const tv = w === "p" ? 1 : 0;
  const [maj, min] = split.split("-").map(Number) as [number, number];

  // Jev's final call: sampled so it is (roughly) calibrated, sharper on lopsided cases, slightly overconfident
  const spread = min === 0 ? 1.35 : min >= 4 ? 0.75 : 1.0;
  const pFinal = r3(sampleCalibrated(tv, 0.8, spread, 1.08));
  const pPrior = r3(clamp(0.52 + gauss() * 0.1 + (tv - 0.5) * 0.03, 0.25, 0.82));
  const n = randInt(12, 16);
  const drama = rng() < 0.2 ? 0.9 : rng() < 0.25 ? 0.45 : 0;
  const spark = trajectory(n, pPrior, pFinal, drama);

  // chunks: step0 facts, then pet / resp / rebuttal
  const nChunks = n - 1;
  const nReb = 1;
  const nPet = Math.floor((nChunks - nReb) / 2);
  const nResp = nChunks - nReb - nPet;
  const bench0 = benchFor(term);
  let bench = bench0.slice();
  if (maj + min < bench.length) {
    // recusals: drop someone at random (not the Chief)
    const drop = bench.length - (maj + min);
    const pool = shuffle(bench.slice(1));
    const gone = new Set(pool.slice(0, drop).map((j) => j.id));
    bench = bench.filter((j) => !gone.has(j.id));
  }
  // votes
  const loserDir = w === "p" ? -d : d; // ideology direction of the losing side
  const dissenters = new Set(
    bench
      .slice()
      .sort((a, b) => b.ideo * loserDir - a.ideo * loserDir + (rng() - 0.5) * 0.6)
      .slice(0, min)
      .map((j) => j.id),
  );
  const votes: Record<string, Side> = {};
  for (const j of bench) votes[j.id] = dissenters.has(j.id) ? (truth === "petitioner" ? "respondent" : "petitioner") : truth;

  // per-justice offsets: lean toward petitioner if justice ideology aligns with petitioner direction
  const jOff: Record<string, number> = {};
  for (const j of bench) jOff[j.id] = 0.42 * d * j.ideo + gauss() * 0.35;
  const jNoise: Record<string, number> = Object.fromEntries(bench.map((j) => [j.id, 0]));

  const sgSide: Side | null = /United States|^Garland|^Sessions|^Biden|^Trump|^Bondi|Department|Food and Drug|Securities|Consumer Financial|Iancu|Haaland|Murthy|Kennedy v\. Braidwood/.test(petitioner)
    ? "petitioner"
    : /United States|Environmental Protection|Garland|Securities|Board of Governors/.test(respondent)
      ? "respondent"
      : null;
  const advP = sgSide === "petitioner" ? SG[term]! : pick(ADVOCATES);
  let advR = sgSide === "respondent" ? SG[term]! : pick(ADVOCATES);
  if (advR === advP) advR = pick(ADVOCATES.filter((a) => a !== advP));
  const ctx = { T: topic, P, R, J: "" };

  const steps: CaseDetail["steps"] = [];
  for (let i = 0; i < n; i++) {
    let section: string, label: string;
    if (i === 0) [section, label] = ["Facts & question", "Facts"];
    else if (i <= nPet) [section, label] = ["Petitioner argument", `Pet. ${i}/${nPet}`];
    else if (i <= nPet + nResp) [section, label] = ["Respondent argument", `Resp. ${i - nPet}/${nResp}`];
    else [section, label] = ["Rebuttal", "Rebuttal"];
    const p = spark[i]!;
    const dlt = gauss() * 0.04;
    const pNoul = r3(clamp(p + dlt, 0.01, 0.99));
    const pChoice = r3(clamp(p - dlt, 0.01, 0.99));
    const justices: Record<string, number> = {};
    const t = i / (n - 1);
    for (const j of bench) {
      jNoise[j.id] = jNoise[j.id]! * 0.6 + gauss() * 0.25;
      // late in the argument, Jev's justice reads sharpen
      justices[j.id] = r3(clamp(sigmoid(logit(p) + jOff[j.id]! * (0.5 + 0.8 * t) + jNoise[j.id]!), 0.02, 0.98));
    }
    const excerpt: CaseDetail["steps"][number]["excerpt"] = [];
    if (i === 0) {
      excerpt.push({ speaker: "Question presented", role: "record", side: null, text: `Whether the court below correctly resolved ${topic}.` });
    } else {
      const side: Side = section === "Respondent argument" ? "respondent" : "petitioner";
      const adv = side === "petitioner" ? advP : advR;
      const pool = section === "Rebuttal" ? REB : side === "petitioner" ? PET : RESP;
      if (i === 1) excerpt.push({ speaker: "John G. Roberts, Jr.", role: "justice", side: null, text: `We'll hear argument this morning in Case ${docket}, ${P} versus ${R}. ${adv.split(" ").slice(-1)[0]!.replace(",", "")}?` });
      const lines = randInt(2, 4);
      for (let k = 0; k < lines; k++) {
        const jj = pick(bench);
        ctx.J = jj.short;
        if (k % 2 === 0 && !(i === 1 && k === 0) && !(section === "Rebuttal" && k === 0)) {
          excerpt.push({ speaker: jj.name, role: "justice", side: null, text: fill(pick(JQ), ctx) });
        } else {
          let txt = fill(pick(pool), ctx);
          if (i === 1 && k === 0) txt = fill(PET[0]!, ctx);
          if (i === nPet + 1 && k === 0) txt = fill(RESP[0]!, ctx);
          excerpt.push({ speaker: adv, role: "advocate", side, text: txt });
        }
        if (i === nPet + 1 && k === 0 && excerpt[excerpt.length - 1]!.role === "justice") {
          excerpt.push({ speaker: advR, role: "advocate", side: "respondent", text: fill(RESP[0]!, ctx) });
        }
      }
      if (i === n - 1) excerpt.push({ speaker: "John G. Roberts, Jr.", role: "justice", side: null, text: "Thank you, counsel. The case is submitted." });
    }
    steps.push({ idx: i, label, section, p, pNoul, pChoice, justices, excerpt });
  }

  const finalJ = steps[n - 1]!.justices!;
  const benchOut: CaseDetail["bench"] = bench.map((j) => {
    const pf = finalJ[j.id]!;
    const vote = votes[j.id]!;
    return { id: j.id, name: j.name, short: j.short, vote, pFinal: pf, correct: (pf >= 0.5) === (vote === "petitioner") };
  });

  // memorization probe: older terms more memorized
  const memStrength = term <= 2022 ? 0.9 : term === 2023 ? 0.55 : term === 2024 ? 0.3 : 0.05;
  const memoP = r3(clamp(rng() < memStrength * 0.3 ? (tv ? rand(0.6, 0.85) : rand(0.15, 0.4)) : rand(0.45, 0.72), 0.02, 0.98));

  const argued = isoDate(term + (rng() < 0.45 ? 1 : 0), 0, 1); // placeholder replaced below
  const am = randInt(0, 6); // Oct..Apr
  const ay = am <= 2 ? term : term + 1;
  const amonth = [10, 11, 12, 1, 2, 3, 4][am]!;
  const arguedD = isoDate(ay, amonth, randInt(1, 28));
  const dm = Math.min(6, (am <= 2 ? amonth - 12 : amonth) + randInt(2, 6));
  const decidedAt = isoDate(term + 1, Math.max(1, dm), randInt(1, 28));
  void argued;

  const id = `us-${term}-${docket}`;
  const summary: CaseSummary = {
    id, country: "us", title, term, docket, truth, split, pPrior, pFinal, correct: (pFinal >= 0.5) === (tv === 1),
    swing: swingOf(spark), flips: flipsOf(spark), spark, surprise: r3(Math.abs(tv - pFinal)),
  };
  const detail: CaseDetail = {
    ...summary,
    court: "Supreme Court of the United States",
    petitioner, respondent,
    sideNames: { petitioner: "Petitioner", respondent: "Respondent" },
    facts: `${petitioner} challenges a ruling concerning ${topic}. The court of appeals ruled against ${P}, and this Court granted certiorari to resolve the question.`,
    question: `Whether the court below correctly resolved ${topic}.`,
    disposition: w === "p" ? pick(["reversed", "reversed and remanded", "vacated and remanded"]) : "affirmed",
    decidedAt, argued: arguedD,
    url: `https://www.oyez.org/cases/${term}/${docket}`,
    bench: benchOut, steps, memoP,
  };
  return { summary, detail, jpreds: benchOut.map((b) => ({ id: b.id, p: b.pFinal!, vote: b.vote })), memoP };
}

// ───────────── build India ─────────────
const IN_APP = [
  "Ramesh Kumar", "Smt. Kamla Devi", "Rajendra Singh", "M/s Shree Cement Ltd.", "Anil Kumar Sharma", "Mohd. Rafiq",
  "Sunita Yadav", "K. Ramachandran", "Bharat Petroleum Corporation Ltd.", "Pradeep Kumar Gupta", "Lakshmi Narayanan",
  "Gurmeet Kaur", "Satyendra Prasad", "M/s Om Prakash & Sons", "Vijay Laxmi", "Arjun Reddy", "Haryana State Industrial Development Corp.",
  "Deepak Chaurasia", "Nirmala Bai", "S. Muthukumar", "Joseph Mathew", "Imran Khan", "Rekha Rani", "Hindustan Zinc Ltd.",
];
const IN_RESP = [
  "State of Uttar Pradesh", "Union of India", "State of Maharashtra", "State of Rajasthan", "The Oriental Insurance Co. Ltd.",
  "State of Tamil Nadu", "Delhi Development Authority", "State of Punjab", "National Insurance Co. Ltd.", "State of Karnataka",
  "Commissioner of Income Tax", "State of Madhya Pradesh", "Life Insurance Corporation of India", "State of Kerala",
  "Municipal Corporation of Greater Mumbai", "State of Bihar", "Central Bureau of Investigation", "State of West Bengal",
];
const IN_TOPIC = [
  ["Criminal Appeal", "the conviction under Section 302 IPC"], ["Criminal Appeal", "the cancellation of bail by the High Court"],
  ["Civil Appeal", "compensation under the Motor Vehicles Act"], ["Civil Appeal", "the regularisation of contractual service"],
  ["Civil Appeal", "the enhancement of a land acquisition award"], ["Civil Appeal", "setting aside an arbitral award under Section 34"],
  ["Civil Appeal", "the inter-se seniority list"], ["Criminal Appeal", "the refusal of anticipatory bail"],
  ["Civil Appeal", "eviction under the Rent Control Act"], ["Civil Appeal", "the reassessment notice under Section 148"],
  ["Civil Appeal", "the termination of a dealership"], ["Criminal Appeal", "quashing of the FIR under Section 482 CrPC"],
  ["Civil Appeal", "a pension claim for past service"], ["Civil Appeal", "specific performance of an agreement to sell"],
  ["Criminal Appeal", "the acquittal reversed by the High Court"], ["Civil Appeal", "the recovery proceedings under the SARFAESI Act"],
];
const IN_JUDGES = [
  "D.Y. Chandrachud", "Sanjiv Khanna", "B.R. Gavai", "Surya Kant", "J.B. Pardiwala", "Manoj Misra", "Vikram Nath",
  "Hima Kohli", "B.V. Nagarathna", "Dipankar Datta", "Pankaj Mithal", "Sanjay Karol", "Sudhanshu Dhulia",
  "Ahsanuddin Amanullah", "Prashant Kumar Mishra", "K.V. Viswanathan", "Ujjal Bhuyan", "Sandeep Mehta", "Aravind Kumar",
  "Satish Chandra Sharma", "Augustine George Masih", "Rajesh Bindal", "Prasanna B. Varale", "N. Kotiswar Singh",
];
const IN_LINES = {
  Background: [
    "The appellant was appointed in the year 1998 and continued in service until the impugned order of termination.",
    "The facts giving rise to the present appeal, briefly stated, are as follows.",
    "Aggrieved by the judgment of the High Court, the appellant is before this Court.",
    "The Trial Court, upon appreciation of the evidence on record, recorded its findings.",
    "The short question that arises for our consideration concerns {T}.",
  ],
  Appellant: [
    "Learned counsel for the appellant submitted that the High Court erred in its approach to {T}.",
    "It was urged that the findings recorded are perverse and based on no evidence.",
    "Learned senior counsel contended that the settled principles were not applied.",
    "Reliance was placed on the decision of a Constitution Bench of this Court.",
  ],
  Respondent: [
    "Per contra, learned counsel appearing for the respondent supported the impugned judgment.",
    "It was contended that the appellant had an efficacious alternative remedy.",
    "Learned Additional Solicitor General submitted that the appeal is devoid of merit.",
    "It was argued that concurrent findings of fact ought not to be disturbed under Article 136.",
  ],
  Analysis: [
    "We have heard learned counsel for the parties and perused the material on record.",
    "It is trite law that the scope of interference in such matters is limited.",
    "The issue is no longer res integra.",
    "The question, therefore, is whether the High Court was justified in its view on {T}.",
  ],
} as const;

function buildIN(k: number): Built {
  const year = pick([2023, 2024, 2025, 2025]);
  const [ctype, topic] = pick(IN_TOPIC) as [string, string];
  const appellant = pick(IN_APP);
  const respondent = pick(IN_RESP);
  const title = rng() < 0.2 ? `${respondent} v. ${appellant}` : `${appellant} v. ${respondent}`;
  const [petitioner, resp] = title.split(" v. ") as [string, string];
  const tv = rng() < 0.6 ? 1 : 0;
  const truth: Side = tv ? "petitioner" : "respondent";
  const pFinal = r3(sampleCalibrated(tv, 0.62, 1.25, 1.1));
  const pPrior = r3(clamp(0.54 + gauss() * 0.08, 0.3, 0.8));
  const n = randInt(9, 13);
  const spark = trajectory(n, pPrior, pFinal, rng() < 0.2 ? 0.7 : 0);
  const secs = ["Background", "Appellant", "Respondent", "Analysis"] as const;
  const per = Math.ceil((n - 1) / 4);
  const vol = randInt(1, 12), page = randInt(1, 1200);
  const id = `in-${year}_${vol}_${page}_${page + randInt(8, 40)}`;
  const nJ = rng() < 0.8 ? 2 : 3;
  const bench = shuffle(IN_JUDGES.slice()).slice(0, nJ).map((nm) => ({ id: nm.toLowerCase().replace(/[^a-z]+/g, "_"), name: `Justice ${nm}`, short: nm.split(" ").slice(-1)[0]! }));
  const ctx = { T: topic, P: petitioner, R: resp, J: "" };
  const steps: CaseDetail["steps"] = [];
  for (let i = 0; i < n; i++) {
    const p = spark[i]!;
    const dlt = gauss() * 0.04;
    let section: string, label: string;
    if (i === 0) [section, label] = ["Facts & question", "Facts"];
    else {
      const s = secs[Math.min(3, Math.floor((i - 1) / per))]!;
      const within = (i - 1) % per;
      section = s === "Appellant" ? "Appellant's submissions" : s === "Respondent" ? "Respondent's submissions" : s;
      label = `${s.slice(0, 4)}. ${within + 1}`;
    }
    const key = i === 0 ? "Background" : secs[Math.min(3, Math.floor((i - 1) / per))]!;
    const excerpt = shuffle([...IN_LINES[key]]).slice(0, randInt(2, 3)).map((t) => ({
      speaker: `¶ ${randInt(2, 60)}`,
      role: "record" as const,
      side: (key === "Appellant" ? "petitioner" : key === "Respondent" ? "respondent" : null) as Side | null,
      text: fill(t, ctx),
    }));
    steps.push({ idx: i, label, section, p, pNoul: r3(clamp(p + dlt, 0.01, 0.99)), pChoice: r3(clamp(p - dlt, 0.01, 0.99)), excerpt });
  }
  const summary: CaseSummary = {
    id, country: "in", title, term: year, docket: `${ctype} No. ${randInt(100, 9800)} of ${year - randInt(0, 3)}`,
    truth, pPrior, pFinal, correct: (pFinal >= 0.5) === (tv === 1), swing: swingOf(spark), flips: flipsOf(spark), spark,
    surprise: r3(Math.abs(tv - pFinal)),
  };
  const detail: CaseDetail = {
    ...summary,
    court: "Supreme Court of India",
    petitioner, respondent: resp,
    sideNames: { petitioner: "Appellant", respondent: "Respondent" },
    facts: `${petitioner} appeals against a judgment of the High Court concerning ${topic}.`,
    question: `Whether the High Court was justified in its view on ${topic}.`,
    disposition: tv ? pick(["Appeal(s) allowed", "Case Allowed"]) : pick(["Dismissed", "Rejected"]),
    decidedAt: isoDate(year, randInt(1, 12), randInt(1, 28)),
    bench: bench.map((b) => ({ ...b })),
    steps,
  };
  void k;
  return { summary, detail, jpreds: [], memoP: 0.5 };
}

// ───────────── aggregate stats ─────────────
function brierOf(ps: number[], ys: number[]) {
  return ps.reduce((s, p, i) => s + (p - ys[i]!) ** 2, 0) / ps.length;
}
function logLossOf(ps: number[], ys: number[]) {
  return -ps.reduce((s, p, i) => {
    const q = clamp(p, 1e-4, 1 - 1e-4);
    return s + (ys[i] ? Math.log(q) : Math.log(1 - q));
  }, 0) / ps.length;
}
function acc(ps: number[], ys: number[]) {
  return ps.filter((p, i) => (p >= 0.5 ? 1 : 0) === ys[i]).length / ps.length;
}
function calibration(ps: number[], ys: number[]): CalibrationBin[] {
  const bins: CalibrationBin[] = [];
  for (let b = 0; b < 10; b++) {
    const lo = b / 10, hi = (b + 1) / 10;
    const idx = ps.map((p, i) => i).filter((i) => ps[i]! >= lo && (b === 9 ? ps[i]! <= hi : ps[i]! < hi));
    if (!idx.length) {
      bins.push({ lo, hi, n: 0, meanPred: r3((lo + hi) / 2), fracPos: 0 });
      continue;
    }
    bins.push({
      lo, hi, n: idx.length,
      meanPred: r3(idx.reduce((s, i) => s + ps[i]!, 0) / idx.length),
      fracPos: r3(idx.reduce((s, i) => s + ys[i]!, 0) / idx.length),
    });
  }
  return bins;
}
function interp(spark: number[], x: number) {
  const f = x * (spark.length - 1);
  const i = Math.floor(f), t = f - i;
  if (i >= spark.length - 1) return spark[spark.length - 1]!;
  return spark[i]! * (1 - t) + spark[i + 1]! * t;
}

function summarize(country: "us" | "in", built: Built[], extra: { memoByCase?: boolean }): CountrySummary {
  const cs = built.map((b) => b.summary);
  const ys: number[] = cs.map((c) => (c.truth === "petitioner" ? 1 : 0));
  const pf = cs.map((c) => c.pFinal);
  const pp = cs.map((c) => c.pPrior);
  const petRate = ys.reduce((a, b) => a + b, 0) / ys.length;
  const baselines: CountrySummary["baselines"] = [
    { label: country === "us" ? "Always petitioner" : "Always appellant", accuracy: r3(petRate), brier: r3(brierOf(cs.map(() => petRate), ys)) },
    { label: "Facts only (Jev, before argument)", accuracy: r3(acc(pp, ys)), brier: r3(brierOf(pp, ys)) },
  ];
  let memo: CountrySummary["memo"];
  if (extra.memoByCase) {
    const mp = built.map((b) => b.memoP);
    baselines.push({ label: "Name only (memory probe)", accuracy: r3(acc(mp, ys)), brier: r3(brierOf(mp, ys)) });
    const terms = [...new Set(cs.map((c) => c.term))].sort();
    memo = terms.map((t) => {
      const ix = cs.map((c, i) => i).filter((i) => cs[i]!.term === t);
      return { term: t, n: ix.length, accuracy: r3(acc(ix.map((i) => mp[i]!), ix.map((i) => ys[i]!))) };
    });
  }
  const progress = Array.from({ length: 11 }, (_, k) => {
    const x = k / 10;
    const px = cs.map((c) => interp(c.spark, x));
    return { x, accuracy: r3(acc(px, ys)), brier: r3(brierOf(px, ys)) };
  });
  const terms = [...new Set(cs.map((c) => c.term))].sort();
  const byTerm = terms.map((t) => {
    const ix = cs.map((c, i) => i).filter((i) => cs[i]!.term === t);
    const yy = ix.map((i) => ys[i]!);
    return { term: t, n: ix.length, accuracy: r3(acc(ix.map((i) => pf[i]!), yy)), baseline: r3(yy.reduce((a, b) => a + b, 0) / yy.length) };
  });
  let justices: JusticeScore[] | undefined;
  if (country === "us") {
    const m = new Map<string, { p: number[]; y: number[] }>();
    for (const b of built) for (const j of b.jpreds) {
      if (!j.vote) continue;
      const e = m.get(j.id) ?? { p: [], y: [] };
      e.p.push(j.p); e.y.push(j.vote === "petitioner" ? 1 : 0 as number);
      m.set(j.id, e);
    }
    justices = [...m.entries()].map(([id, e]) => {
      const J = Object.values(JUSTICES).find((x) => x.id === id)!;
      return { id, name: J.name, short: J.short, n: e.p.length, accuracy: r3(acc(e.p, e.y)), brier: r3(brierOf(e.p, e.y)), petRate: r3(e.y.reduce((a, b) => a + b, 0) / e.y.length) };
    }).sort((a, b) => b.accuracy - a.accuracy);
  }
  // headline subset: terms where the name-only probe is at/below chance (mirrors the real export)
  let clean: CountrySummary["clean"];
  if (extra.memoByCase && memo) {
    const terms = memo.filter((m) => m.accuracy <= 0.6 && m.term >= 2023).map((m) => m.term);
    const ix = cs.map((c, i) => i).filter((i) => terms.includes(cs[i]!.term));
    if (ix.length) {
      const yy = ix.map((i) => ys[i]!);
      const mp = built.map((b) => b.memoP);
      clean = {
        label: terms.length > 1 ? `OT${terms[0]}–OT${terms[terms.length - 1]}` : `OT${terms[0]}`,
        terms, n: ix.length,
        accuracy: r3(acc(ix.map((i) => pf[i]!), yy)), brier: r3(brierOf(ix.map((i) => pf[i]!), yy)),
        baseline: r3(yy.reduce((a, b) => a + b, 0) / yy.length),
        prior: r3(acc(ix.map((i) => pp[i]!), yy)), memo: r3(acc(ix.map((i) => mp[i]!), yy)),
      };
    }
  }
  let subsets: CountrySummary["subsets"];
  if (country === "in") {
    const labels = ["Facts only (no counsel submissions)", "Both sides' arguments in the record", "Only the appellant's arguments"];
    const groups: number[][] = [[], [], []];
    cs.forEach((_, i) => groups[i % 7 < 4 ? 0 : i % 7 < 6 ? 1 : 2]!.push(i));
    subsets = groups.map((ix, g) => {
      const yy = ix.map((i) => ys[i]!);
      return { label: labels[g]!, n: ix.length, accuracy: r3(acc(ix.map((i) => pf[i]!), yy)), baseline: r3(Math.max(...[yy.reduce((a, b) => a + b, 0) / yy.length])) };
    });
  }
  return {
    country,
    clean,
    subsets,
    name: country === "us" ? "U.S. Supreme Court" : "Supreme Court of India",
    sideNames: country === "us" ? { petitioner: "Petitioner", respondent: "Respondent" } : { petitioner: "Appellant", respondent: "Respondent" },
    n: cs.length,
    accuracy: r3(acc(pf, ys)),
    baselines,
    brier: r3(brierOf(pf, ys)),
    logLoss: r3(logLossOf(pf, ys)),
    calibration: calibration(pf, ys),
    progress,
    byTerm,
    justices,
    memo,
    cases: cs,
  };
}

// ───────────── live (OT2026) ─────────────
const LIVE: [string, string, string, 1 | -1][] = [
  ["25-1012", "Alvarez v. Department of Homeland Security", "2026-10-06", -1],
  ["25-884", "Coalition for Open Elections v. Raffensperger", "2026-10-07", -1],
  ["25-967", "United States v. Okafor", "2026-10-08", 1],
  ["25-731", "Mid-Atlantic Power Cooperative v. Federal Energy Regulatory Commission", "2026-10-14", 1],
  ["25-1140", "Doe v. Meta Platforms, Inc.", "2026-10-15", -1],
  ["25-602", "Texas v. Becerra", "2026-11-03", 1],
  ["25-1188", "Nguyen v. Garland", "2026-11-04", -1],
  ["25-845", "Pacific Fisheries Association v. Raimondo", "2026-11-05", 1],
  ["25-919", "Hollis v. City of Tulsa", "2026-11-10", -1],
  ["25-1033", "National Association of Home Builders v. Environmental Protection Agency", "2026-11-12", 1],
  ["25-776", "Brennan v. Federal Trade Commission", "2026-12-01", 1],
  ["25-1201", "Morales v. Arizona", "2026-12-02", -1],
  ["25-958", "OpenData Labs, Inc. v. Authors Guild", "2026-12-03", 1],
  ["25-1099", "Washington v. Kowalski", "2026-12-08", -1],
  ["25-1250", "St. Brigid Academy v. Colorado Department of Education", "2026-12-09", 1],
];
function buildLive(): LiveCase[] {
  return LIVE.map(([docket, title, argued, d]) => {
    const c = clamp(Math.abs(gauss()) * 0.2 + rand(0.03, 0.12), 0.03, 0.45);
    const side = rng() < 0.6 ? 1 : 0;
    const pFinal = r3(side ? 0.5 + c : 0.5 - c);
    const pPrior = r3(clamp(0.56 + gauss() * 0.08, 0.3, 0.8));
    const spark = trajectory(randInt(12, 16), pPrior, pFinal, rng() < 0.25 ? 0.8 : 0);
    const bench = benchFor(2026);
    const justices = bench.map((j) => ({ id: j.id, short: j.short, p: r3(clamp(sigmoid(logit(pFinal) + 0.42 * d * j.ideo + gauss() * 0.3), 0.02, 0.98)) }));
    const ad = new Date(argued + "T15:00:00Z");
    const predictedAt = new Date(ad.getTime() + (randInt(1, 3) * 24 + randInt(0, 10)) * 3600_000 + randInt(0, 59) * 60_000).toISOString();
    return {
      id: `us-2026-${docket}`, title, docket, argued, pFinal, predicted: (side ? "petitioner" : "respondent") as Side,
      confidence: r3(Math.abs(pFinal - 0.5) * 2), spark, justices, predictedAt,
    };
  });
}

// ───────────── main ─────────────
const us = US.map(buildUS);
const india = Array.from({ length: 104 }, (_, k) => buildIN(k));
const usSum = summarize("us", us, { memoByCase: true });
const inSum = summarize("in", india, {});
const live = buildLive();
const allBuilt = [...us, ...india];
const jevCalls = allBuilt.reduce((s, b) => s + b.detail.steps.length * 3, 0) + us.length * 3 + live.length * 45;
const index: SiteIndex = {
  generatedAt: new Date().toISOString(),
  model: "jev-1.16.0",
  totals: { cases: allBuilt.length + live.length, jevCalls, tokens: jevCalls * 6100, usd: Math.round(jevCalls * 6100 * 0.6e-6 * 100) / 100 },
  countries: [usSum, inSum],
  live,
};

await rm(OUT, { recursive: true, force: true });
await mkdir(join(OUT, "cases"), { recursive: true });
await Bun.write(join(OUT, "index.json"), JSON.stringify(index));
await Promise.all(allBuilt.map((b) => Bun.write(join(OUT, "cases", `${b.detail.id}.json`), JSON.stringify(b.detail))));
console.log(
  `wrote ${OUT}: US n=${usSum.n} acc=${usSum.accuracy} brier=${usSum.brier} | IN n=${inSum.n} acc=${inSum.accuracy} | live=${live.length}`,
);
console.log("US baselines", usSum.baselines, "progress", usSum.progress.map((p) => p.accuracy).join(" "));
