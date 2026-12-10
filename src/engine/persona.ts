import type { Relationship } from "../types";

// Who a person actually is (depth phase 1). Until now a person was a name, a job and a couple of
// trait words. A Persona is the rest: what they value, what they want, what they're afraid of, how
// they behave when it gets hard, and one fact about their past. Nothing here is stored: it is read
// off the person's id (and what they are to you), so it is stable for a person's whole life, costs
// no save space, and old saves get it for free.
//
// Everything that makes a person react differently (arcs.ts, interactions, initiative) should ask
// `personaOf(r)` rather than inventing its own idea of "what are they like".

export type Value = "loyalty" | "ambition" | "freedom" | "family" | "money" | "honesty" | "fun" | "faith";
export type Temper = "steady" | "volatile" | "guarded" | "generous" | "anxious" | "proud";
export type Conflict = "confronts" | "withdraws" | "smooths" | "keeps score";

export type Persona = {
  values: [Value, Value];
  temper: Temper;
  conflict: Conflict;
  want: string; // what they're after, in their own terms
  fear: string; // what they're afraid of
  past: string; // one fact about where they come from
  quirk: string; // one thing you'd notice
  secret: string; // something they haven't told you
};

// 32-bit string hash (FNV-1a) and a tiny seeded generator: deterministic, no dependency on the
// game's RNG so reading a persona never changes the course of a life.
function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
function gen(seed: number): () => number {
  let a = seed || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = <T,>(r: () => number, list: readonly T[]): T => list[Math.floor(r() * list.length)];

const VALUES: Value[] = ["loyalty", "ambition", "freedom", "family", "money", "honesty", "fun", "faith"];
const TEMPERS: Temper[] = ["steady", "volatile", "guarded", "generous", "anxious", "proud"];
const CONFLICTS: Conflict[] = ["confronts", "withdraws", "smooths", "keeps score"];

// trait words from data (people.ts TRAITS) nudge the draw so a "grumpy" person isn't generous
const TRAIT_TEMPER: Record<string, Temper> = {
  grumpy: "volatile", dramatic: "volatile", stubborn: "proud", competitive: "proud", private: "guarded",
  generous: "generous", warm: "generous", anxious: "anxious", patient: "steady", curious: "steady",
};
const TRAIT_VALUE: Record<string, Value> = {
  frugal: "money", competitive: "ambition", adventurous: "freedom", flirty: "fun", funny: "fun", loyal: "loyalty",
  romantic: "family", warm: "family", curious: "freedom", stubborn: "honesty",
};

const WANT: Record<Value, string[]> = {
  loyalty: ["to be someone people can count on, and to be counted on back", "to never be the one who left"],
  ambition: ["to be good enough at something that people stop asking who they are", "a bigger title than their father ever had"],
  freedom: ["to answer to nobody", "one long trip with no return date"],
  family: ["a table with everyone at it", "to be a better parent than they had"],
  money: ["a year of savings they never have to touch", "to stop doing sums at the till"],
  honesty: ["to say the true thing out loud and have it be fine", "people who mean what they say"],
  fun: ["a life with more evenings out than in", "to be the reason the night went well"],
  faith: ["to be at peace with how it all turns out", "a place that feels like it was meant"],
};
const FEAR: Record<Temper, string[]> = {
  steady: ["that nothing will ever change", "being the last one left"],
  volatile: ["being made a fool of", "what they'd say if they let it all out"],
  guarded: ["being known and then left", "needing anyone"],
  generous: ["being taken for granted", "running out of things to give"],
  anxious: ["the phone ringing late", "being a burden"],
  proud: ["being pitied", "being ordinary"],
};
const PAST = [
  "grew up above a laundromat, and still can't stand the smell of fabric softener",
  "moved four times before turning twelve",
  "got picked last for everything as a kid, and never let on",
  "lost a parent young, and talks about it as if it were weather",
  "did brilliantly at school and got bored by everything after",
  "nearly emigrated once, and never quite stopped wondering about the other life",
  "played in a band for a summer, and kept the jacket",
  "worked nights all through their twenties and never quite caught up on sleep",
  "gave the family the most trouble, until everyone else caught up",
  "left a long relationship that nobody else thought was bad",
  "spent a year looking after a grandparent, and never regretted a day of it",
  "felt very sure about something once, and was very wrong",
];
const QUIRK = [
  "always has a pen that doesn't work",
  "hums when they're nervous",
  "answers every question with a shorter version of the question",
  "remembers everyone's birthday and nobody's phone number",
  "can't leave a room without straightening something",
  "laughs a half-second before the joke lands",
  "keeps every receipt",
  "calls everyone 'chief' when tired",
  "always arrives ten minutes early, and says it's traffic",
  "writes things on their hand",
  "never sits with their back to a door",
  "will argue about the correct way to load a dishwasher",
];
const SECRET = [
  "ran up far more debt than they ever let on",
  "kept an illness quiet for far longer than they should have",
  "did something years ago that they've never forgiven themselves for",
  "wrote something once and never let anyone read it",
  "thought seriously about moving away, more than once",
  "kept in touch with an estranged relative, in secret",
  "lied about where they went to school, and kept the lie going",
  "gave up something big for you, and never said so",
];

const cache = new Map<string, Persona>();

export function personaOf(r: Pick<Relationship, "id" | "traits" | "type">): Persona {
  const key = `${r.id}|${(r.traits ?? []).join(",")}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const rng = gen(hash(r.id));

  const traitValues = (r.traits ?? []).map((t) => TRAIT_VALUE[t]).filter(Boolean) as Value[];
  const v1 = traitValues[0] ?? pick(rng, VALUES);
  let v2 = pick(rng, VALUES);
  if (v2 === v1) v2 = VALUES[(VALUES.indexOf(v1) + 3) % VALUES.length];
  // family-shaped people care about family a bit more
  const values: [Value, Value] = r.type === "mother" || r.type === "father" || r.type === "child" ? [v1 === "family" ? v2 : "family", v1 === "family" ? "family" : v1] : [v1, v2];
  if (values[0] === values[1]) values[1] = VALUES[(VALUES.indexOf(values[0]) + 1) % VALUES.length];

  const temperFromTrait = (r.traits ?? []).map((t) => TRAIT_TEMPER[t]).find(Boolean);
  const temper = temperFromTrait ?? pick(rng, TEMPERS);
  const conflict: Conflict = temper === "volatile" ? "confronts" : temper === "guarded" ? "withdraws" : temper === "generous" ? "smooths" : temper === "proud" ? "keeps score" : pick(rng, CONFLICTS);

  const persona: Persona = {
    values,
    temper,
    conflict,
    want: pick(rng, WANT[values[0]]),
    fear: pick(rng, FEAR[temper]),
    past: pick(rng, PAST),
    quirk: pick(rng, QUIRK),
    secret: pick(rng, SECRET),
  };
  if (cache.size > 800) cache.clear();
  cache.set(key, persona);
  return persona;
}

export const hasValue = (r: Pick<Relationship, "id" | "traits" | "type">, v: Value): boolean => personaOf(r).values.includes(v);

const VALUE_WORD: Record<Value, string> = {
  loyalty: "Loyal", ambition: "Driven", freedom: "Free-spirited", family: "Family first", money: "Careful with money", honesty: "Blunt", fun: "Fun-loving", faith: "Faithful",
};
const TEMPER_WORD: Record<Temper, string> = {
  steady: "even-tempered", volatile: "quick to flare", guarded: "slow to open up", generous: "generous", anxious: "a worrier", proud: "proud",
};
const CONFLICT_WORD: Record<Conflict, string> = {
  confronts: "Says it to your face.", withdraws: "Goes quiet instead of arguing.", smooths: "Smooths things over, even when they shouldn't.", "keeps score": "Never says it, and never forgets it.",
};

// the one-line read of a person, for the person page and the People list
export function describe(r: Pick<Relationship, "id" | "traits" | "type">): string {
  const p = personaOf(r);
  return `${VALUE_WORD[p.values[0]]} and ${TEMPER_WORD[p.temper]}.`;
}
export const conflictLine = (r: Pick<Relationship, "id" | "traits" | "type">): string => CONFLICT_WORD[personaOf(r).conflict];
