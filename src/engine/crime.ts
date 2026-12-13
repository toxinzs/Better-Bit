import { Character, CrewMember, CrimeTier, EventChoice, LifeEvent, WorldState } from "../types";
import { clamp, randomInt } from "./util";
import { hasActiveCondition } from "./worldState";
import { CrimeDef, crimeById } from "../data/crimes";
import { remember } from "./memory";
import { startPrison } from "./prison";
import { ug, addHeat, addRep, isLayingLow } from "./ugState";

import { random, nowMs } from "./rng";
const CONVICTED_CREDIT_HIT = 50;
const ACQUITTED_HAPPINESS_BOOST = 10;
const CRACKDOWN_CONVICTION_BONUS = 0.15;
const CRACKDOWN_SUCCESS_PENALTY = 0.15;
const EXPUNGEMENT_FEE = 500;
const EXPUNGEMENT_ELIGIBLE_YEARS = 7;

const BASE_CONVICTION_CHANCE: Record<CrimeTier, number> = { petty: 0.4, moderate: 0.55, serious: 0.7 };

// A small fixed tier table, not a data/*.ts catalog - unlike jobs/cars/loans
// these three rows are always the same three choices, scaled by crime tier
// inline, not a growing list a player browses independently.
const LAWYER_TIERS: { name: string; costByTier: Record<CrimeTier, number>; qualityBonus: number }[] = [
  { name: "Public Defender", costByTier: { petty: 0, moderate: 0, serious: 0 }, qualityBonus: -0.15 },
  { name: "Hired Lawyer", costByTier: { petty: 800, moderate: 2500, serious: 6000 }, qualityBonus: 0 },
  { name: "Top Lawyer", costByTier: { petty: 2000, moderate: 6000, serious: 15000 }, qualityBonus: 0.2 },
];

export type CrimeOddsPart = { label: string; value: number };

export function crimeBlock(c: Character, crime: CrimeDef): string | null {
  const n = crime.needs;
  if (c.age < crime.minAge) return `Too young for this.`;
  if (isLayingLow(c)) return "You're lying low. Not now.";
  if (n?.job && !c.job) return "You need a job to do this one.";
  if (n?.smarts && c.stats.smarts < n.smarts) return `You'd need to be sharper (smarts ${n.smarts}+).`;
  if (n?.rep && (c.under?.rep ?? 0) < n.rep) return `Nobody knows your name yet (street rep ${n.rep}+).`;
  return null;
}

// What makes a crime more or less likely to work: your head, how hot you are, who knows you, who's helping.
export function crimeOdds(c: Character, crime: CrimeDef, world?: WorldState): { chance: number; parts: CrimeOddsPart[] } {
  const u = c.under;
  const parts: CrimeOddsPart[] = [{ label: "The job itself", value: crime.successBase }];
  parts.push({ label: "Your head", value: (c.stats.smarts - 50) / 200 });
  if (world && hasActiveCondition(world, "crackdown")) parts.push({ label: "Police crackdown", value: -CRACKDOWN_SUCCESS_PENALTY });
  if (u) {
    if (u.heat >= 15) parts.push({ label: "You're hot", value: -u.heat / 250 });
    if (u.rep >= 10) parts.push({ label: "Street rep", value: u.rep / 500 });
    if (u.priors > 0) parts.push({ label: "Known to police", value: -Math.min(0.1, u.priors * 0.02) });
    const help = u.crew.filter((m) => !m.jailed && (m.role === "lookout" || m.role === "fixer")).length;
    if (help > 0) parts.push({ label: "Crew on watch", value: Math.min(0.1, help * 0.04) });
  }
  const chance = clamp(parts.reduce((a, p) => a + p.value, 0), 0.05, 0.95);
  return { chance, parts };
}

export function successChance(crime: CrimeDef, smarts: number, world?: WorldState, c?: Character): number {
  if (c) return crimeOdds(c, crime, world).chance;
  const crackdownPenalty = world && hasActiveCondition(world, "crackdown") ? CRACKDOWN_SUCCESS_PENALTY : 0;
  return clamp(crime.successBase + (smarts - 50) / 200 - crackdownPenalty, 0.05, 0.95);
}

export const heatFor = (crime: CrimeDef) => crime.heat ?? (crime.tier === "serious" ? 16 : crime.tier === "moderate" ? 8 : 3);

