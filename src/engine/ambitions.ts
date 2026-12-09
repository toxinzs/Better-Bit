import { Character, EventChoice, LifeEvent, WorldState } from "../types";
import { registerDecision, queueDecision, finishDecision } from "./decisionQueue";
import { changeStat } from "./stats";
import { clamp } from "./util";
import { livingIndex } from "./where";
import { money } from "./personMemory";
import { remember } from "./memory";
import { companyCount, holdings } from "./empire";
import { portfolioValue } from "./stocks";
import { fundBalance, fundTarget, yearlyCosts, cushionMonths } from "./hardship";
import { retirementBalance } from "./retirement";

// Ambitions (v2.21): a staged long-term goal that gives a life direction, rich or poor. Each stage is
// read straight from game state (nothing is invented), pays off in mood and memory, and the last one
// closes the ambition. One at a time; offered at 21, 31 and 41, or any time from the Ambition screen.

export type Stage = { label: string; hint: string; test: (c: Character, w: WorldState) => boolean; reward?: (c: Character) => void };
export type AmbitionDef = { key: string; name: string; icon: string; blurb: string; fits: (c: Character, w: WorldState) => number; stages: Stage[] };

const li = (c: Character) => livingIndex(c.originRegion);
const lastNw = (c: Character): number => (c.wealthHistory ?? []).slice(-1)[0]?.nw ?? c.money;
const nwAtLeast = (x: number) => (c: Character) => lastNw(c) >= x * li(c);
const gave = (x: number) => (c: Character) => (c.givingTotal ?? 0) >= x * li(c);
const hasDegree = (c: Character, level: string) => (c.degrees ?? []).some((d) => d.level === level);
const debtFree = (c: Character) => (c.loans ?? []).every((l) => l.balance <= 0) && !(c.home && c.home.mortgageBalance > 0);
const invested = (c: Character, w: WorldState) => portfolioValue(c, w) + retirementBalance(c) + fundBalance(c) + Math.max(0, c.money);

