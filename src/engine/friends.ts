import type { Character, FriendOrigin, Pal, Relationship, Social } from "../types";
import { clamp, randomInt } from "./util";
import { random } from "./rng";
import { personaOf } from "./persona";
import { addPerson, ageOf } from "./people";
import { remember } from "./memory";
import { noteHistory } from "./personMemory";
import { changeStat } from "./stats";
import { fullTime, weeklyHours } from "./workplace";
import { netWorth } from "./assets";
import { livingIndex, inflation } from "./where";

// Friends as people with lives of their own (alpha.22).
//
// Until now a friend was a number on a list: it went up when you texted and drifted down when you
// didn't. This module gives the circle a shape. Each friend has a ROLE you can feel (the rock, the
// spark, the striver, the confidant, the drifter, the drama), a way you met, and a life that moves
// without you (a wedding, a baby, a divorce, a job loss, a move across the country, a bad patch).
// How much free time you really have decides which friendships survive, and a thin circle costs you:
// loneliness is a state with a history, not a flat -2. The scenes these produce live in friendLife.ts.

export type FriendRole = "rock" | "spark" | "striver" | "confidant" | "drifter" | "drama";

export const ROLE: Record<FriendRole, { word: string; line: string }> = {
  rock: { word: "The rock", line: "Shows up. Doesn't make a thing of it. Would help you move and not mention it again." },
  spark: { word: "The spark", line: "Makes any night an event. Also cancels on you the moment something better comes along." },
  striver: { word: "The striver", line: "Always building something. Loves you, and keeps an eye on where you both are." },
  confidant: { word: "The confidant", line: "The one you tell things to. Says what you need to hear, which isn't always what you asked for." },
  drifter: { word: "The drifter", line: "Hard to pin down and impossible to dislike. Goes quiet for a year and picks up mid-sentence." },
  drama: { word: "The drama", line: "Something is always happening to them. Brilliant company, exhausting on a bad week." },
};

export const ORIGIN: Record<FriendOrigin, { word: string; group: string }> = {
  childhood: { word: "Since you were kids", group: "Friends from way back" },
  school: { word: "From school", group: "The school lot" },
  work: { word: "From work", group: "Work friends" },
  neighbour: { word: "Next door", group: "The neighbours" },
  hobby: { word: "Through a hobby", group: "The club" },
  abroad: { word: "Met abroad", group: "The expats" },
  chance: { word: "Met along the way", group: "Friends you've picked up along the way" },
  online: { word: "Met online", group: "The online crowd" },
};

export const roleOfFriend = (r: Relationship): FriendRole => {
  const p = personaOf(r);
  const score: Record<FriendRole, number> = { rock: 0, spark: 0, striver: 0, confidant: 0, drifter: 0, drama: 0 };
  for (const v of p.values) {
    if (v === "loyalty" || v === "family") score.rock += 2;
    if (v === "fun") score.spark += 2;
    if (v === "freedom") { score.drifter += 2; score.spark += 1; }
    if (v === "ambition" || v === "money") score.striver += 2;
    if (v === "honesty" || v === "faith") score.confidant += 2;
  }
  if (p.temper === "steady" || p.temper === "generous") { score.rock += 1; score.confidant += 1; }
  if (p.temper === "volatile") score.drama += 2;
  if (p.temper === "anxious") score.drama += 1;
  if (p.temper === "proud") score.striver += 1;
  if (p.temper === "guarded") score.drifter += 1;
  if (p.conflict === "withdraws") score.drifter += 1;
  if (p.conflict === "confronts") { score.drama += 1; score.confidant += 1; }
  if (p.conflict === "smooths") score.rock += 1;
  const order: FriendRole[] = ["rock", "confidant", "spark", "striver", "drifter", "drama"];
  return order.reduce((best, k) => (score[k] > score[best] ? k : best), order[0]);
};

export const first = (r: Relationship) => r.name.split(" ")[0];
export const scaleOf = (c: Character) => livingIndex(c.originRegion) * inflation(c);
export const sum = (c: Character, base: number) => Math.max(10, Math.round((base * scaleOf(c)) / 10) * 10);

export function ensureCircle(c: Character): Social {
  c.circle ??= { lonely: 0 };
  c.circle.met ??= {};
  return c.circle;
}

// ------------------------------------------------------------------ who counts

/** A friend you could actually ring: alive, an adult if you are, not cut off. */
export const isPal = (c: Character, r: Relationship): boolean =>
  r.type === "friend" && r.alive && !r.hidden && !r.blocked && r.status !== "estranged" && ageOf(c, r) >= (c.age >= 18 ? 16 : 0);

