import { Ancestor, Character, EventChoice, Gender, LifeEvent, Personality, Relationship, Talents, WealthClass, WorldState } from "../types";
import { registerDecision, queueDecision, finishDecision } from "./decisionQueue";
import { changeStat } from "./stats";
import { clamp } from "./util";
import { livingIndex } from "./where";
import { money } from "./personMemory";
import { remember } from "./memory";
import { ageOf } from "./people";
import { createCharacter } from "./lifeEngine";
import { rollPersonality, rollTalents } from "./character";
import { CLASS_ORDER } from "../data/traits";
import { randomFirstName } from "../data/names";
import { ambitionDef } from "./ambitions";

import { random } from "./rng";
// Legacy (v2.22): when a life ends you can carry on as the next generation. The estate you left
// becomes the heir's money, your temperament and talents echo down, and the family you built
// (or wrecked) is the one they're born into.

const eventFor = (id: string, text: string, choices: EventChoice[]): LifeEvent => ({ id, minAge: 0, maxAge: 999, who: "", logText: () => "", text: () => text, choices });
const li = (c: Character) => livingIndex(c.originRegion);

export const ordinal = (n: number) => (n % 100 >= 11 && n % 100 <= 13 ? `${n}th` : `${n}${["th", "st", "nd", "rd"][n % 10 > 3 ? 0 : n % 10]}`);

// ------------------------------------------------------------------ who can carry on

export type Heir = { rel: Relationship; age: number; inherited: number; pending: boolean };

// A living child who wasn't given up for adoption. `pending` marks one who got nothing because the will went elsewhere.
export function heirsOf(c: Character): Heir[] {
  const est = c.estate;
  const kids = c.relationships.filter((r) => r.alive && r.type === "child" && r.status !== "placed");
  // no child left to carry it on: a grown grandchild can
  const grown = c.relationships.filter((r) => r.alive && r.type === "grandchild" && !r.hidden && ageOf(c, r) >= 18);
  const pool = kids.length ? kids : grown.some((r) => !r.grand?.great) ? grown.filter((r) => !r.grand?.great) : grown;
  return pool
    .map((r) => {
      const line = est?.lines.find((l) => l.name === r.name);
      return { rel: r, age: ageOf(c, r), inherited: line?.amount ?? 0, pending: !line };
    })
    .sort((a, b) => b.rel.level - a.rel.level);
}

// ------------------------------------------------------------------ the record

export function ancestorOf(c: Character): Ancestor {
  return {
    name: `${c.firstName} ${c.lastName}`,
    gender: c.gender,
    age: c.age,
    cause: c.causeOfDeath,
    net: Math.max(0, c.estate?.gross ?? 0),
    job: c.job?.title,
    kids: c.relationships.filter((r) => r.type === "child").length,
    ambitions: (c.ambitionsDone ?? []).map((k) => ambitionDef(k)?.name ?? k),
    fame: Math.round(c.social?.fame ?? 0),
    time: c.under?.timeServed ?? 0,
    kingpin: (c.ambitionsDone ?? []).includes("kingpin"),
  };
}

export function lineOf(c: Character): Ancestor[] {
  return [ancestorOf(c), ...(c.legacy?.ancestors ?? [])].slice(0, 6);
}

// ------------------------------------------------------------------ what the heir is born into

function classFor(c: Character, heir: Heir): WealthClass {
  const w = heir.rel.wealth ?? 40;
  const base = w < 21 ? 0 : w < 41 ? 1 : w < 60 ? 2 : w < 80 ? 3 : 4;
  const real = heir.inherited / li(c);
  // a big inheritance sets a floor under the household, and tops up one that was already comfortable
  const floor = real >= 2_000_000 ? 4 : real >= 750_000 ? 3 : real >= 150_000 ? 2 : real >= 40_000 ? 1 : 0;
  let idx = Math.max(base, floor);
  if (real >= 150_000 && base >= 2) idx += 1;
  return CLASS_ORDER[Math.min(4, idx)];
}

const blend = (parent: number, fresh: number, share = 0.4) => clamp(Math.round(parent * share + fresh * (1 - share)), 0, 100);