export const AMBITIONS: AmbitionDef[] = [
  {
    key: "tycoon", name: "Tycoon", icon: "briefcase", blurb: "Build something big and keep building it.",
    fits: (c) => (c.business ? 6 : 1) + (c.stats.smarts > 60 ? 1 : 0),
    stages: [
      { label: "Start a business", hint: "Open a company from the Business screen", test: (c) => !!c.business },
      { label: "Make your first million", hint: "Reach $1,000,000 net worth", test: nwAtLeast(1_000_000) },
      { label: "Grow it to level 3", hint: "Expand your flagship business", test: (c) => (c.business?.level ?? 0) >= 3 },
      { label: "Run three companies", hint: "Add companies to your empire", test: (c) => companyCount(c) >= 3 },
      { label: "Be worth $25 million", hint: "Reach $25,000,000 net worth", test: nwAtLeast(25_000_000) },
    ],
  },
  {
    key: "philanthropist", name: "Philanthropist", icon: "heart", blurb: "Use what you have for something bigger than you.",
    fits: (c) => (lastNw(c) > 200000 * li(c) ? 5 : 1) + ((c.personality?.a ?? 50) > 60 ? 2 : 0),
    stages: [
      { label: "Give $2,000", hint: "Donate from this screen", test: gave(2_000) },
      { label: "Give $25,000", hint: "Keep giving", test: gave(25_000) },
      { label: "Give $250,000", hint: "A serious donor", test: gave(250_000) },
      { label: "Give $1,000,000", hint: "A legacy gift", test: gave(1_000_000) },
      { label: "Give $10,000,000", hint: "Change a city", test: gave(10_000_000) },
    ],
  },
  {
    key: "roots", name: "Roots", icon: "home", blurb: "A home, a family, a life that holds together.",
    fits: (c) => (c.age < 40 ? 4 : 2) + (c.relationships.some((r) => r.type === "partner" && r.alive) ? 2 : 0),
    stages: [
      { label: "Own your home", hint: "Buy a home from Home & Moving", test: (c) => !!c.home },
      { label: "Get married", hint: "Find someone and make it official", test: (c) => c.relationships.some((r) => r.alive && r.married) },
      { label: "Have a child", hint: "Start a family", test: (c) => c.relationships.some((r) => r.type === "child") },
      { label: "Pay off the mortgage", hint: "Own your home outright", test: (c) => !!c.home && c.home.mortgageBalance <= 0 },
      { label: "Grow old together", hint: "Reach 60 with your partner and a child you're close to", test: (c) => c.age >= 60 && c.relationships.some((r) => r.alive && r.married) && c.relationships.some((r) => r.alive && r.type === "child" && r.level >= 50) },
    ],
  },
  {
    key: "scholar", name: "Scholar", icon: "school", blurb: "Learn as far as you can go.",
    fits: (c) => (c.stats.smarts > 70 ? 5 : 1) + (c.inCollege ? 2 : 0),
    stages: [
      { label: "Earn a degree", hint: "Finish college", test: (c) => c.hasCollegeDegree || (c.degrees ?? []).length > 0 },
      { label: "Earn a master's", hint: "Graduate school", test: (c) => hasDegree(c, "master") || hasDegree(c, "professional") || hasDegree(c, "doctorate") },
      { label: "Earn a doctorate", hint: "The top of the ladder", test: (c) => hasDegree(c, "doctorate") },
      { label: "Reach 90 smarts", hint: "Keep your mind sharp", test: (c) => c.stats.smarts >= 90 },
    ],
  },
  {
    key: "famous", name: "Household Name", icon: "star", blurb: "Be known by people you've never met.",
    fits: (c) => ((c.social?.fame ?? 0) >= 10 ? 5 : 1) + (c.stats.looks > 70 ? 1 : 0),
    stages: [
      { label: "Reach 20 fame", hint: "Get noticed online or at work", test: (c) => (c.social?.fame ?? 0) >= 20 },
      { label: "Reach 40 fame", hint: "People recognise you", test: (c) => (c.social?.fame ?? 0) >= 40 },
      { label: "Reach 60 fame", hint: "A real following", test: (c) => (c.social?.fame ?? 0) >= 60 },
      { label: "Reach 80 fame", hint: "Almost everyone knows your name", test: (c) => (c.social?.fame ?? 0) >= 80 },
    ],
  },
  {
    key: "freedom", name: "Free", icon: "airplane", blurb: "Own your time: enough money that work is a choice.",
    fits: (c) => (c.job ? 4 : 2) + (c.money > 5000 ? 1 : 0),
    stages: [
      { label: "Build a six-month rainy-day fund", hint: "Set money aside from the Money tab", test: (c) => fundBalance(c) >= fundTarget(c) && fundBalance(c) > 0 },
      { label: "Become debt-free", hint: "Pay off every loan and your mortgage", test: debtFree },
      { label: "Invest ten years of expenses", hint: "Savings, investments and retirement together", test: (c, w) => invested(c, w) >= yearlyCosts(c) * 10 },
      { label: "Invest twenty-five years of expenses", hint: "Enough that you could stop working", test: (c, w) => invested(c, w) >= yearlyCosts(c) * 25 },
      { label: "Retire before sixty", hint: "Leave work on your own terms", test: (c) => !!c.retired && c.age < 60 },
    ],
  },
  {
    key: "comeback", name: "Back on My Feet", icon: "walk", blurb: "Climb out of the hole and stay out.",
    fits: (c) => ((c.worry ?? 0) >= 55 || c.residence?.housing === "homeless" ? 9 : 0),
    stages: [
      { label: "Have a roof", hint: "A room, a lease, or a family bed", test: (c) => c.residence?.housing !== "homeless" },
      { label: "Get steady work", hint: "A job, even a small one", test: (c) => !!c.job || !!c.partTime || !!c.business },
      { label: "No missed payments", hint: "Keep every payment current", test: (c) => !(c.loans ?? []).some((l) => (l.missed ?? 0) > 0 || l.defaulted) && c.money >= 0 },
      { label: "Three months of cushion", hint: "Bills covered for a season", test: (c) => cushionMonths(c) >= 3 },
      { label: "A year of cushion", hint: "You can take a hit now", test: (c) => cushionMonths(c) >= 12 },
    ],
  },
  {
    key: "kingpin", name: "Kingpin", icon: "skull", blurb: "Build something the law can't touch.",
    fits: (c) => ((c.under?.rep ?? 0) >= 20 ? 6 : 0) + ((c.under?.scores ?? 0) > 0 ? 3 : 0) + (c.under?.syndicate ? 2 : 0),
    stages: [
      { label: "Make a name", hint: "Reach street rep 25 through crime", test: (c) => (c.under?.rep ?? 0) >= 25 },
      { label: "Run a crew of four", hint: "Recruit from Crime > Crew & jobs", test: (c) => (c.under?.crew.length ?? 0) >= 4 },
      { label: "Pull off a big score", hint: "Plan a job with your crew", test: (c) => (c.under?.scores ?? 0) >= 1 },
      { label: "Wash a quarter million", hint: "Run it through fronts and a business", test: (c) => (c.under?.laundered ?? 0) >= 250_000 * li(c) },
      { label: "Be feared", hint: "Street rep 80, and nobody has your name on a warrant", test: (c) => (c.under?.rep ?? 0) >= 80 && !c.under?.fugitive },
    ],
  },
  {
    key: "secondchance", name: "Second Chance", icon: "shield-checkmark", blurb: "You did the time. Now build something honest.",
    fits: (c) => (c.criminalRecord || (c.under?.priors ?? 0) > 0 ? 8 : 0) + (c.reentry ? 3 : 0),
    stages: [
      { label: "Get an honest job", hint: "Any legitimate work, with a record behind you", test: (c) => !c.inJail && !!c.job && (!!c.criminalRecord || (c.under?.priors ?? 0) > 0) },
      { label: "Stay out of trouble for five years", hint: "Five clean years since your last conviction", test: (c) => (c.recordCleanYears ?? 0) >= 5 },
      { label: "Come off paper", hint: "Finish parole and reentry", test: (c) => !c.reentry && !c.onAnkleMonitor && !c.inJail && (c.under?.timeServed ?? 0) > 0 },
      { label: "Clear your name", hint: "Get your record expunged", test: (c) => !c.criminalRecord && (c.under?.priors ?? 0) > 0 },
      { label: "Build something that's yours", hint: "Reach $100,000 net worth, honestly", test: (c) => lastNw(c) >= 100_000 * li(c) && (c.under?.dirty ?? 0) <= 0 },
    ],
  },
];