/** A friendship with some weight in it. */
export const isSolid = (c: Character, r: Relationship): boolean => isPal(c, r) && r.level >= 45 && r.status !== "distant" && !r.rival;

export const pals = (c: Character): Relationship[] => c.relationships.filter((r) => isPal(c, r));
export const solid = (c: Character): Relationship[] => c.relationships.filter((r) => isSolid(c, r));
export const distantPals = (c: Character): Relationship[] => c.relationships.filter((r) => isPal(c, r) && r.status === "distant" && r.level >= 8);

// a person's starting life is read off their id, not the game's dice, so looking at someone (the UI
// calls this while drawing) never changes what happens next
function seeded(id: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) { h ^= id.charCodeAt(i); h = Math.imul(h, 16777619); }
  let a = (h >>> 0) || 1;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export function ensurePal(c: Character, r: Relationship): Pal {
  if (r.pal?.life) return r.pal;
  const met = r.met ?? c.age - 3;
  const how: FriendOrigin = r.pal?.how ?? (met <= 12 ? "childhood" : met <= 22 ? "school" : "chance");
  const A = ageOf(c, r);
  const g = seeded(r.id + "-pal");
  let mate: NonNullable<Pal["life"]>["mate"] = "single";
  let kids = 0;
  const roll = g();
  if (A >= 24) {
    mate = A < 30 ? (roll < 0.5 ? "single" : roll < 0.75 ? "partnered" : "married") : roll < 0.25 ? "single" : roll < 0.4 ? "partnered" : roll < 0.95 ? "married" : "divorced";
    if (mate === "married" && A >= 27) kids = g() < 0.3 ? 0 : g() < 0.5 ? 1 : g() < 0.7 ? 2 : 3;
  }
  r.pal = { ...r.pal, how, life: { mate, kids, since: c.age } };
  return r.pal;
}

export const lifeOf = (c: Character, r: Relationship): NonNullable<Pal["life"]> => (ensurePal(c, r).life ??= { mate: "single", kids: 0 });

// ------------------------------------------------------------------ groups

export type Group = { key: FriendOrigin; name: string; members: Relationship[] };

/** The people you came up with, grouped by where you met them. Three make a group. */
export function groupsOf(c: Character): Group[] {
  const by = new Map<FriendOrigin, Relationship[]>();
  for (const r of c.relationships) {
    if (!isPal(c, r) || r.level < 30 || r.status === "distant" || r.rival) continue;
    const how = ensurePal(c, r).how;
    by.set(how, [...(by.get(how) ?? []), r]);
  }
  const out: Group[] = [];
  for (const [key, members] of by) if (members.length >= 3) out.push({ key, name: ORIGIN[key].group, members: members.sort((a, b) => b.level - a.level) });
  return out.sort((a, b) => b.members.length - a.members.length);
}

// ------------------------------------------------------------------ the time you actually have

/** 0..100: how much of your week is yours. It decides which friendships you can keep up. */
export function freeTime(c: Character): number {
  let t = 80;
  if (fullTime(c)) t -= Math.max(0, weeklyHours(c) - 38) * 1.6;
  else if (c.job || c.partTime) t -= 8;
  if (c.inCollege) t -= 12;
  const kids = c.relationships.filter((r) => r.type === "child" && r.alive && ageOf(c, r) < 6 && !r.adoption).length;
  t -= kids * 14;
  if ((c.stress ?? 25) > 70) t -= 6;
  if (c.inJail) t = 5;
  return clamp(Math.round(t));
}

export const freeWord = (n: number): string => (n >= 70 ? "Plenty of room" : n >= 50 ? "Some room" : n >= 30 ? "Squeezed" : "Almost none");

/** Where you stand, money-wise, as a rough 0-100 (compared with a friend's hidden `wealth`). */
export function standingOf(c: Character): number {
  const nw = netWorth(c) / Math.max(0.3, scaleOf(c));
  return nw < 0 ? 15 : nw < 5000 ? 30 : nw < 30000 ? 45 : nw < 100000 ? 58 : nw < 300000 ? 70 : nw < 1000000 ? 82 : 92;
}

// ------------------------------------------------------------------ words

export const circleWord = (n: number): string => (n >= 6 ? "A full life" : n >= 4 ? "A good circle" : n >= 2 ? "A few people" : n === 1 ? "One person" : "No one close");
export const lonelyWord = (years: number): string => (years >= 5 ? "Isolated" : years >= 3 ? "Lonely" : years >= 1 ? "Drifting" : "Connected");