// What a crime does to you whether or not it works: heat, a name, a conscience.
export function recordCrime(c: Character, crime: CrimeDef, gain: number): void {
  const u = ug(c);
  u.lastCrime = crime.id;
  u.lastCrimeAge = c.age;
  u.startedAge = u.startedAge ?? c.age;
  u.cleanSince = undefined;
  if (gain > 0) { u.dirty += gain; u.haul += gain; }
  addHeat(c, heatFor(crime));
  addRep(c, crime.tier === "serious" ? 5 : crime.tier === "moderate" ? 3 : 1);
  const harm = crime.harm ?? 0;
  if (harm > 0) {
    const soft = ((c.personality?.a ?? 50) - 50) / 12;
    u.guilt = clamp(u.guilt + harm * (4 + soft), 0, 100);
  }
}

// Returns a synthetic LifeEvent (the arrest, then a chained court sequence)
// if the player got caught, so the store can surface it through the exact
// same pendingEvent/EventModal machinery ageUp() already uses for random
// events - no separate UI needed for any of it.
export function commitCrime(c: Character, crimeId: string, world: WorldState): LifeEvent | null {
  const crime = crimeById(crimeId);
  if (!crime) return null;
  const block = crimeBlock(c, crime);
  if (block) { c.yearLog.push(block); return null; }

  const { chance } = crimeOdds(c, crime, world);
  const success = random() < chance;

  if (success) {
    let gain = crime.rewardMax > 0 ? randomInt(crime.rewardMin, crime.rewardMax) : 0;
    if (crime.gain === "salary") gain = Math.round((c.job?.salary ?? 30000) * (0.15 + random() * 0.3));
    c.money += gain;
    c.stats.happiness = clamp(c.stats.happiness + 3);
    recordCrime(c, crime, gain);
    c.yearLog.push(
      gain > 0
        ? `You pulled it off: ${crime.label.toLowerCase()}. Walked away with $${gain.toLocaleString()}.`
        : `You pulled it off: ${crime.label.toLowerCase()}. Got away clean.`,
    );
    return null;
  }

  recordCrime(c, crime, 0);
  c.yearLog.push(`You got caught trying to ${crime.label.toLowerCase()}.`);
  return buildArrestEvent(crime, c);
}

export type ArrestCtx = { accomplices?: CrewMember[]; evidence?: number; flightYears?: number; juvenileCap?: number };

// A conviction, wherever it came from: the record, the credit hit, the time.
export function convict(ch: Character, crime: CrimeDef, years: number, juvenile: boolean): void {
  const u = ug(ch);
  ch.criminalRecord = true;
  ch.recordCleanYears = 0;
  ch.isJuvenileRecord = juvenile;
  if (!juvenile) { ch.creditScore = clamp((ch.creditScore ?? 650) - CONVICTED_CREDIT_HIT, 300, 850); u.priors += 1; }
  addRep(ch, years > 0 ? 6 : 0);
  if (years > 0) startPrison(ch, years, crime, juvenile);
  else {
    const fine = Math.round(crime.bailAmount * 0.3);
    ch.money -= fine;
    ch.yearLog.push(`A fine of $${fine.toLocaleString()} and a record, no time served.`);
  }
}

// You gave the people you worked with to the police.
export function informOnCrew(c: Character, accomplices: CrewMember[]): void {
  const u = ug(c);
  const gone = new Set(accomplices.map((m) => m.id));
  const names = accomplices.map((m) => m.name.split(" ")[0]);
  u.crew = [];
  u.informant = true;
  u.snitchedAge = c.age;
  u.rep = Math.max(0, u.rep - 45);
  u.heat = Math.max(0, u.heat - 15);
  u.guilt = clamp(u.guilt + 12, 0, 100);
  void gone;
  if (names.length > 0) c.yearLog.push(`${names.join(", ")} went down because of what you said. Word will get around.`);
  remember(c, "informed", "You gave your crew to the police to save yourself.", "Trouble");
}

export function goFugitive(c: Character, crime: CrimeDef): void {
  const u = ug(c);
  u.fugitive = { since: c.age, crimeId: crime.id };
  u.heat = Math.max(u.heat, 70);
  c.job = null;
  c.partTime = null;
  c.stats.happiness = clamp(c.stats.happiness - 10);
  c.yearLog.push("You skipped town before the hearing. Somewhere, a judge issued a warrant with your name on it.");
  remember(c, "ran", "You ran from a court date and never looked back.", "Trouble");
}