export const ambitionDef = (key: string): AmbitionDef | undefined => AMBITIONS.find((a) => a.key === key);
export const stageOf = (c: Character): number => c.ambition?.stage ?? 0;

export function chooseAmbition(c: Character, key: string): boolean {
  const def = ambitionDef(key);
  if (!def || c.age < 16 || c.inJail) return false;
  // stages you've already met are counted straight away, so choosing never wastes what you've done
  c.ambition = { key, stage: 0, since: c.age };
  c.yearLog.push(`You set yourself an ambition: ${def.name}. ${def.blurb}`);
  return true;
}

export function dropAmbition(c: Character): void {
  const a = c.ambition;
  if (!a) return;
  const def = ambitionDef(a.key);
  c.ambition = undefined;
  c.yearLog.push(`You let go of your ambition to be ${def?.name.toLowerCase() ?? "something"}. Maybe another time.`);
}

export function donate(c: Character, amount: number): boolean {
  amount = Math.round(amount);
  if (amount <= 0 || c.money < amount || c.age < 14) return false;
  c.money -= amount;
  c.givingTotal = (c.givingTotal ?? 0) + amount;
  const joy = amount >= 100000 ? 4 : amount >= 5000 ? 3 : 2;
  changeStat(c, "happiness", joy, "Giving");
  c.worry = Math.max(0, (c.worry ?? 0) - 1);
  c.yearLog.push(`You donated ${money(amount)} to a cause that matters to you.`);
  if (amount >= 25000 * li(c)) remember(c, "big_gift", `You gave away ${money(amount)} and didn't ask for a plaque.`, "Money", { unique: false, who: String(c.age) });
  return true;
}

