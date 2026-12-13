import { Character, Gender, LifeEvent, RegionKey, Relationship } from "../types";
import { clamp, randomInt } from "./util";
import { SKILL_TALENT, talentMult } from "./character";
import { easeStress, gainFitness, medicalBill } from "./health";
import { addPerson, randomGender } from "./people";
import { buildCasualPregnancyEvent } from "./casual";
import { markAffair, discoveryEvent } from "./affair";
import { changeStat } from "./stats";
import {
  Party,
  assistedCarrier,
  buildPregnancyEvent,
  canConceive,
  conceptionChance,
  playerParty,
  startPregnancy,
} from "./intimacy";
import { randomFirstName, randomLastName } from "../data/names";
import { getRegion } from "../data/regions";
import {
  VenueKey,
  VENUES,
  LessonDef,
  LESSONS,
  VacationKey,
  VACATIONS,
  ConceptionMethod,
  CONCEPTION_METHODS,
  STERILIZATION_COST,
  DOCTOR_COST,
} from "../data/activities";

import { random, nowMs } from "./rng";
// Local relationship lookups, same reasoning as engine/relationships.ts's own
// local hasPartner() - the engine doesn't import from data/events/helpers.ts
// (that file is for event *content*, which imports the engine, not the other
// way around).
function partner(c: Character): Relationship | undefined {
  return c.relationships.find((r) => r.type === "partner" && r.alive);
}
function hasPartner(c: Character): boolean {
  return partner(c) !== undefined;
}
function children(c: Character): Relationship[] {
  return c.relationships.filter((r) => r.type === "child" && r.alive);
}
function mother(c: Character): Relationship | undefined {
  return c.relationships.find((r) => r.type === "mother" && r.alive);
}
function father(c: Character): Relationship | undefined {
  return c.relationships.find((r) => r.type === "father" && r.alive);
}

function randomCandidateName(region: RegionKey | undefined, gender: Gender): string {
  return `${randomFirstName(gender, region)} ${randomLastName(region)}`;
}

// ---------- Venues ----------

export function applyVenue(c: Character, key: VenueKey): void {
  const def = VENUES.find((v) => v.key === key);
  if (!def) return;
  const legalAges = getRegion(c.originRegion).legalAges;
  const minAge =
    key === "bar" || key === "club" ? legalAges.drinking : key === "casino" ? legalAges.gambling : def.minAge;
  if (c.age < minAge) {
    c.yearLog.push(`You're too young for the ${def.label.toLowerCase()}.`);
    return;
  }
  if (def.cost > 0 && c.money < def.cost) {
    c.yearLog.push(`You couldn't afford the ${def.label.toLowerCase()}.`);
    return;
  }
  if (def.cost > 0) c.money -= def.cost;

  switch (key) {
    case "gym":
      c.stats.health = clamp(c.stats.health + 5);
      c.stats.looks = clamp(c.stats.looks + 2);
      c.stats.happiness = clamp(c.stats.happiness - 1);
      gainFitness(c, 10);
      easeStress(c, 4);
      c.yearLog.push("You hit the gym.");
      break;
    case "library":
      c.stats.smarts = clamp(c.stats.smarts + 5);
      c.stats.happiness = clamp(c.stats.happiness - 1);
      c.yearLog.push("You spent the afternoon at the library.");
      break;
    case "park":
      c.stats.happiness = clamp(c.stats.happiness + 4);
      c.stats.health = clamp(c.stats.health + 2);
      gainFitness(c, 4);
      easeStress(c, 6);
      c.yearLog.push("You spent a relaxing day at the park.");
      break;
    case "beach":
      c.stats.happiness = clamp(c.stats.happiness + 5);
      c.stats.looks = clamp(c.stats.looks + 1);
      c.stats.health = clamp(c.stats.health + 1);
      gainFitness(c, 3);
      easeStress(c, 8);
      c.yearLog.push("You caught some sun at the beach.");
      break;
    case "worship":
      c.stats.happiness = clamp(c.stats.happiness + 3);
      easeStress(c, 6);
      c.yearLog.push("You spent time at your place of worship. A moment of peace.");
      break;
    case "museum":
      c.stats.smarts = clamp(c.stats.smarts + 4);
      c.stats.happiness = clamp(c.stats.happiness + 2);
      c.yearLog.push("You spent the day at the museum.");
      break;
    case "movies":
      c.stats.happiness = clamp(c.stats.happiness + 6);
      easeStress(c, 5);
      c.yearLog.push("You caught a movie.");
      break;
    case "mall":
      c.stats.looks = clamp(c.stats.looks + 4);
      c.stats.happiness = clamp(c.stats.happiness + 3);
      c.yearLog.push("You went on a shopping spree at the mall.");
      break;
    case "concert":
      c.stats.happiness = clamp(c.stats.happiness + 10);
      c.stats.health = clamp(c.stats.health - 1);
      easeStress(c, 8);
      c.yearLog.push("You went to a concert. Ears ringing, worth every penny.");
      break;
    case "spa":
      c.stats.happiness = clamp(c.stats.happiness + 8);
      c.stats.health = clamp(c.stats.health + 3);
      c.stats.looks = clamp(c.stats.looks + 3);
      easeStress(c, 16);
      c.yearLog.push("You spent the day at the spa.");
      break;
    case "bar": {
      c.stats.happiness = clamp(c.stats.happiness + 5);
      c.stats.health = clamp(c.stats.health - 2);
      const roughNight = random() < 0.15;
      if (roughNight) {
        c.stats.happiness = clamp(c.stats.happiness - 4);
        c.stats.health = clamp(c.stats.health - 3);
        c.yearLog.push("You went to the bar. Rough hangover the next day.");
      } else {
        c.yearLog.push("You had a good night at the bar.");
      }
      break;
    }
    case "club":
      c.stats.happiness = clamp(c.stats.happiness + 7);
      c.stats.health = clamp(c.stats.health - 3);
      c.yearLog.push("You danced the night away at the club.");
      break;
    case "casino": {
      const win = random() < 0.45;
      if (win) {
        const payout = Math.round((def.cost * randomInt(12, 30)) / 10);
        c.money += payout;
        c.stats.happiness = clamp(c.stats.happiness + 10);
        c.yearLog.push(`You hit it big at the casino. +$${payout.toLocaleString()}.`);
      } else {
        c.stats.happiness = clamp(c.stats.happiness - 4);
        c.yearLog.push("You lost it all at the casino.");
      }
      break;
    }
  }
}

