import type { Character, EventChoice, LifeEvent, Relationship } from "../types";
import { clamp } from "./util";
import { random } from "./rng";
import { changeStat } from "./stats";
import { livingIndex, inflation } from "./where";
import { personaOf, type Value } from "./persona";
import { readiness } from "./dating";
import { kidsStance } from "./family";
import { moment } from "./arcs";
import { uid } from "./people";

// Asking. First the ring (or the decision not to have one), then how you ask, then what they say.
// What they say comes from who they are, what you bought, how you did it, and how things are between you.

const money = (n: number) => `$${Math.round(n).toLocaleString()}`;
const scale = (c: Character) => livingIndex(c.originRegion) * inflation(c);
const first = (r: Relationship) => r.name.split(" ")[0];
const rel = (c: Character, id: string) => c.relationships.find((x) => x.id === id);

type RingDef = { key: string; name: string; cost: number; blurb: string; likes: Value[] };

const RINGS: RingDef[] = [
  { key: "simple", name: "A simple band", cost: 600, blurb: "Plain, sturdy, built to be worn every day.", likes: ["freedom", "money", "honesty"] },
  { key: "vintage", name: "A vintage ring from an estate sale", cost: 1800, blurb: "It's had a life before this one. The jeweller says it has a story.", likes: ["honesty", "faith", "loyalty"] },
  { key: "lab", name: "A lab-grown diamond", cost: 2200, blurb: "Same sparkle, less cost, no questions about where it came from.", likes: ["money", "honesty", "ambition"] },
  { key: "solitaire", name: "A classic solitaire", cost: 3500, blurb: "The one from every film. It does exactly what it says.", likes: ["loyalty", "faith", "family"] },
  { key: "statement", name: "A statement diamond", cost: 12000, blurb: "It catches the light across a room. It is not subtle, and it isn't trying to be.", likes: ["ambition", "fun"] },
];

export const ringsFor = (c: Character, r: Relationship): (RingDef & { price: number })[] => {
  const list = RINGS.map((x) => ({ ...x, price: Math.round(x.cost * scale(c)) }));
  const parent = c.relationships.find((p) => p.alive && (p.type === "mother" || p.type === "father"));
  if (parent) list.unshift({ key: "heirloom", name: `${first(parent)}'s ring`, cost: 0, price: 0, blurb: `${first(parent)} offers it without being asked: "It's been waiting for somebody."`, likes: ["family", "loyalty", "faith"] });
  return list;
};

// how well a ring lands with them, from -0.15 to +0.15
function ringFit(c: Character, r: Relationship): number {
  const ring = r.ring;
  const p = personaOf(r);
  if (!ring) return p.values.includes("freedom") ? 0 : -0.08;
  const def = [...RINGS, { key: "heirloom", likes: ["family", "loyalty", "faith"] as Value[], cost: 0 } as RingDef].find((x) => x.key === ring.key);
  let f = 0;
  if (def) {
    if (def.likes.includes(p.values[0])) f += 0.1;
    else if (def.likes.some((v) => p.values.includes(v))) f += 0.04;
  }
  if (p.values.includes("money") && ring.cost > 8000 * scale(c)) f -= 0.12;
  return clamp(f, -0.15, 0.15);
}

export function proposalChance(c: Character, r: Relationship, style: "quiet" | "big"): number {
  const p = personaOf(r);
  let x = readiness(c, r) + 0.2 + ringFit(c, r);
  if (r.level >= 85) x += 0.08;
  if (style === "big") x += p.temper === "guarded" || p.temper === "anxious" ? -0.2 : p.values.includes("fun") ? 0.1 : 0;
  if (style === "quiet") x += p.temper === "guarded" || p.temper === "anxious" ? 0.06 : 0;
  if (c.familyPlan?.plan === "never" && kidsStance(r).stance === "wants") x -= 0.1;
  if (r.refusedAge !== undefined && c.age - r.refusedAge <= 1) x -= 0.12;
  return clamp(x, 0.1, 0.96);
}

export function canPropose(c: Character, r: Relationship): string | null {
  if (r.type !== "partner" || r.engaged || r.married) return "n/a";
  if (r.level < 55) return "Get closer first";
  if (c.age - (r.met ?? c.age) < 1) return "Be together a year first";
  if (r.refusedAge !== undefined && c.age - r.refusedAge < 1) return "Give it time";
  return null;
}

