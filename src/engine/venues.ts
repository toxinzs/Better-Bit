import type { Character, Relationship } from "../types";
import type { Venue } from "../data/outings";
import { personaOf, type Value } from "./persona";
import { knows } from "./knowing";
import { situationOf } from "./situation";

// Where you take someone matters (interactions overhaul, part 2). Every outing is read against
// who they are: their values and temper (persona), the traits you can see, and what is going on
// with them (ill, old). A loud night out is wonderful for the person who lives for it and a
// long evening for the one who can't stand crowds. Once you know what they care about, you can see
// which places they'd love, and there is a place that is really theirs.

export type TheirVenue = Venue & { theirs?: boolean };

const re = (s: RegExp, v: Venue) => s.test(v.name);
const LOUD = /party|club|concert|festival|karaoke|amusement|arcade|sports game|football|bowling|mall|music/i;
const CALM = /coffee|museum|spa|picnic|walk|library|catch up|brunch|stargaz|candlelit|movie|ice cream|fort|stories|board games|game night|baking|dinner|garden/i;
const ACTIVE = /hike|bike|skating|mini golf|bowling|amusement|sports|getaway|festival|dance/i;
const POSH = /restaurant|candlelit|spa|getaway|birthday dinner/i;
const OUTDOORS = /hike|picnic|walk|bike|park|stargaz|getaway|drive/i;
const ART = /museum|concert|festival|gallery/i;
const FOODY = /dinner|brunch|ice cream|pizza|cook|restaurant|baking|coffee/i;

export function venueScore(c: Character, r: Relationship, v: TheirVenue): number {
  const p = personaOf(r);
  const traits = r.traits ?? [];
  const t = situationOf(c, r);
  const loud = re(LOUD, v), calm = re(CALM, v) && !loud, active = re(ACTIVE, v), posh = re(POSH, v) || v.cost >= 150;
  const outdoors = re(OUTDOORS, v), art = re(ART, v), food = re(FOODY, v);
  const cheap = v.cost <= 20;
  let s = 0;
  p.values.forEach((val: Value, i) => {
    const w = i === 0 ? 1 : 0.6;
    if (val === "fun" && loud) s += w;
    if (val === "freedom" && outdoors) s += w;
    if (val === "faith" && calm) s += w * 0.8;
    if (val === "family" && (calm || food)) s += w * 0.6;
    if (val === "money" && posh) s += w;
    if (val === "honesty" && calm) s += w * 0.7;
    if (val === "ambition" && posh) s += w * 0.5;
    if (val === "loyalty" && calm) s += w * 0.5;
  });
  if (p.temper === "anxious" && loud) s -= 1.5;
  if (p.temper === "guarded" && loud) s -= 1;
  if (p.temper === "proud" && posh) s += 0.6;
  if (p.temper === "volatile" && loud) s += 0.3;
  if (traits.includes("funny") && loud) s += 0.5;
  if (traits.includes("adventurous") && (active || outdoors)) s += 0.8;
  if (traits.includes("anxious") && loud) s -= 1;
  if (traits.includes("frugal") && v.cost >= 100) s -= 1;
  if (traits.includes("frugal") && cheap) s += 0.4;
  if (traits.includes("romantic") && v.partnerOnly) s += 1;
  if (traits.includes("curious") && art) s += 1;
  if (traits.includes("grumpy") && loud) s -= 1;
  if (traits.includes("private") && loud) s -= 0.8;
  if (traits.includes("competitive") && (active || /sports|bowling|mini golf|arcade/i.test(v.name))) s += 0.8;
  if (traits.includes("dramatic") && loud) s += 0.5;
  if (traits.includes("patient") || traits.includes("warm")) s += calm ? 0.3 : 0;
  if (t.has("ill") || t.has("old")) {
    if (active) s -= 1.5;
    if (loud) s -= 1.2;
    if (calm) s += 0.6;
  }
  if (v.theirs) s += 2;
  return Math.max(-2, Math.min(2, Math.round(s)));
}

export const fitMult = (s: number) => [0.55, 0.8, 1, 1.25, 1.5][s + 2];

// You can only read the room once you know them a little.
export function canSeeFit(c: Character, r: Relationship): boolean {
  return knows(c, r, "values") || r.level >= 65;
}

export function venueHint(c: Character, r: Relationship, v: TheirVenue): string | undefined {
  if (v.theirs) return "really them";
  if (!canSeeFit(c, r)) return undefined;
  const s = venueScore(c, r, v);
  return s >= 1 ? "they'd love this" : s <= -1 ? "not really their thing" : undefined;
}

export function fitLine(s: number, theirs: boolean): string {
  if (theirs) return "You picked something that is really them, and {n} noticed.";
  if (s >= 2) return "{n} was in {his} element.";
  if (s === 1) return "{n} took to it.";
  if (s === -1) return "{n} was a good sport about it.";
  if (s <= -2) return "{n} was polite, and clearly counting the minutes.";
  return "";
}

const THEIRS: Record<Value, Venue> = {
  loyalty: { name: "Your usual place", cost: 45, blurb: "Same booth, same order, nobody needed a menu.", meh: "Your booth was taken. You made a new usual.", lvl: [6, 11], hap: [4, 7] },
  ambition: { name: "Celebrate something they've done", cost: 85, blurb: "You raised a glass to a win nobody else had noticed yet.", meh: "The place was too loud to toast properly, so you shouted it.", lvl: [6, 11], hap: [4, 7] },
  freedom: { name: "A drive with no destination", cost: 25, blurb: "Windows down, no plan, no hurry. You found a place you'd never have found on purpose.", meh: "The car overheated. You laughed on the hard shoulder.", lvl: [6, 11], hap: [4, 7] },
  family: { name: "Cook dinner together at home", cost: 30, blurb: "You cooked, they criticised, you both ate too much.", meh: "The sauce split. Takeaway, then.", lvl: [6, 11], hap: [4, 7] },
  money: { name: "Window-shopping downtown", cost: 0, blurb: "You picked out everything you'd buy in another life. It was weirdly relaxing.", meh: "Everything was closed. You walked around anyway.", lvl: [6, 11], hap: [4, 7] },
  honesty: { name: "A long walk and a real talk", cost: 0, blurb: "Two hours, no phones, and the kind of conversation that doesn't come around on purpose.", meh: "Rain cut the walk short. The conversation carried on in a doorway.", lvl: [6, 11], hap: [4, 7] },
  fun: { name: "Their kind of night out", cost: 70, blurb: "You did the thing they love, wholeheartedly, and it was infectious.", meh: "The place was packed, but their energy carried you.", lvl: [6, 11], hap: [4, 7] },
  faith: { name: "Volunteer together", cost: 0, blurb: "A few hours doing something quietly useful. You came away lighter than you expected.", meh: "It was disorganised, but you helped.", lvl: [6, 11], hap: [4, 7] },
};

// A place that is theirs - only offered once you know what they care about.
export function personalVenue(c: Character, r: Relationship): TheirVenue | null {
  if (!knows(c, r, "values")) return null;
  return { ...THEIRS[personaOf(r).values[0]], theirs: true };
}
