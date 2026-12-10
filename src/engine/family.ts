import type { Character, Relationship } from "../types";
import { personaOf } from "./persona";
import { ageOf, addPerson } from "./people";
import { clamp } from "./util";
import { random } from "./rng";
import { conceptionChance, couplePossible, partnerParty, playerParty, startPregnancy } from "./intimacy";
import { moment } from "./arcs";
import { changeStat } from "./stats";
import { randomFirstName, randomLastName } from "../data/names";

// Family planning (love & family slice). Whether someone wants kids is part of who they are
// (their values and temper), you find out in a real conversation, and what you decide together is
// then lived out year by year: trying, waiting, struggling, adopting, saying no. The mechanics of
// conception, pregnancy and birth are in intimacy.ts; this is the part that decides when and why.

export type Stance = "wants" | "open" | "doesnt";

export function kidsStance(r: Relationship): { stance: Stance; why: string } {
  const p = personaOf(r);
  const traits = r.traits ?? [];
  let s = 0.5; // most people, asked young enough, lean towards wanting them
  if (p.values.includes("family")) s += 2;
  if (p.values.includes("loyalty")) s += 0.5;
  if (p.values.includes("faith")) s += 0.5;
  if (p.values.includes("freedom")) s -= 1;
  if (p.values.includes("ambition")) s -= 0.7;
  if (p.values.includes("fun")) s -= 0.5;
  if (p.values.includes("money")) s -= 0.3;
  if (traits.includes("warm") || traits.includes("patient")) s += 0.4;
  if (traits.includes("adventurous") || traits.includes("flirty")) s -= 0.4;
  if (p.temper === "anxious") s -= 0.2;
  if (s >= 1.4) return { stance: "wants", why: p.values.includes("family") ? "has always pictured a house with noise in it" : "has been thinking about it for a while" };
  if (s <= -0.4) return { stance: "doesnt", why: p.values.includes("freedom") ? "can't picture giving up the open road" : p.values.includes("ambition") ? "has a life's work that has to come first" : "has never felt the pull" };
  return { stance: "open", why: "could see it going either way" };
}

export const partnerOf = (c: Character): Relationship | undefined => c.relationships.find((r) => r.type === "partner" && r.alive);
const first = (r: Relationship) => r.name.split(" ")[0];
const childrenAtHome = (c: Character) => c.relationships.filter((r) => r.type === "child" && r.alive && r.status !== "placed");

export function setPlan(c: Character, plan: NonNullable<Character["familyPlan"]>["plan"], r?: Relationship): void {
  c.familyPlan = { plan, since: c.age, tried: 0, withId: r?.id ?? c.familyPlan?.withId };
}

export const planWord = (c: Character): string | null => {
  const fp = c.familyPlan;
  if (!fp) return null;
  switch (fp.plan) {
    case "trying": return fp.tried > 0 ? `Trying for a baby (${fp.tried} ${fp.tried === 1 ? "year" : "years"})` : "Trying for a baby";
    case "later": return "Waiting until the time is right";
    case "never": return "Not having children";
    case "adopt": return "Planning to adopt";
    default: return null;
  }
};

// The yearly part: waiting turns into trying, trying turns into a baby or into a strain.
export function familyTick(c: Character): void {
  const fp = c.familyPlan;
  if (!fp) return;
  const r = partnerOf(c);
  if (!r || (fp.withId && fp.withId !== r.id)) {
    // the person you were planning with is gone: the plan goes with them
    if (fp.plan === "trying" || fp.plan === "later" || fp.plan === "adopt") c.familyPlan = { plan: "open", since: c.age, tried: 0 };
    return;
  }
  if (c.pregnancy) return;
  if (fp.plan === "later" && c.age - fp.since >= 2) {
    fp.plan = "trying";
    fp.since = c.age;
    c.yearLog.push(`You and ${first(r)} decided the time was right. You've started trying for a baby.`);
  }
  if (fp.plan !== "trying") return;
  if (!couplePossible(c, r)) {
    // a baby can't happen on its own for you two: there are other ways in
    fp.plan = "adopt";
    fp.since = c.age;
    c.yearLog.push(`You and ${first(r)} have been thinking about other ways to become a family.`);
    return;
  }
  const me = playerParty(c);
  const them = partnerParty(c, r);
  const odds = 1 - Math.pow(1 - conceptionChance(me, them, "trying"), 4);
  if (random() < odds) {
    const carrier = me.bio === "female" ? "player" : "partner";
    startPregnancy(c, { carrier, carrierId: carrier === "partner" ? r.id : undefined, otherParentId: r.id, plan: "keep" });
    changeStat(c, "happiness", 14, "A baby on the way");
    r.level = clamp(r.level + 8);
    moment(c, r, "baby_wanted", "You'd both wanted this, and it finally happened.", 3);
    c.yearLog.push(`You and ${first(r)} are expecting. After all the planning, it happened. The baby arrives next year.`);
    c.familyPlan = { plan: "open", since: c.age, tried: 0, withId: r.id };
    return;
  }
  fp.tried += 1;
  if (fp.tried >= 2) {
    c.stress = clamp((c.stress ?? 25) + 3);
    changeStat(c, "happiness", -3, "Trying, and nothing yet");
    if (fp.tried === 2) c.yearLog.push(`It's been two years of trying, and nothing. You and ${first(r)} don't talk about it as much as you used to.`);
  }
}

// An adopted child joins the family.
export function adoptChild(c: Character, kind: "infant" | "older", partner?: Relationship): Relationship {
  const gender = random() < 0.5 ? "male" : "female";
  const age = kind === "infant" ? 0 : 4 + Math.floor(random() * 6);
  const kid = addPerson(c, {
    type: "child",
    age,
    name: `${randomFirstName(gender, c.originRegion)} ${c.lastName ?? randomLastName(c.originRegion)}`,
    gender,
    level: kind === "infant" ? 70 : 40,
    fields: { coParent: partner?.id, adopted: true },
  });
  return kid;
}

export const youngChildren = (c: Character): Relationship[] => childrenAtHome(c).filter((k) => ageOf(c, k) <= 1);
