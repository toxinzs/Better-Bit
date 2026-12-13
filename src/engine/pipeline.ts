// The year pipeline (overhaul phase 1).
//
// Everything that happens to a person between one birthday and the next is a
// named step in a named phase, listed here in the order it runs. Before this
// the same list lived as ~70 hand-written calls inside ageUp, which meant the
// order was invisible, easy to break, and impossible to inspect from a test.
//
// Rules for adding a step:
//  - give it a phase that says what kind of thing it does;
//  - put it where its inputs are ready (a step that reads income goes after income);
//  - keep a step to one system. Cross-system effects read the Life Status layer
//    (status.ts) or the Ledger (ledger.ts); they don't reach into each other.
//
// Order inside a phase is order of execution. Phases run in the order of PHASES.
// The golden lives (scripts/golden.mjs) prove a reorder changed nothing - or
// show exactly what it changed.

import { kidYear } from "./kidLife";
import { ageingYear } from "./ageing";
import { grandYear } from "./grandkids";
import { youthYear } from "./youthLife";
import { schoolLifeYear } from "./schoolLife";
import { murderYear } from "./murder";
import { spendingYear } from "./spending";
import type { Character, WorldState } from "../types";
import { clamp, randomInt } from "./util";
import { datingTick } from "./dating";
import { casualTick } from "./casual";
import { affairTick } from "./affair";
import { unionTick, partnerNow } from "./union";
import { recoverWork } from "./unionLife";
import { tickWorkplace, leaveFactor, overtimePay } from "./workplace";
import "./workLife";
import { friendYear } from "./friendLife";
import { workBeats } from "./workPeople";
import { youngParentTick } from "./youngParent";
import { random } from "./rng";
import { resetStatNotes } from "./stats";
import { tickWork } from "./jobs";
import { ensureSchool, tickSchool } from "./education";
import { ensureHigher, tickHigher } from "./higher";
import { attendanceFactor, tickHealth, tickWellbeing } from "./health";
import { familyAllowance, tickCharacter } from "./character";
import { tickWorldState, hasActiveCondition, effectiveSalary } from "./worldState";
import { tickCreator } from "./creator";
import { tickSocialWorld } from "./socialWorld";
import { ambientMessageTick } from "./relationships";
import { ensurePeople } from "./people";
import { tickRelatives } from "./relatives";
import { tickAdoption, tickPregnancy } from "./intimacy";
import { tickExes, tickSanity } from "./exes";
import { tickKids } from "./kids";
import { tickMinds } from "./initiative";
import { tickArcs } from "./arcs";
import { familyTick } from "./family";
import "../data/arcs";
import { tickAssets } from "./assets";
import { tickLocation } from "./location";
import { tickAbroad } from "./immigration";
import { cityWage, noteIncome } from "./where";
import { tickDebt, takeGarnish } from "./debt";
import { commuteFactor, tickCar } from "./car";
import { tickHousing } from "./housing";
import { tickMarket } from "./stocks";
import { incomeTax, taxCredit } from "./taxes";
import { tickCareer } from "./career";
import { tickBusiness } from "./business";
import { tickEmpire } from "./empire";
import { tickLuxury } from "./luxury";
import { tickBody } from "./body";
import { tickAddictions } from "./addiction";
import { tickMind } from "./mind";
import { tickHobbies } from "./hobbies";
import { tickAchievements } from "./achievements";
import { tickRentals, tickSavings } from "./wealth";
import { tickHardship } from "./hardship";
import { tickStreet } from "./street";
import { tickTaxSeason, tickRetirementLife } from "./planning";
import { tickFamilyMoney } from "./estate";
import { tickAmbition } from "./ambitions";
import { tickLegacy } from "./legacy";
import { tickBothEnds } from "./depth";
import { applyContribution, tickRetirementGrowth } from "./retirement";
import { tickUnderworld } from "./underworld";
import { tickCrew } from "./crew";
import { onEnterSchoolStage } from "./school";
import { totalNetWorth } from "./ledger";
import { tickMemory } from "./memory";