// Exported so engine/fighting.ts can reuse this exact arrest/trial/lawyer
// sequence for a fight that escalates into manslaughter or assault charges,
// via a synthetic CrimeDef - the standing pattern for any player-initiated
// action that needs a real multi-step legal consequence, not just the Crime
// tab's own catalog.
export function buildArrestEvent(crime: CrimeDef, character: Character, ctx: ArrestCtx = {}): LifeEvent {
  const juvenile = character.age < 18;
  const u = ug(character);
  u.arrests += 1;
  const priors = juvenile ? 0 : u.priors;
  // repeat offenders get less leniency
  const mult = Math.min(2, 1 + priors * 0.15);
  const rolledSentence = randomInt(crime.sentenceMinYears, crime.sentenceMaxYears);
  const fullSentence = juvenile ? Math.min(rolledSentence, ctx.juvenileCap ?? 3) : Math.round(rolledSentence * mult) + (ctx.flightYears ?? 0);
  const guiltySentence = Math.round(fullSentence * (priors >= 3 ? 0.65 : 0.5));
  const coopSentence = Math.round(fullSentence * 0.25);
  const accomplices = ctx.accomplices ?? [];
  const bail = Math.round(crime.bailAmount * (1 + priors * 0.25));

  const plea = (bailed: boolean): LifeEvent => {
    const choices: EventChoice[] = [
      {
        label: guiltySentence > 0 ? `Plead guilty: take the deal (${guiltySentence} year${guiltySentence === 1 ? "" : "s"})` : "Plead guilty: take the deal",
        effect: (ch) => { convict(ch, crime, guiltySentence, juvenile); },
        resultText: () => (guiltySentence > 0 ? `You took the deal. Sentenced to ${guiltySentence} year${guiltySentence === 1 ? "" : "s"}${juvenile ? " in juvie" : ""}.` : "You took the deal: a fine and a record, no time served."),
      },
      { label: "Fight the charges in court", effect: (ch) => buildTrialEvent(crime, fullSentence, ch, juvenile, ctx, bailed), resultText: () => "You decide to fight it." },
    ];
    if (accomplices.length > 0 && !juvenile) {
      choices.push({
        label: `Give up your crew (${coopSentence} year${coopSentence === 1 ? "" : "s"})`, sublabel: `Names: ${accomplices.map((m) => m.name.split(" ")[0]).join(", ")}. This follows you.`, tone: "danger",
        effect: (ch) => { informOnCrew(ch, accomplices); convict(ch, crime, coopSentence, juvenile); },
        resultText: () => "You gave them everything. They wrote it all down and thanked you in a voice with no warmth at all.",
      });
    }
    if (bailed && !juvenile && fullSentence >= 2) {
      choices.push({
        label: "Skip town", sublabel: "Forfeit the bail. Live on the run.", tone: "danger",
        effect: (ch) => { goFugitive(ch, crime); },
        resultText: () => "You were on a bus before the hearing started.",
      });
    }
    return { id: `plea-${crime.id}-${nowMs()}`, minAge: 0, maxAge: 200, text: () => `The prosecutor's offer is on the table. ${guiltySentence > 0 ? `${guiltySentence} years if you plead; if you go to trial and lose, it could be ${fullSentence}.` : "A fine and a record if you plead."}`, choices };
  };

  const choices: EventChoice[] = [];
  if (juvenile) {
    choices.push({ label: "Continue", effect: () => plea(true), resultText: () => "Your family posts bail and drives you home in silence." });
  } else {
    choices.push({
      label: `Post bail ($${bail.toLocaleString()})`, sublabel: "Wait at home. Keep your job.", disabled: character.money < bail,
      effect: (ch) => { ch.money -= bail; return plea(true); },
      resultText: () => "A stranger took your money, gave you a receipt, and told you not to leave the state.",
    });
    choices.push({
      label: "Wait in custody", sublabel: character.money < bail ? "You can't make bail" : "Save the money. Risk your job.",
      effect: (ch) => {
        ch.stats.happiness = clamp(ch.stats.happiness - 6);
        if (ch.job && random() < 0.35) { ch.yearLog.push("Weeks in custody cost you your job."); ch.job = null; }
        return plea(false);
      },
      resultText: () => "You waited weeks in a holding cell with a metal bench. It did not go quickly.",
    });
  }
  return {
    id: `arrest-${crime.id}-${nowMs()}`,
    minAge: 0,
    maxAge: 200,
    text: () => `You were arrested for ${crime.label.toLowerCase()}.${priors > 0 ? ` With ${priors} prior conviction${priors === 1 ? "" : "s"}, they treated it seriously.` : ""} ${juvenile ? "" : `Bail is set at $${bail.toLocaleString()}.`}`,
    choices,
  };
}