// step one: the ring
export function ringShopEvent(c: Character, r: Relationship): LifeEvent {
  const n = first(r);
  // you already bought one
  if (r.ring) return askEvent(c, r);
  const choices: EventChoice[] = ringsFor(c, r).map((ring) => ({
    label: ring.name,
    sublabel: `${ring.price > 0 ? money(ring.price) : "Free"} · ${ring.blurb}`,
    disabled: c.money < ring.price,
    effect: (cc: Character) => {
      const rr = rel(cc, r.id) ?? r;
      cc.money -= ring.price;
      rr.ring = { key: ring.key, name: ring.name, cost: ring.price };
      return askEvent(cc, rr);
    },
  }));
  choices.push({ label: "No ring yet, just the question", sublabel: "Some people would rather choose it together", effect: (cc: Character) => { const rr = rel(cc, r.id) ?? r; return askEvent(cc, rr); } });
  choices.push({ label: "Not today", effect: () => {} });
  return {
    id: uid("ring"),
    minAge: 0,
    maxAge: 999,
    who: r.id,
    logText: () => "",
    text: () => `You walk into the jeweller's with no idea what you're doing, and the person behind the counter can tell. "Do you know their style?" they ask, kindly. You think about ${n}'s hands, and what ${n} actually wears.`,
    choices,
  };
}

// step two: how you ask
function askEvent(c: Character, r: Relationship): LifeEvent {
  const n = first(r);
  const big = Math.round(600 * scale(c));
  let result = "";
  const answer = (cc: Character, rr: Relationship, style: "quiet" | "big"): void => {
    if (style === "big") cc.money = Math.max(0, cc.money - big);
    if (random() < proposalChance(cc, rr, style)) {
      rr.engaged = true;
      rr.refusedAge = undefined;
      rr.level = clamp(rr.level + 15);
      changeStat(cc, "happiness", 20, "A yes");
      const ringBit = rr.ring ? ` You'd chosen ${rr.ring.name.charAt(0).toLowerCase()}${rr.ring.name.slice(1)}, and ${n} turned it in the light for a long time.` : ` There was no ring, and ${n} laughed, and said that could be the fun part.`;
      result = style === "big" ? `You did it in front of everyone you could gather. ${n} put both hands over ${n}'s face, and said yes through the fingers. The crowd cheered, and somebody had already started filming.${ringBit}` : `You did it quietly, on an ordinary evening. ${n} didn't say anything for what felt like a year, and then said yes, three times, getting quieter each time.${ringBit}`;
      moment(cc, rr, "proposed", "They said yes.", 5, "Love");
    } else {
      rr.refusedAge = cc.age;
      rr.level = clamp(rr.level - 8);
      changeStat(cc, "happiness", -9, "A not yet");
      result = `${style === "big" ? "You asked, in front of everyone, and " : "You asked, and "}${n} went very still. "I love you," ${n} said, "and I'm not ready." It was a kind way to say a difficult thing, and it didn't help.${rr.ring ? " The ring is still in your pocket." : ""}`;
      moment(cc, rr, "turned_down_proposal", "You asked, and they weren't ready.", -2, "Love");
    }
  };
  return {
    id: uid("ask"),
    minAge: 0,
    maxAge: 999,
    who: r.id,
    logText: () => "",
    text: () => `${r.ring ? `You've got the ring. ` : `You've got nothing but the question. `}Now: how do you ask ${n}?`,
    choices: [
      { label: "Quietly, just the two of you", tone: "good", effect: (cc) => answer(cc, rel(cc, r.id) ?? r, "quiet"), resultText: () => result },
      { label: "Make it a moment", sublabel: money(big), disabled: c.money < big, effect: (cc) => answer(cc, rel(cc, r.id) ?? r, "big"), resultText: () => result },
      { label: "Test the water first", sublabel: "Ask how they feel about marriage", effect: (cc) => {
        const rr = rel(cc, r.id) ?? r;
        const ready = proposalChance(cc, rr, "quiet") + 0.1 > 0.62;
        result = ready ? `You asked ${n}, hypothetically, how ${n} felt about marriage. ${n} grinned and said, "Hypothetically? I'd think about it very seriously." You're fairly sure you've got your answer.` : `You asked ${n}, hypothetically, how ${n} felt about marriage. ${n} thought about it for a long time. "Not never," ${n} said. "Not yet." It wasn't a no. It wasn't a yes.`;
        rr.level = clamp(rr.level + (ready ? 5 : 1));
      }, resultText: () => result },
      { label: "Not yet", effect: () => {} },
    ],
  };
}