export type PhaseName =
  | "turnover" // the year ends, the birthday happens, the body drifts
  | "self" // who you are: character, health, mind, habits
  | "people" // the people around you live their year
  | "school" // education
  | "income" // the pay packet
  | "economy" // work, property, money, place
  | "consequences"; // what the year added up to: goals, legacy, the underworld, achievements

export const PHASES: PhaseName[] = ["turnover", "self", "people", "school", "income", "economy", "consequences"];

export type Step = {
  id: string;
  phase: PhaseName;
  run: (c: Character, world: WorldState) => void;
};

export function educationForAge(age: number): Character["educationStage"] | null {
  // school ends by 19: anyone who never got a graduation moment (or dropped
  // out and never re-enrolled) is simply "graduated" rather than stuck in high
  // school for life
  if (age >= 19) return "graduated";
  if (age >= 14) return "high";
  if (age >= 11) return "middle";
  if (age >= 5) return "elementary";
  return "none";
}

// ---- steps that used to be inline in ageUp ----------------------------------

function endOfYear(c: Character, world: WorldState): void {
  ensurePeople(c);
  ensureSchool(c);
  ensureHigher(c);
  tickWorldState(world);
  tickSocialWorld(world);
  tickMarket(world);
  tickRetirementGrowth(c, world);

  // archive the year that's ending into the life story before it's wiped,
  // so the Life tab can show a real by-age history, not just event lines
  if (c.yearLog.length > 0 || (c.yearNews?.length ?? 0) > 0) {
    (c.lifeLog ??= []).push({ age: c.age, lines: c.yearLog, news: c.yearNews && c.yearNews.length > 0 ? c.yearNews : undefined });
  }

  // remember how the four stats stood as this year closed
  const hist = (c.statHistory ??= []);
  hist.push({ age: c.age, health: c.stats.health, happiness: c.stats.happiness, smarts: c.stats.smarts, looks: c.stats.looks });
  if (hist.length > 110) hist.shift();
}

function birthday(c: Character): void {
  resetStatNotes(c);
  c.age += 1;
  c.yearLog = [];
  c.yearNews = [];
}

function driftStats(c: Character, world: WorldState): void {
  c.stats.happiness = clamp(c.stats.happiness + randomInt(-2, 2));
  c.stats.looks = clamp(c.stats.looks + randomInt(-1, 1));
  if (c.age >= 6 && c.age <= 22) {
    // learning slows as you get good at it
    c.stats.smarts = clamp(c.stats.smarts + (c.stats.smarts > 72 ? randomInt(0, 1) * (random() < 0.5 ? 1 : 0) : randomInt(0, 1)));
  }
  if (c.age >= 55) {
    // ageing itself is gentle until the seventies; illnesses (engine/health.ts) do the real damage
    c.stats.health = clamp(c.stats.health - (c.age < 70 ? randomInt(0, 1) : randomInt(0, 3)));
  } else {
    // youthful recovery: minor injuries/illnesses heal on their own
    c.stats.health = clamp(c.stats.health + (c.age < 40 ? randomInt(2, 5) : randomInt(1, 4)));
  }
  if (hasActiveCondition(world, "pandemic")) {
    c.stats.health = clamp(c.stats.health - randomInt(0, 4));
  }
}

function behindBars(c: Character): void {
  if (!c.inJail) return;
  c.stats.happiness = clamp(c.stats.happiness - randomInt(3, 8));
  if (random() < 0.1) {
    c.stats.health = clamp(c.stats.health - randomInt(5, 15));
    c.yearLog.push("A fight broke out on your block.");
  }
}

function pocketMoney(c: Character): void {
  const allowance = familyAllowance(c);
  if (allowance > 0) {
    c.money += allowance;
    if (c.age === 6 || c.age === 10 || c.age === 14) c.yearLog.push(`Your family gives you $${allowance.toLocaleString()} a year in pocket money.`);
  }
}