function inheritedPersonality(from: Personality | undefined): Personality {
  const fresh = rollPersonality();
  if (!from) return fresh;
  return { o: blend(from.o, fresh.o), c: blend(from.c, fresh.c), e: blend(from.e, fresh.e), a: blend(from.a, fresh.a), n: blend(from.n, fresh.n) };
}

function inheritedTalents(from: Talents | undefined): Talents {
  const fresh = rollTalents();
  if (!from) return fresh;
  const out = { ...fresh };
  for (const k of Object.keys(fresh) as (keyof Talents)[]) out[k] = blend(from[k] ?? fresh[k], fresh[k], 0.35);
  return out;
}

const gran = (g: Gender) => (g === "male" ? "grandfather" : g === "female" ? "grandmother" : "grandparent");

// Build the next life. Returns null if the chosen heir doesn't exist.
export function continueFamilyLine(c: Character, heirId: string): Character | null {
  const heir = heirsOf(c).find((h) => h.rel.id === heirId);
  if (!heir) return null;
  const prev = ancestorOf(c);
  const generation = (c.legacy?.generation ?? 1) + 1;
  const ancestors = lineOf(c);
  const r = random();
  const gender: Gender = r < 0.49 ? "female" : r < 0.98 ? "male" : "nonbinary";
  const surname = heir.rel.name.split(" ").slice(-1)[0] || c.lastName;
  const cls = classFor(c, heir);
  const region = c.originRegion ?? "us";
  const next = createCharacter(randomFirstName(gender, region), surname, gender, region, undefined, {
    wealthClass: cls,
    birthCity: c.birthCity,
    personality: inheritedPersonality(c.personality),
    talents: inheritedTalents(c.talents),
    quirks: undefined,
  });
  // the heir is the parent; their situation sets the household
  const parentId = heir.rel.gender === "male" ? "father" : "mother";
  const p = next.relationships.find((x) => x.id === parentId);
  if (p) {
    p.name = heir.rel.name;
    p.gender = heir.rel.gender;
    p.bornOffset = -clamp(heir.age, 22, 46);
    if (heir.rel.job && heir.rel.job !== "Retired" && heir.rel.job !== "Student") p.job = heir.rel.job;
    if (heir.rel.traits?.length) p.traits = [...heir.rel.traits];
    p.wealth = Math.max(p.wealth ?? 0, heir.rel.wealth ?? 0);
  }
  // money handed down: a share goes into a trust that pays out at 18
  const trust = Math.round(heir.inherited * 0.4);
  next.legacy = { generation, ancestors, inherited: heir.inherited, trust };
  const first = ancestors[0];
  next.yearLog = [`You were born, ${ordinal(generation)} generation of the ${surname} family. ${first.name}, your ${gran(first.gender)}, lived to ${first.age}.`];
  next.fullLog = [{ age: 0, text: `Born into the ${surname} family: the ${ordinal(generation)} generation. Your ${gran(first.gender)} ${first.name.split(" ")[0]} lived to ${first.age}${first.net > 0 ? ` and left ${money(first.net)}` : ""}.` }];
  remember(next, "legacy_born", `Born into the ${surname} family, ${ordinal(generation)} generation. ${prev.name} left ${prev.net > 0 ? money(prev.net) : "little behind"}.`, "Family", { who: parentId });
  void prev;
  return next;
}

// ------------------------------------------------------------------ growing up in its shadow

export function legacyNote(c: Character): string | null {
  const l = c.legacy;
  if (!l) return null;
  const a = l.ancestors[0];
  const bits: string[] = [];
  if (a.net >= 1_000_000 * li(c)) bits.push("a name that opens doors");
  else if (a.net >= 100_000 * li(c)) bits.push("a family with something put by");
  else if (a.net <= 0) bits.push("a family that left nothing but stories");
  if (a.kingpin) bits.push("a name people lower their voices for");
  else if ((a.time ?? 0) >= 3) bits.push("a story about a family member who did time, told in two different versions");
  if (a.fame >= 40) bits.push("people who've heard of you before you've done anything");
  if (a.ambitions.length) bits.push(`${a.name.split(" ")[0]}'s ${a.ambitions[0].toLowerCase()} ambition to live up to`);
  return bits.length ? `You grew up with ${bits.join(", ")}.` : null;
}

