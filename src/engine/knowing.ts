import type { Character, Relationship } from "../types";
import { personaOf } from "./persona";
import { random } from "./rng";

// What you actually know about a person (interactions overhaul). Their persona is fixed from the
// moment they exist, but you don't get it handed over: family you grew up with you already read
// (what they care about, the way they are), everything else you learn by asking, confiding, and
// time spent together. The person page only shows what you've learned.

export type Fact = "values" | "quirk" | "want" | "fear" | "past" | "secret";
export const FACTS: Fact[] = ["values", "quirk", "want", "fear", "past", "secret"];
const FAMILY = ["mother", "father", "sibling", "child", "grandchild"];

export function knows(c: Character, r: Relationship, f: Fact): boolean {
  if ((r.known ?? []).includes(f)) return true;
  const family = FAMILY.includes(r.type);
  const years = c.age - (r.met ?? c.age);
  if (f === "values" || f === "quirk") return family || years >= 3 || r.level >= 70;
  if (f === "secret") return r.level >= 90;
  return false;
}

// the things you could still find out, easiest first
export function unknownFacts(c: Character, r: Relationship, includeSecret = false): Fact[] {
  return (["values", "quirk", "want", "fear", "past"] as Fact[]).concat(includeSecret ? ["secret"] : []).filter((f) => !knows(c, r, f));
}

const cap = (t: string) => t[0].toUpperCase() + t.slice(1);

// the sentence for finding something out (second person, past tense: it goes in their history)
export function factLine(r: Relationship, f: Fact): string {
  const p = personaOf(r);
  const n = r.name.split(" ")[0];
  const g = r.gender ?? "female";
  const he = g === "male" ? "he" : g === "female" ? "she" : "they";
  const him = g === "male" ? "him" : g === "female" ? "her" : "them";
  const be = g === "nonbinary" ? "are" : "is";
  const comes = g === "nonbinary" ? "come" : "comes";
  switch (f) {
    case "values": return `You worked out what ${n} cares about: ${p.values.join(" and ")}.`;
    case "quirk": return `You noticed something about ${n}: ${n} ${p.quirk}.`;
    case "want": return `${n} told you what ${he} ${be} really after: ${p.want}.`;
    case "fear": return `${n} admitted what scares ${him}: ${p.fear}.`;
    case "past": return `${n} told you where ${he} ${comes} from: ${he} ${p.past}.`;
    case "secret": return `${n} told you something ${he} had never said: ${he} ${p.secret}.`;
  }
}

export function learn(c: Character, r: Relationship, f: Fact): string {
  const list = (r.known ??= []);
  if (!list.includes(f)) list.push(f);
  void c;
  return factLine(r, f);
}

// Sometimes a person lets something slip while you're just spending time. More likely the closer you are.
export function maybeLearn(c: Character, r: Relationship, chance = 0.3): string | null {
  if (random() > chance + r.level / 400) return null;
  const left = unknownFacts(c, r, r.level >= 60);
  if (!left.length) return null;
  return learn(c, r, left[Math.floor(random() * left.length)]);
}

export const label = cap;