function grief(c: Character): void {
  if ((c.griefYears ?? 0) > 0) {
    c.griefYears = (c.griefYears ?? 0) - 1;
    c.stats.happiness = clamp(c.stats.happiness - 4);
    c.yearLog.push("Grief still weighs on you this year.");
  }
}

function schoolStage(c: Character): void {
  // education auto-progression (doesn't override college/graduated)
  if (!c.inCollege && c.educationStage !== "graduated") {
    const stage = educationForAge(c.age);
    if (stage) {
      c.educationStage = stage;
      onEnterSchoolStage(c, stage);
    }
  }
}

function payPacket(c: Character, world: WorldState): void {
  if (!c.job) return;
  // a head for business shows up in the pay packet
  const base = Math.round(effectiveSalary(c.job, world, c.originRegion, cityWage(c)) * (1 + ((c.talents?.business ?? 50) - 50) / 1000) * attendanceFactor(c) * commuteFactor(c) * leaveFactor(c));
  const gross = base + overtimePay(c, base);
  const { contribution, employerMatch, taxableIncome } = applyContribution(c, gross);
  const tax = incomeTax(taxableIncome, c.originRegion, taxCredit(c));
  const net = taxableIncome - tax;
  c.money += net - takeGarnish(c, net);
  noteIncome(c, net, tax);
  const contribText =
    contribution > 0
      ? ` $${contribution.toLocaleString()} to retirement${
          employerMatch > 0 ? ` (+$${employerMatch.toLocaleString()} employer match)` : ""
        },`
      : "";
  c.yearLog.push(
    `You earned $${gross.toLocaleString()} working as a ${c.job.title} —${contribText} $${tax.toLocaleString()} to taxes, $${net.toLocaleString()} take-home.`,
  );
}

// one point a year for the net worth graph
function recordWealth(c: Character, world: WorldState): void {
  const h = (c.wealthHistory ??= []);
  const nw = Math.round(totalNetWorth(c, world));
  tickMemory(c, nw);
  if (h.length && h[h.length - 1].age === c.age) h[h.length - 1].nw = nw;
  else h.push({ age: c.age, nw });
  if (h.length > 110) h.shift();
}

// ---- the pipeline ------------------------------------------------------------

const s = (phase: PhaseName, id: string, run: Step["run"]): Step => ({ id, phase, run });