export function lifeLine(c: Character, r: Relationship): string {
  const L = ensurePal(c, r).life;
  if (!L) return "";
  const bits: string[] = [];
  bits.push(L.mate === "married" ? "Married" : L.mate === "partnered" ? "Seeing someone" : L.mate === "divorced" ? "Divorced" : "Single");
  if (L.kids) bits.push(L.kids === 1 ? "a child" : `${L.kids} kids`);
  if (L.away) bits.push("lives far away");
  if (L.struggle) bits.push(L.struggle === "job" ? "between jobs" : L.struggle === "drink" ? "drinking too much" : L.struggle === "low" ? "in a dark patch" : "short of money");
  return bits.join(", ");
}

export function friendNotes(c: Character, r: Relationship): string[] {
  const pal = ensurePal(c, r);
  const out: string[] = [ORIGIN[pal.how].word];
  if (c.circle?.best === r.id) out.unshift("Your best friend");
  if (pal.stood) out.push("You stood up at their wedding");
  if (pal.godchild) out.push("You're their child's godparent");
  if (pal.staying !== undefined) out.push("On your sofa");
  return out;
}

// ------------------------------------------------------------------ the year

export type LifeEvent = "wedding" | "baby" | "divorce" | "job" | "move" | "crisis";
export type Trigger = { r: Relationship; what: LifeEvent };