export function tickAmbition(c: Character, w: WorldState): void {
  if (c.age < 16) return;
  const a = c.ambition;
  if (a) {
    const def = ambitionDef(a.key);
    if (!def) { c.ambition = undefined; return; }
    // several stages can land in one year; the order is the story though
    let guard = 0;
    while (a.stage < def.stages.length && guard++ < 6) {
      const st = def.stages[a.stage];
      if (!st.test(c, w)) break;
      a.stage += 1;
      changeStat(c, "happiness", 4, "An ambition stage");
      st.reward?.(c);
      c.yearLog.push(`Ambition: ${def.name}, stage ${a.stage} of ${def.stages.length}. ${st.label}.`);
      c.fullLog.push({ age: c.age, text: `${def.name} ambition: ${st.label}.` });
      remember(c, `amb_${def.key}_${a.stage}`, `${st.label}. Another step on the road to being ${def.name.toLowerCase()}.`, "Money");
    }
    if (a.stage >= def.stages.length) {
      (c.ambitionsDone ??= []).push(def.key);
      c.ambition = undefined;
      changeStat(c, "happiness", 10, "Ambition complete");
      c.stress = clamp((c.stress ?? 25) - 6);
      c.yearLog.push(`AMBITION COMPLETE: ${def.name}. You said you'd do it, and you did.`);
      c.fullLog.push({ age: c.age, text: `You completed your ambition: ${def.name}.` });
      remember(c, `amb_${def.key}_done`, `You set out to be ${def.name.toLowerCase()} and you made it.`, "Fame");
    }
    return;
  }
  // an offer at 21, 31 and 41 if you haven't chosen
  if ((c.age === 21 || c.age === 31 || c.age === 41) && c.ambitionOffer !== c.age && !(c.decisions ?? []).some((d) => d.kind === "amOffer")) {
    c.ambitionOffer = c.age;
    queueDecision(c, { kind: "amOffer" });
  }
}

const eventFor = (id: string, text: string, choices: EventChoice[]): LifeEvent => ({ id, minAge: 0, maxAge: 999, who: "", logText: () => "", text: () => text, choices });

export function suggestions(c: Character, w: WorldState): AmbitionDef[] {
  const done = new Set(c.ambitionsDone ?? []);
  return AMBITIONS.filter((a) => !done.has(a.key)).map((a) => ({ a, f: a.fits(c, w) })).filter((x) => x.f > 0).sort((x, y) => y.f - x.f).map((x) => x.a);
}

registerDecision("amOffer", (c, w, d) => {
  if (c.ambition) return null;
  const picks = suggestions(c, w).slice(0, 3);
  if (picks.length === 0) return null;
  let result = "";
  const done = (cc: Character) => finishDecision(cc, d.id);
  const choices: EventChoice[] = picks.map((def) => ({
    label: def.name, sublabel: def.blurb,
    effect: (cc: Character) => { chooseAmbition(cc, def.key); result = `You wrote it on the first page of a notebook: ${def.name}. Now you just have to live toward it.`; done(cc); },
    resultText: () => result, tone: "good" as const,
  }));
  choices.push({
    label: "Not now", sublabel: "You can pick one later from the Ambition screen",
    effect: (cc) => { result = "You shrugged it off. You'll figure it out as you go."; done(cc); }, resultText: () => result,
  });
  return eventFor(`amoffer-${d.id}`, c.age <= 22 ? "Everyone your age seems to have a plan. Quietly, you wonder what yours is. If you had to pick a direction for the next few decades, what would it be?" : "A birthday, a pause, a question: what are you actually working toward? A life goes better with a direction.", choices);
});

void holdings;