export function visitDoctor(c: Character): void {
  const cost = medicalBill(c, DOCTOR_COST);
  if (c.money < cost) {
    c.yearLog.push(`You couldn't afford a doctor's visit ($${cost.toLocaleString()}).`);
    return;
  }
  c.money -= cost;
  if (c.age >= 40) (c.ageing ??= { frailty: 0, living: "own", falls: 0, beats: [] }).screen = c.age; // a doctor's check-up counts as a screening
  const gain = c.stats.health < 60 ? 10 : 6;
  c.stats.health = clamp(c.stats.health + gain);
  const found = (c.conditions ?? []).filter((x) => !x.treated).length;
  c.yearLog.push(
    found > 0
      ? `You saw the doctor for a checkup. They flagged ${found} thing${found > 1 ? "s" : ""} worth treating - see Health. -$${cost.toLocaleString()}`
      : `You visited the doctor for a checkup. All good. -$${cost.toLocaleString()}`,
  );
}

// ---------- Lessons ----------

export function takeLesson(c: Character, key: LessonDef["key"]): void {
  const def = LESSONS.find((l) => l.key === key);
  if (!def) return;
  if (c.age < def.minAge) {
    c.yearLog.push(`You're too young for ${def.label.toLowerCase()}.`);
    return;
  }
  if (c.money < def.cost) {
    c.yearLog.push(`You couldn't afford ${def.label.toLowerCase()}.`);
    return;
  }
  c.money -= def.cost;
  const skills = c.skills ?? {};
  const breakthrough = random() < 0.1;
  const gain = Math.round((randomInt(8, 15) + (breakthrough ? 5 : 0)) * talentMult(c, SKILL_TALENT[key] ?? "academic"));
  skills[key] = clamp((skills[key] ?? 0) + gain);
  c.skills = skills;
  c.stats.happiness = clamp(c.stats.happiness + 2);
  c.yearLog.push(
    breakthrough
      ? `You took ${def.label.toLowerCase()} and had a real breakthrough.`
      : `You took ${def.label.toLowerCase()}. Getting better at it.`,
  );
}

// ---------- Dating ----------

export type DatingCandidate = { name: string; vibe: string; appeal: number; gender: Gender };

// Adult dating apps/blind dates only ever produce adults, close in age.
function partnerAgeFor(c: Character): number {
  return Math.max(18, c.age + randomInt(-5, 6));
}

const VIBES = [
  "Funny and a little chaotic",
  "Quiet but thoughtful",
  "Way too into fitness",
  "Talks about their job nonstop",
  "Genuinely kind",
  "Has strong opinions about pizza toppings",
  "Still figuring things out",
  "Confident to a fault",
  "Into astrology, unfortunately",
  "The type to text good morning every day",
];

