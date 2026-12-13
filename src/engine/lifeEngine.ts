import { Appearance, Character, Gender, Job, LifeEvent, Personality, RegionKey, Talents, WealthClass, WorldState } from "../types";
import { appearanceFromSeed } from "../data/appearance";
import { CLASSES } from "../data/traits";
import { resetStatNotes } from "./stats";
import { tickWork } from "./jobs";
import { ensureSchool, tickSchool } from "./education";
import { ensureHigher, tickHigher } from "./higher";
export { changeMajor, dropOutOfCollege } from "./higher";
import { attendanceFactor, causeFromConditions, conditionMortality, tickHealth, tickWellbeing } from "./health";
import { classFamilyBlurb, familyAllowance, rollClass, rollPersonality, rollQuirks, rollTalents, tickCharacter } from "./character";
import { clamp, randomInt, pickWeighted } from "./util";
import { EVENTS } from "../data/events";
import { randomFirstName, randomLastName } from "../data/names";
import { getRegion } from "../data/regions";
import { MIN_AGE_CONVERSATION, getLifeStage } from "./lifeStage";
import { tickWorldState, hasActiveCondition, effectiveSalary } from "./worldState";
import { tickCreator } from "./creator";
import { tickMemory } from "./memory";
import { tickSocialWorld } from "./socialWorld";
import { ambientMessageTick } from "./relationships";
import { addPerson, ensurePeople, newPerson, refreshCoworkers } from "./people";
import { deathChance } from "./mortality";
import { ageingMortality } from "./ageing";
import { tickRelatives } from "./relatives";
import { tickAdoption, tickPregnancy } from "./intimacy";
import { tickExes, tickSanity } from "./exes";
import { tickKids } from "./kids";
import "./decisions"; // registers the funeral/crisis/request decision builders
import { tickMinds } from "./initiative"; // registers what people start themselves (v2.14)
import { nextDecisionEvent } from "./decisionQueue";
import { tickAssets, netWorth } from "./assets";
import { ensureLocation, tickLocation } from "./location";
import { ensureAbroad, tickAbroad } from "./immigration";
import { cityWage, noteIncome } from "./where";
import { tickDebt, takeGarnish } from "./debt";
import { commuteFactor, tickCar } from "./car";
import { tickHousing } from "./housing";
import { tickMarket, portfolioValue } from "./stocks";
import { incomeTax, taxCredit } from "./taxes";
import { tickCareer } from "./career";
import { tickBusiness } from "./business";
import { groupValue, tickEmpire } from "./empire";
import { luxuryValue, tickLuxury } from "./luxury";
import { ensureBody, tickBody } from "./body";
import { tickAddictions } from "./addiction";
import { tickMind } from "./mind";
import { tickHobbies } from "./hobbies";
import { tickAchievements } from "./achievements";
import { harvestNotices } from "./notify";
import { tickRentals, tickSavings } from "./wealth";
import { tickHardship, fundBalance } from "./hardship";
import { tickStreet } from "./street";
import { tickTaxSeason, tickRetirementLife } from "./planning";
import { tickFamilyMoney } from "./estate";
import { totalNetWorth } from "./ledger";
import { die } from "./death";
import { allows } from "./status";
import { SAVE_VERSION } from "./saveSchema";
import { runYear } from "./pipeline";
import { directYear, rememberEvent } from "./director";
import { tickAmbition } from "./ambitions";
import { tickLegacy } from "./legacy";
import { tickBothEnds } from "./depth";
import { applyContribution, tickRetirementGrowth, retirementBalance } from "./retirement";
import { tickRecordClock, tickAnkleMonitor, tickJuvenileRecordClear } from "./crime";
import { tickPrison, tickReentry } from "./prison";
import { tickUnderworld } from "./underworld";
import { tickCrew } from "./crew";
import {
  applyVenue,
  visitDoctor,
  takeLesson,
  hookup,
  toggleBirthControl,
  getSterilized,
  tryConception,
  takeVacation,
} from "./activities";
import { onEnterSchoolStage } from "./school";