/** Friends live their year. Returns the things that happened worth a scene (the biggest first). */
export function tickFriends(c: Character): Trigger[] {
  const out: Trigger[] = [];
  const soc = ensureCircle(c);
  if (c.age < 18) return out;

  const free = freeTime(c);
  const myKids = c.relationships.some((r) => r.type === "child" && r.alive && !r.adoption);

  for (const r of c.relationships) {
    if (!isPal(c, r)) continue;
    const pal = ensurePal(c, r);
    const L = lifeOf(c, r);
    const A = ageOf(c, r);
    const n = first(r);
    const close = r.level >= 45;

    // a sofa guest moves on
    if (pal.staying !== undefined && c.age - pal.staying >= 1) {
      pal.staying = undefined;
      r.level = clamp(r.level + 3);
      if (close) c.yearLog.push(`${n} found a place of their own at last. The sofa is yours again.`);
    }

    // their life moves
    if (A >= 21) {
      let what: LifeEvent | null = null;
      if (L.mate === "single" && A <= 40 && random() < 0.08) { L.mate = "partnered"; if (close) c.yearLog.push(`${n} is seeing someone, and seems happy about it.`); }
      else if (L.mate === "partnered" && random() < 0.2) { L.mate = "married"; what = "wedding"; }
      else if (L.mate === "married" && (L.kids ?? 0) < 3 && A >= 24 && A <= 41 && random() < 0.1) { L.kids = (L.kids ?? 0) + 1; what = "baby"; }
      else if (L.mate === "married" && random() < (A >= 30 && A <= 52 ? 0.03 : 0.012)) { L.mate = "divorced"; what = "divorce"; }
      else if (L.mate === "divorced" && random() < 0.07) { L.mate = "partnered"; }
      if (!what) {
        if (!L.struggle && A < 62) {
          const p = personaOf(r);
          const x = random();
          if (x < 0.032) { L.struggle = "job"; what = "job"; }
          else if (x < 0.032 + (p.values.includes("fun") || p.temper === "volatile" ? 0.02 : 0.007)) { L.struggle = "drink"; L.since = c.age; }
          else if (x < 0.07 + (p.temper === "anxious" ? 0.015 : 0.004)) { L.struggle = "low"; L.since = c.age; }
          else if (!L.away && A < 52 && x > 0.975) { L.away = true; what = "move"; }
        } else if (L.struggle) {
          const years = c.age - (L.since ?? c.age);
          if ((L.struggle === "drink" || L.struggle === "low") && (years === 1 || years === 4) && close) what = "crisis";
          else if (random() < 0.26) {
            if (close) c.yearLog.push(L.struggle === "job" ? `${n} found work again.` : `${n} sounds better lately. Properly better.`);
            L.struggle = undefined;
          }
        }
        if (L.away && !what && random() < 0.02) { L.away = false; if (close) c.yearLog.push(`${n} moved back. It is ridiculously good to have them in the same time zone.`); }
      }
      if (what && close) out.push({ r, what });
      else if (what === "baby" && r.level >= 30) c.yearLog.push(`${n} had a baby.`);
    }

    // keeping up costs time: the friendships you don't tend are the ones the rest of your life crowds out
    const worked = r.yr && r.yr.age === c.age - 1 ? Object.values(r.yr.n).reduce((a, b) => a + b, 0) : 0;
    // old friends pick up where you left off: years of history make a friendship stickier
    if (!worked && r.level >= 55 && r.status !== "distant" && c.age - (r.met ?? c.age) >= 4 && random() < 0.5) r.level = clamp(r.level + 2);
    if (!worked && r.status !== "distant" && r.level < 88) {
      let extra = 0;
      if (L.away) extra += 1;
      if (free < 35) extra += 1;
      if ((L.kids ?? 0) > 0 && !myKids && A < 50) extra += 1;
      if (!(L.kids ?? 0) && myKids) extra += 1;
      if (extra && random() < 0.7) r.level = clamp(r.level - extra);
    }
  }

  // the best friend: whoever it has really come to be
  const best = soc.best ? c.relationships.find((x) => x.id === soc.best) : undefined;
  if (best && !best.alive) {
    changeStat(c, "happiness", -6, "Losing your best friend");
    c.stress = clamp((c.stress ?? 25) + 8);
    c.griefYears = Math.max(c.griefYears ?? 0, 2);
    remember(c, "lost_best_friend", `${best.name}, your best friend, died. Nobody has replaced the phone call.`, "Love", { who: best.name });
    c.yearLog.push(`${first(best)} was your best friend. The quiet where they were is very large.`);
    soc.best = undefined;
  } else if (best && (best.level < 50 || best.status === "distant" || best.status === "estranged")) {
    remember(c, "lost_a_best_friend", `You and ${best.name} used to be inseparable. At some point that stopped.`, "Love", { who: best.name, unique: false });
    soc.best = undefined;
  }
  if (!soc.best) {
    const cand = solid(c).filter((r) => r.level >= 72 && c.age - (r.met ?? c.age - 3) >= 2).sort((a, b) => b.level - a.level)[0];
    if (cand) {
      soc.best = cand.id;
      soc.bestSince = c.age;
      noteHistory(cand, c.age, "Somewhere along the way you became each other's person.", "heart");
      c.yearLog.push(`${first(cand)} has become your best friend, in a way neither of you announced.`);
    }
  }

  // the circle and what it does for you
  const solidN = solid(c).length;
  const e = c.personality?.e ?? 50;
  if (solidN === 0) soc.lonely += 1;
  else soc.lonely = Math.max(0, soc.lonely - 1);
  if (soc.lonely >= 2) {
    const shield = e <= 28 && random() < 0.5; // some people are fine on their own
    if (!shield) {
      c.stress = clamp((c.stress ?? 25) + 3);
      if (soc.lonely >= 3) changeStat(c, "happiness", -2, "Having nobody to call");
      if (soc.lonely >= 5 && random() < 0.5) { c.stats.health = clamp(c.stats.health - 1); c.sanity = clamp((c.sanity ?? 75) - 1); }
    }
  }
  if (solidN >= 3) {
    c.stress = clamp((c.stress ?? 25) - 2);
    if (random() < 0.5) changeStat(c, "happiness", 1, "People who would come");
    if (random() < 0.35) c.network = clamp((c.network ?? 0) + 1);
  }
  return out.sort((a, b) => b.r.level - a.r.level);
}

// ------------------------------------------------------------------ new friends on purpose

const NEW_FRIEND_LINES: Record<FriendOrigin, string[]> = {
  hobby: ["asks if you want to stay for a drink after", "saves you a seat the second week", "remembers your name, which is more than most"],
  neighbour: ["turns out to live two doors down", "offers to take in your parcels", "waves over the fence like they've known you for years"],
  chance: ["laughs at the same thing you do, a beat too early", "says 'we should do this again' and, for once, means it", "has a dog, a van, and strong opinions"],
  online: ["has been in your replies for a month and is exactly as funny in person", "turns out to live ten minutes away"],
  work: ["covers a shift and won't take thanks"], school: ["sits next to you every lecture"], childhood: [], abroad: ["is also eleven thousand kilometres from home"],
};

export function newFriend(c: Character, how: FriendOrigin, level = randomInt(30, 44)): Relationship | null {
  if (c.age < 18) return null;
  const p = addPerson(c, { type: "friend", age: clamp(c.age + randomInt(-8, 8), 18, 85), level });
  p.met = c.age;
  ensurePal(c, p).how = how;
  return p;
}
export const newFriendLine = (how: FriendOrigin): string => {
  const l = NEW_FRIEND_LINES[how];
  return l.length ? l[Math.floor(random() * l.length)] : "is easy to talk to";
};