export function generateDatingCandidates(region?: RegionKey): DatingCandidate[] {
  return Array.from({ length: 3 }, () => {
    const gender = randomGender();
    return {
    name: randomCandidateName(region, gender),
    gender,
    vibe: VIBES[randomInt(0, VIBES.length - 1)],
    appeal: randomInt(40, 95),
    };
  });
}

export function pursueDatingCandidate(c: Character, candidate: DatingCandidate): void {
  if (c.age < 18) {
    c.yearLog.push("You're too young to date yet.");
    return;
  }
  if (hasPartner(c)) {
    c.yearLog.push("You're already seeing someone.");
    return;
  }
  const chance = clamp(0.3 + candidate.appeal / 150 + (c.social ? c.social.fame / 500 : 0), 0.2, 0.9);
  const matched = random() < chance;
  if (matched) {
    addPerson(c, {
      type: "partner",
      name: candidate.name,
      age: partnerAgeFor(c),
      gender: candidate.gender,
      level: randomInt(55, 75),
    });
    c.stats.happiness = clamp(c.stats.happiness + 12);
    c.yearLog.push(`You matched with ${candidate.name}, and it actually went somewhere.`);
  } else {
    c.stats.happiness = clamp(c.stats.happiness - 2);
    c.yearLog.push(`You met up with ${candidate.name}, but there was no spark.`);
  }
}

export function goOnBlindDate(c: Character): void {
  if (c.age < 18) {
    c.yearLog.push("You're too young to date yet.");
    return;
  }
  if (hasPartner(c)) {
    c.yearLog.push("You're already seeing someone.");
    return;
  }
  const blindGender = randomGender();
  const name = randomCandidateName(c.originRegion, blindGender);
  const goesWell = random() < 0.45;
  if (goesWell) {
    addPerson(c, { type: "partner", name, age: partnerAgeFor(c), gender: blindGender, level: 60 });
    c.stats.happiness = clamp(c.stats.happiness + 10);
    c.yearLog.push(`Your blind date with ${name} actually clicked.`);
  } else {
    c.stats.happiness = clamp(c.stats.happiness - 3);
    c.yearLog.push("Your blind date was painfully awkward. Never again.");
  }
}

// A real "use protection?" screen first, chained the same way crime.ts's
// arrest/trial sequence is - the standing pattern for any player-initiated
// action needing a real multi-step choice. The outcome (caught/not, messy/
// not) is rolled once inside effect() and read back by resultText via a
// closure variable, same reasoning as buildTrialEvent's `convicted`.
export function hookup(c: Character): LifeEvent | null {
  if (c.age < 18) {
    c.yearLog.push("You're too young for that.");
    return null;
  }
  return buildHookupProtectionEvent(hasPartner(c));
}

function buildHookupProtectionEvent(partnered: boolean): LifeEvent {
  let caught = false;
  let messy = false;

  const resolve = (c: Character, useProtection: boolean): LifeEvent | undefined => {
    // a one-night stranger: rolled with the same fertility model as a partner (about 70% of the
    // time the pairing is one where conception is even possible)
    const me = playerParty(c);
    const strangerBio = random() < 0.7 ? (me.bio === "female" ? "male" : "female") : me.bio;
    const stranger: Party = {
      bio: strangerBio,
      age: Math.max(18, c.age + randomInt(-6, 6)),
      fertility: randomInt(35, 95),
      health: 85,
      sterilized: false,
      onBC: false,
    };
    const gender = strangerBio === "male" ? "male" : "female";
    const mate = partnered ? partner(c) : undefined;
    let person: Relationship | undefined;
    if (partnered && mate) {
      // the secret is real even if the stranger isn't someone you'll see again
      person = addPerson(c, { type: "ex", age: stranger.age, gender, level: 18, fields: { bio: strangerBio } });
      markAffair(c, person);
      changeStat(c, "happiness", 2, "A reckless night");
      changeStat(c, "happiness", -4, `Guilt about ${mate.name.split(" ")[0]}`);
      caught = random() < 0.22;
    } else {
      messy = random() < 0.25;
      c.stats.happiness = clamp(c.stats.happiness + (messy ? -2 : 6));
    }
    if (canConceive(c, me, stranger) && random() < conceptionChance(me, stranger, useProtection ? "condom" : "none")) {
      person ??= addPerson(c, { type: "ex", age: stranger.age, gender, level: 20, fields: { bio: strangerBio } });
      const carrier = me.bio === "female" ? "player" : "partner";
      return buildCasualPregnancyEvent(c, person, carrier, person.name.split(" ")[0]);
    }
    if (caught && person && mate) return discoveryEvent(c, mate, person, "caught");
    return undefined;
  };

  const outcomeText = () =>
    partnered
      ? caught
        ? "You cheated, and it came out."
        : "You cheated, and nobody knows. For now."
      : messy
        ? "Last night was a mistake."
        : "No strings attached. Exactly what you needed.";

  return {
    id: `hookup-protection-${nowMs()}`,
    minAge: 0,
    maxAge: 200,
    text: () => "Before anything happens...",
    choices: [
      {
        label: "Use protection",
        effect: (c) => resolve(c, true),
        resultText: outcomeText,
      },
      {
        label: "Don't use protection",
        effect: (c) => resolve(c, false),
        resultText: outcomeText,
      },
    ],
  };
}