import { random } from "./rng";
export { getLifeStage } from "./lifeStage";
export type { LifeStage } from "./lifeStage";
export { createInitialWorldState, effectiveSalary, hasActiveCondition, regionJobMultiplier } from "./worldState";
export { textRelationship, callRelationship, bootyCall, sendGift } from "./relationships";
export { seeTherapist, THERAPY_COST } from "./exes";
export { buyCar, sellCar, buyHome, sellHome, netWorth } from "./assets";
export { takeOutLoan, openCreditCard, payDownLoan, chargeCard, consolidate, startCounselling } from "./debt";
export { creditScoreLabel } from "./finance";
export { buyStock, sellStock, portfolioValue } from "./stocks";
export { incomeTax, takeHomePay, effectiveTaxRate } from "./taxes";
export { setContributionRate, withdrawRetirement, retirementBalance } from "./retirement";
export {
  commitCrime,
  successChance,
  crimeOdds,
  crimeBlock,
  petitionExpungement,
  canPetitionExpungement,
  EXPUNGEMENT_FEE,
  EXPUNGEMENT_ELIGIBLE_YEARS,
} from "./crime";
export {
  applyVenue,
  visitDoctor,
  takeLesson,
  hookup,
  toggleBirthControl,
  getSterilized,
  tryConception,
  takeVacation,
} from "./activities";
export type { DatingCandidate } from "./activities";
export { approachProspect, blindDateEvent, setUpByFriend, makeProspect, friendsToIntroduce, isCourting, courting, noticedList, feeling } from "./dating";
export type { Prospect } from "./dating";
export {
  hasFlag,
  joinClub,
  facultyAction,
  seduceFaculty,
  throwParty,
  skipClass,
} from "./school";
export { attack } from "./fighting";
export { runPersonAction, actionsFor, romanceCandidates, askCeiling, askChance, giveCeiling, romanceAllowed, bothAdults } from "./interactions";
export type { ActionKey, ActionDef } from "./interactions";
export { surrender } from "./surrender";

export { totalNetWorth };

export type CreationOptions = {
  appearance?: Appearance;
  personality?: Personality;
  talents?: Talents;
  quirks?: string[];
  wealthClass?: WealthClass;
  birthCity?: string;
};

export function createCharacter(
  firstName: string,
  lastName: string,
  gender: Gender,
  region: RegionKey,
  avatarSeed?: number,
  options: CreationOptions = {},
): Character {
  const motherName = `${randomFirstName("female", region)} ${lastName}`;
  const fatherName = `${randomFirstName("male", region)} ${lastName}`;
  const regionDef = getRegion(region);
  const seed = avatarSeed ?? randomInt(0, 999999);
  const personality = options.personality ?? rollPersonality();
  const talents = options.talents ?? rollTalents();
  const quirks = options.quirks ?? rollQuirks();
  const wealthClass = options.wealthClass ?? rollClass(region);
  const cls = CLASSES[wealthClass];

  const character: Character = {
    firstName,
    lastName,
    gender,
    age: 0,
    alive: true,
    stats: {
      health: clamp(randomInt(75, 100) + Math.round((talents.athletic - 50) / 12)),
      happiness: clamp(randomInt(60, 90) - Math.round((personality.n - 50) / 10)),
      smarts: clamp(randomInt(30, 65) + Math.round((talents.academic - 50) / 6)),
      looks: randomInt(30, 75),
    },
    money: Math.round(randomInt(regionDef.startingWealthRange[0], regionDef.startingWealthRange[1]) * cls.moneyFactor),
    job: null,
    educationStage: "none",
    inCollege: false,
    hasCollegeDegree: false,
    loans: [],
    creditScore: 650,
    degrees: [],
    flags: [],
    originRegion: region,
    appearanceFlavor: regionDef.appearanceFlavor[randomInt(0, regionDef.appearanceFlavor.length - 1)],
    avatarSeed: seed,
    personality,
    talents,
    quirks,
    background: { wealthClass, parentValues: classFamilyBlurb(wealthClass) },
    appearance: options.appearance ?? appearanceFromSeed(seed, gender, region),
    relationships: [],
    yearLog: [`You were born! ${motherName} and ${fatherName} welcomed you into the world.`],
    fullLog: [{ age: 0, text: "You were born." }],
    triggeredEvents: [],
    saveVersion: SAVE_VERSION,
  };

  // the family you're born into shapes what your parents do and have
  const parentFields = () => ({ job: cls.jobs[randomInt(0, cls.jobs.length - 1)], wealth: randomInt(cls.wealth[0], cls.wealth[1]) });
  // a few lives start with parents who were barely adults themselves: less money, more love than plan
  const young = random() < 0.06;
  if (young) {
    character.flags!.push("young-parents");
    character.money = Math.round(character.money * 0.6);
    character.yearLog[0] = `You were born! ${motherName} and ${fatherName} welcomed you into the world, and they're both very young, and very much in love with you.`;
  }
  const youngFields = () => ({ ...parentFields(), wealth: Math.max(8, parentFields().wealth - 18) });
  character.relationships.push(
    newPerson(character, { id: "mother", type: "mother", name: motherName, gender: "female", age: young ? randomInt(18, 20) : randomInt(22, 36), level: randomInt(60, 90), fields: young ? youngFields() : parentFields() }),
    newPerson(character, { id: "father", type: "father", name: fatherName, gender: "male", age: young ? randomInt(19, 23) : randomInt(22, 40), level: randomInt(55, 90), fields: young ? youngFields() : parentFields() }),
  );
  ensurePeople(character);
  if (options.birthCity) character.birthCity = options.birthCity;
  ensureLocation(character);
  ensureAbroad(character);
  ensureBody(character);

  return character;
}

