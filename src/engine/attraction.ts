import type { Character, Relationship } from "../types";
import { clamp } from "./util";
import { personaOf, type Value } from "./persona";
import { ageOf } from "./people";
import { compat } from "./dating";

// How they see you. Not a stat on the screen: a private number that depends on what they find attractive
// (which is part of who they are), what you actually bring, and the chemistry between the two of you.
// It decides who says yes when you make a move, and it will grow into more later.

type Weights = { looks: number; smarts: number; money: number; health: number; fame: number };

const TASTE: Record<Value, Weights> = {
  fun: { looks: 0.4, smarts: 0.1, money: 0.1, health: 0.2, fame: 0.2 },
  ambition: { looks: 0.2, smarts: 0.25, money: 0.3, health: 0.05, fame: 0.2 },
  money: { looks: 0.15, smarts: 0.2, money: 0.45, health: 0.1, fame: 0.1 },
  honesty: { looks: 0.2, smarts: 0.45, money: 0.05, health: 0.2, fame: 0.1 },
  loyalty: { looks: 0.2, smarts: 0.25, money: 0.1, health: 0.35, fame: 0.1 },
  family: { looks: 0.2, smarts: 0.2, money: 0.2, health: 0.35, fame: 0.05 },
  faith: { looks: 0.15, smarts: 0.3, money: 0.1, health: 0.35, fame: 0.1 },
  freedom: { looks: 0.35, smarts: 0.2, money: 0.05, health: 0.25, fame: 0.15 },
};

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

const wealth = (c: Character) => clamp((Math.log10(Math.max(1, c.money)) / 6) * 100, 0, 100);

export function attraction(c: Character, r: Relationship): number {
  const p = personaOf(r);
  const w = TASTE[p.values[0]];
  const mine = {
    looks: c.stats.looks,
    smarts: c.stats.smarts,
    money: wealth(c),
    health: c.stats.health,
    fame: clamp(c.social?.fame ?? 0, 0, 100),
  };
  const taste = w.looks * mine.looks + w.smarts * mine.smarts + w.money * mine.money + w.health * mine.health + w.fame * mine.fame;
  // chemistry is a private thing: it doesn't follow from anything you did
  const chemistry = (hash(r.id + "chem") % 29) - 14;
  const gap = Math.abs(ageOf(c, r) - c.age);
  const gapCost = gap > 8 ? (gap - 8) * 2 : 0;
  const spark = r.courtship ? (r.courtship.spark - 45) * 0.45 : 0;
  const fit = r.courtship ? compat(c, r) * 0.6 : 0;
  // a friend sees you a certain way; that doesn't change just because you've known each other longer
  // looks open the door for nearly everyone, whatever they say they value
  const lookEdge = (c.stats.looks - 50) * 0.3;
  return Math.round(clamp(12 + taste * 0.7 + lookEdge + chemistry + spark + fit - gapCost, 0, 100));
}

export function seesYou(n: number): string {
  return n >= 80 ? "Smitten" : n >= 65 ? "Into you" : n >= 50 ? "Interested" : n >= 35 ? "Curious" : n >= 20 ? "Just friendly" : "Not that way";
}