// ---------- Fertility ----------

export function toggleBirthControl(c: Character): void {
  c.usingBirthControl = !c.usingBirthControl;
  c.yearLog.push(c.usingBirthControl ? "You started using birth control." : "You stopped using birth control.");
}

export function getSterilized(c: Character): void {
  if (c.sterilized) {
    c.yearLog.push("You're already sterilized.");
    return;
  }
  if (c.money < STERILIZATION_COST) {
    c.yearLog.push("You couldn't afford the procedure.");
    return;
  }
  c.money -= STERILIZATION_COST;
  c.sterilized = true;
  c.yearLog.push(
    `You got ${c.gender === "male" ? "a vasectomy" : c.gender === "female" ? "a tubal ligation" : "a sterilization procedure"}. A permanent decision, and you're at peace with it.`,
  );
}

export function tryConception(c: Character, method: ConceptionMethod): void {
  const def = CONCEPTION_METHODS.find((m) => m.key === method);
  if (!def) return;
  if (c.age < 18) {
    c.yearLog.push("You're too young for that.");
    return;
  }
  if (c.pregnancy) {
    c.yearLog.push("You're already expecting.");
    return;
  }
  const p = partner(c);
  const carrier = assistedCarrier(c, p && p.alive ? p : undefined, method === "surrogacy");
  if (!carrier) {
    c.yearLog.push("With your situation, that would take a partner who can carry the baby - or a surrogate.");
    return;
  }
  if (carrier.carrier === "player" && c.sterilized) {
    c.yearLog.push("That's not possible after being sterilized.");
    return;
  }
  if (c.money < def.cost) {
    c.yearLog.push(`You couldn't afford ${def.label}.`);
    return;
  }
  c.money -= def.cost;
  const success = random() < def.successChance;
  if (success) {
    startPregnancy(c, {
      carrier: carrier.carrier,
      carrierId: carrier.carrier === "partner" ? carrier.r?.id : undefined,
      otherParentId: p?.id,
      plan: "keep",
    });
    c.stats.happiness = clamp(c.stats.happiness + 20);
    c.yearLog.push(
      `${def.label} worked. ${carrier.carrier === "player" ? "You're expecting." : carrier.carrier === "partner" ? "Your partner is expecting." : "Your surrogate is expecting."} -$${def.cost.toLocaleString()}`,
    );
  } else {
    c.stats.happiness = clamp(c.stats.happiness - 6);
    c.yearLog.push(`${def.label} didn't work this time. -$${def.cost.toLocaleString()}`);
  }
}

// ---------- Vacations ----------

export function takeVacation(c: Character, key: VacationKey): void {
  const def = VACATIONS.find((v) => v.key === key);
  if (!def) return;
  if (c.money < def.cost) {
    c.yearLog.push(`You couldn't afford the ${def.label.toLowerCase()}.`);
    return;
  }
  c.money -= def.cost;

  const boost = key === "weekend" ? 6 : key === "beach" ? 12 : 18;
  c.stats.happiness = clamp(c.stats.happiness + boost);
  c.stats.health = clamp(c.stats.health + Math.round(boost / 3));
  easeStress(c, boost * 2);

  const family = [partner(c), ...children(c), mother(c), father(c)].filter(
    (r): r is Relationship => r !== undefined,
  );
  if (family.length > 0) {
    family.forEach((r) => (r.level = clamp(r.level + 8)));
    c.yearLog.push(`You took a ${def.label.toLowerCase()} with your family. Everyone needed it.`);
  } else {
    c.yearLog.push(`You took a ${def.label.toLowerCase()}.`);
  }
}