export function tickLegacy(c: Character, _world: WorldState): void {
  const l = c.legacy;
  if (!l || c.inJail) return;
  if (c.age >= 18 && l.trust > 0 && !l.trustPaid) {
    l.trustPaid = true;
    c.money += l.trust;
    c.yearLog.push(`${l.ancestors[0].name.split(" ")[0]}'s trust pays out: ${money(l.trust)}. It's the first time anyone has handed you a number that size.`);
    remember(c, "trust_paid", `Came into ${money(l.trust)} from ${l.ancestors[0].name}'s trust.`, "Money");
  }
  if (c.age >= 17 && c.age <= 21 && !l.asked && !(c.decisions ?? []).some((d) => d.kind === "lgName")) {
    l.asked = true;
    queueDecision(c, { kind: "lgName" });
  }
}

registerDecision("lgName", (c, _w, d) => {
  const l = c.legacy;
  if (!l) return null;
  const a = l.ancestors[0];
  const first = a.name.split(" ")[0];
  const big = a.net >= 500_000 * li(c) || a.fame >= 40;
  let result = "";
  const done = (cc: Character) => finishDecision(cc, d.id);
  const choices: EventChoice[] = [
    {
      label: "Carry the family name", sublabel: big ? "Doors open. Expectations come with them." : "Be what they were proud of",
      effect: (cc) => {
        if (cc.legacy) cc.legacy.choice = "name";
        cc.stress = clamp((cc.stress ?? 25) + 5);
        changeStat(cc, "happiness", 3, "Belonging to something");
        if (big) { cc.money += Math.round(8_000 * li(cc)); }
        remember(cc, "lg_name", `You decided to live up to the ${cc.lastName} name.`, "Family", { unique: true });
        result = big ? `A friend of ${first}'s sent a card, and a cheque inside it. "Your grandparent would have wanted you to have a start." You can feel everyone watching what you do with it.` : `You started signing things with the full name. It felt like putting on someone's good coat, a size too big.`;
        done(cc);
      },
      resultText: () => result,
    },
    {
      label: "Make your own way", sublabel: "Nobody gets to say you were handed it",
      effect: (cc) => {
        if (cc.legacy) cc.legacy.choice = "own";
        changeStat(cc, "happiness", 5, "Doing it your way");
        cc.stress = clamp((cc.stress ?? 25) - 3);
        const rel = cc.relationships.find((r) => r.id === "mother" || r.id === "father");
        if (rel) rel.level = clamp(rel.level - 4);
        remember(cc, "lg_own", `You decided to build a life that was yours, not ${first}'s.`, "Family", { unique: true });
        result = `You told the family you'd rather be known for something you did. Your parent went quiet, then said "good". It took them a day to mean it.`;
        done(cc);
      },
      resultText: () => result, tone: "good",
    },
  ];
  if (l.trust > 0 && big) {
    const give = Math.round(l.trust / 2);
    choices.push({
      label: `Give half the trust away (${money(give)})`, sublabel: "Do something with a name that size",
      effect: (cc) => {
        cc.givingTotal = (cc.givingTotal ?? 0) + give;
        l.trust = Math.max(0, l.trust - give);
        changeStat(cc, "happiness", 6, "Giving");
        remember(cc, "lg_gave", `You gave away half of ${first}'s trust before you'd touched it.`, "Money", { unique: true });
        result = `You signed it over in a solicitor's office that smelled of carpet. ${give > 20000 ? "Somebody's roof got fixed." : "It wasn't nothing."}`;
        done(cc);
      },
      resultText: () => result, tone: "good",
    });
  }
  return eventFor(`lgname-${d.id}`, `You're nearly grown, and the ${c.lastName} name has been around longer than you have. ${first} ${a.net > 0 ? `left ${money(a.net)}` : "left stories more than money"}${a.job ? ` and was a ${a.job.toLowerCase()}` : ""}. People mention it when they meet you.`, choices);
});