export type AgeUpResult = {
  died: boolean;
  causeOfDeath?: string;
  pendingEvent?: LifeEvent;
};

// `skipRandomEvents` is for fast-forward: the year still happens (auto events, the life log, every
// system's tick) but an ordinary random choice popup isn't drawn, so only things that really need
// an answer (a funeral, a pregnancy decision, a controversy) interrupt it.
export function ageUp(c: Character, world: WorldState, opts: { skipRandomEvents?: boolean } = {}): AgeUpResult {
  runYear(c, world); // everything that happens between two birthdays, in order - see pipeline.ts

  // death roll: very low health raises the odds sharply but never guarantees death on its own
  const dieFromHealth = c.stats.health <= 0 && random() < 0.4;
  const dieFromAge = random() < Math.min(0.95, deathChance(c.age, c.stats.health) * conditionMortality(c) * ageingMortality(c));
  if (dieFromHealth || dieFromAge) {
    die(
      c,
      world,
      dieFromHealth ? "declining health" : causeFromConditions(c) ?? "natural causes",
      `At age ${c.age}, your life came to an end${dieFromHealth ? " after your health gave out" : ""}.`,
    );
    return { died: true, causeOfDeath: c.causeOfDeath };
  }

  // the Director decides what the year asks of the player - see director.ts
  const pendingEvent = directYear(c, world, opts);

  if (c.yearLog.length === 0) {
    c.yearLog.push(
      c.inJail ? `Another year passed behind bars. You are now ${c.age}.` : `Another year passed. You are now ${c.age}.`,
    );
  }

  harvestNotices(c, 0);
  return { died: false, pendingEvent };
}

// Returns a follow-up LifeEvent when the chosen choice's effect chains one
// (see the EventChoice.effect return type) - the caller (the store) sets
// that as the next pendingEvent instead of clearing it.
export function resolveEvent(c: Character, world: WorldState, event: LifeEvent, choiceIndex: number): LifeEvent | undefined {
  const choice = event.choices?.[choiceIndex];
  if (!choice) return undefined;
  if (event.once) c.triggeredEvents.push(event.id);
  rememberEvent(c, event.id);
  const knownIds = new Set(c.relationships.map((r) => r.id));
  const next = choice.effect(c, world);
  const baseText = event.logText ? event.logText(c, world) : event.text(c, world);
  const resultText = choice.resultText?.(c, world);
  let line = resultText ? `${baseText} ${resultText}`.trim() : baseText;
  // anyone a choice brought into your life is named, so "you made a friend" is never a mystery
  const roles: Record<string, string> = { friend: "a friend now", partner: "your partner now", coworker: "a coworker", sibling: "your sibling", classmate: "a classmate", child: "your child", mother: "your mother", father: "your father" };
  for (const r of c.relationships) {
    if (knownIds.has(r.id) || !r.alive || r.hidden || !roles[r.type]) continue;
    if (line.includes(r.name.split(" ")[0])) continue;
    line = `${line} You met ${r.name}, ${roles[r.type]}.`.trim();
    r.met ??= c.age;
  }
  if (line) {
    c.yearLog.push(line);
    c.fullLog.push({ age: c.age, text: line });
  }
  // a chained follow-up wins; otherwise the next queued decision (if any)
  // (an effect written as `(c) => (c.money -= 50)` hands back a number: only a real event chains)
  const chained = next && typeof next === "object" && typeof (next as LifeEvent).id === "string" ? next : undefined;
  return chained || nextDecisionEvent(c, world) || undefined;
}

export function spendTimeWith(c: Character, relationshipId: string) {
  const r = c.relationships.find((x) => x.id === relationshipId && x.alive);
  if (!r) return;
  r.level = clamp(r.level + 5);
  c.stats.happiness = clamp(c.stats.happiness + 2);
  c.yearLog.push(`You spent time with ${r.name}.`);
}

export function haveConversation(c: Character, relationshipId: string) {
  if (c.age < MIN_AGE_CONVERSATION) {
    c.yearLog.push("You're too young to have a real conversation yet.");
    return;
  }
  const r = c.relationships.find((x) => x.id === relationshipId && x.alive);
  if (!r) return;
  r.level = clamp(r.level + 8);
  c.stats.happiness = clamp(c.stats.happiness + 3);
  c.yearLog.push(`You had a good conversation with ${r.name}.`);
}