function buildTrialEvent(crime: CrimeDef, fullSentence: number, character: Character, juvenile: boolean, ctx: ArrestCtx, bailed: boolean): LifeEvent {
  const affordableTiers = LAWYER_TIERS.filter((tier) => tier.costByTier[crime.tier] === 0 || character.money >= tier.costByTier[crime.tier]);
  const priors = juvenile ? 0 : ug(character).priors;

  const choices: EventChoice[] = affordableTiers.map((tier) => {
    const cost = tier.costByTier[crime.tier];
    let convicted = false;
    return {
      label: `${tier.name}${cost > 0 ? ` ($${cost.toLocaleString()})` : ": free"}`,
      effect: (ch: Character, world: WorldState) => {
        ch.money -= cost;
        const smartsAdj = (50 - ch.stats.smarts) / 300;
        const crackdownAdj = hasActiveCondition(world, "crackdown") ? CRACKDOWN_CONVICTION_BONUS : 0;
        const convictionChance = clamp(
          BASE_CONVICTION_CHANCE[crime.tier] - tier.qualityBonus + smartsAdj + crackdownAdj + priors * 0.04 + (ctx.evidence ?? 0) + (bailed ? -0.04 : 0.03),
          0.05,
          0.95,
        );
        convicted = random() < convictionChance;
        if (convicted) convict(ch, crime, fullSentence, juvenile);
        else {
          ch.stats.happiness = clamp(ch.stats.happiness + ACQUITTED_HAPPINESS_BOOST);
          addRep(ch, 4);
        }
      },
      resultText: () =>
        convicted
          ? fullSentence > 0
            ? `The verdict: guilty. Sentenced to ${fullSentence} year${fullSentence === 1 ? "" : "s"}${juvenile ? " in juvie" : ""}.`
            : "The verdict: guilty, but the judge went easy. Just a record."
          : "The verdict: not guilty. You walked out with a clean slate.",
    };
  });

  return {
    id: `trial-${crime.id}-${nowMs()}`,
    minAge: 0,
    maxAge: 200,
    text: () => "The judge asks who will represent you.",
    choices,
  };
}

// Called from ageUp() every year c.onAnkleMonitor is true - a real curfew
// risk instead of the monitor being pure flavor: most years it just ticks
// down, but a violation adds time back on.
export function tickAnkleMonitor(c: Character): void {
  if (!c.onAnkleMonitor) return;

  if (random() < 0.08) {
    c.stats.happiness = clamp(c.stats.happiness - 8);
    const extra = randomInt(1, 2);
    c.monitorYearsLeft = (c.monitorYearsLeft ?? 0) + extra;
    c.yearLog.push(`You violated curfew on the monitor. ${extra} more year${extra === 1 ? "" : "s"} added.`);
    return;
  }

  c.monitorYearsLeft = (c.monitorYearsLeft ?? 1) - 1;
  if (c.monitorYearsLeft <= 0) {
    c.onAnkleMonitor = false;
    c.monitorYearsLeft = undefined;
    c.yearLog.push("Your ankle monitor came off. You're clear.");
  } else {
    c.yearLog.push(`${c.monitorYearsLeft} year${c.monitorYearsLeft === 1 ? "" : "s"} left on the monitor.`);
  }
}

// Called from ageUp() every non-jail year - a real juvenile record seals
// itself on the character's 18th birthday instead of needing the adult
// path's 7 clean years.
export function tickJuvenileRecordClear(c: Character): void {
  if (c.criminalRecord && c.isJuvenileRecord && c.age >= 18) {
    c.criminalRecord = false;
    c.isJuvenileRecord = false;
    c.recordCleanYears = 0;
    c.yearLog.push("Your juvenile record was sealed on your 18th birthday.");
  }
}

// Called from ageUp() every year a record exists and the character isn't
// incarcerated - counts from release, not from conviction, since the loop
// naturally doesn't run this while c.inJail is true.
export function tickRecordClock(c: Character): void {
  if (c.criminalRecord) {
    c.recordCleanYears = (c.recordCleanYears ?? 0) + 1;
  }
}

export function canPetitionExpungement(c: Character): boolean {
  return (c.criminalRecord ?? false) && (c.recordCleanYears ?? 0) >= EXPUNGEMENT_ELIGIBLE_YEARS;
}

export function petitionExpungement(c: Character): boolean {
  if (!canPetitionExpungement(c) || c.money < EXPUNGEMENT_FEE) return false;
  c.money -= EXPUNGEMENT_FEE;
  const chance = clamp(0.6 + (c.stats.smarts - 50) / 300, 0.3, 0.9);
  const success = random() < chance;
  if (success) {
    c.criminalRecord = false;
    c.recordCleanYears = 0;
    c.yearLog.push("Your record was expunged. A clean slate.");
  } else {
    c.yearLog.push("Your expungement petition was denied. You can try again next year.");
  }
  return success;
}

export { EXPUNGEMENT_FEE, EXPUNGEMENT_ELIGIBLE_YEARS };