export const PIPELINE: Step[] = [
  // turnover
  s("turnover", "end-of-year", endOfYear),
  s("turnover", "birthday", (c) => birthday(c)),
  // a pregnancy from the year before comes to term now (or, rarely, ends): the
  // baby exists as a real child right away with a placeholder name, and
  // c.pendingBabyId makes the UI hold up a naming prompt first. A pregnancy
  // that was planned as an adoption queues the "what kind of adoption?" decision.
  s("turnover", "pregnancy", (c) => tickPregnancy(c)),
  s("turnover", "drift", driftStats),
  s("turnover", "behind-bars", (c) => behindBars(c)),

  // self: who you are
  s("self", "character", (c) => tickCharacter(c)),
  s("self", "wellbeing", tickWellbeing),
  s("self", "body", (c) => tickBody(c)),
  s("self", "addictions", (c) => tickAddictions(c)),
  s("self", "mind", (c) => tickMind(c)),
  s("self", "hobbies", tickHobbies),
  s("self", "health", tickHealth),
  s("self", "pocket-money", (c) => pocketMoney(c)),

  // people: the ones around you live their year (ageing, illness, news and, the
  // hard part, some of them die: funerals and money requests queue up as
  // decisions that outrank random events)
  s("people", "ambient", (c) => ambientMessageTick(c)),
  s("people", "relatives", tickRelatives),
  s("people", "adoption", (c) => tickAdoption(c)),
  s("people", "kids", (c) => tickKids(c)),
  s("people", "kidlife", kidYear),
  s("people", "youth", youthYear),
  s("people", "schoollife", schoolLifeYear),
  s("people", "murder", murderYear),
  s("people", "grandkids", grandYear),
  s("people", "ageing", ageingYear),
  s("people", "exes", (c) => tickExes(c)),
  s("people", "sanity", (c) => tickSanity(c)),
  s("people", "minds", (c) => tickMinds(c)), // what they remember, what they want, what they bring to you
  s("people", "family", (c) => familyTick(c)), // waiting turns into trying; trying turns into a baby or a strain
  s("people", "dating", (c) => datingTick(c)), // courtships cool without dates
  s("people", "affairs", (c) => affairTick(c)), // secrets surface, trust mends, someone strays
  s("people", "work", (c) => { const p = partnerNow(c); if (p) recoverWork(c, p); }), // a partner between jobs may find work again
  s("people", "union", (c) => unionTick(c)), // the pair itself: closeness, spark, strain; what gets raised, what breaks
  s("people", "young-parent", (c) => youngParentTick(c)), // a baby at 18-24: family reaction, the squeeze, school and work strain
  s("people", "coparent", (c) => casualTick(c)), // a child you share without being together; a secret that comes out
  s("people", "friends", friendYear), // the circle lives its year: weddings, babies, divorces, crises, who you lose touch with
  s("people", "arcs", (c) => tickArcs(c)), // the stories between you and them: anchors every life gets, pursuits a deep life collects
  s("people", "grief", (c) => grief(c)),

  // school: the year that just ended - grades, report card, behaviour, bullying, teams
  s("school", "school", (c) => tickSchool(c)),
  s("school", "school-stage", (c) => schoolStage(c)),
  s("school", "higher", (c) => tickHigher(c)),

  // income
  s("income", "pay", payPacket),

  // economy
  s("economy", "career", tickCareer),
  s("economy", "workplace", tickWorkplace), // the place itself: hours, burnout, how you feel about it, what your field thinks
  s("economy", "work-beats", workBeats), // one story a year from the people there, and the baby, and the family at the other end of the day
  s("economy", "business", tickBusiness),
  s("economy", "empire", tickEmpire),
  s("economy", "luxury", tickLuxury),
  s("economy", "creator", tickCreator),
  s("economy", "abroad", tickAbroad),
  s("economy", "work", tickWork),
  s("economy", "assets", (c) => tickAssets(c)),
  s("economy", "car", (c) => tickCar(c)),
  s("economy", "rentals", tickRentals),
  s("economy", "location", (c) => tickLocation(c)),
  s("economy", "spending", (c) => spendingYear(c)),
  s("economy", "housing", (c) => tickHousing(c)),
  s("economy", "savings", tickSavings),
  s("economy", "debt", (c) => tickDebt(c)),
  s("economy", "hardship", tickHardship),
  s("economy", "tax-season", (c) => tickTaxSeason(c)),
  s("economy", "retirement-life", tickRetirementLife),
  s("economy", "family-money", tickFamilyMoney),
  s("economy", "street", (c) => tickStreet(c)),
  s("economy", "record-wealth", recordWealth),

  // consequences
  s("consequences", "ambition", tickAmbition),
  s("consequences", "legacy", tickLegacy),
  s("consequences", "both-ends", (c) => tickBothEnds(c)),
  s("consequences", "underworld", tickUnderworld),
  s("consequences", "crew", tickCrew),
  s("consequences", "achievements", tickAchievements),
];

/** Run the whole year, in order. */
export function runYear(c: Character, world: WorldState): void {
  for (const step of PIPELINE) step.run(c, world);
}

/** Step ids in the order they run - for tests and tooling. */
export function pipelineOrder(): string[] {
  return PIPELINE.map((st) => `${st.phase}:${st.id}`);
}
