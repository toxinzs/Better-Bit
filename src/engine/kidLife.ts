import type { Character, EventChoice, KidGift, LifeEvent, Parenting, Relationship, WorldState } from "../types";
import { clamp, randomInt } from "./util";
import { random } from "./rng";
import { changeStat } from "./stats";
import { personaOf } from "./persona";
import { ageOf, uid } from "./people";
import { registerDecision, finishDecision, queueDecision } from "./decisionQueue";
import { remember } from "./memory";
import { tell, noteHistory } from "./personMemory";
import { addNews } from "./relatives";
import { partnerNow, ensureUnion, addIssue, apart } from "./union";
import { fullTime, weeklyHours } from "./workplace";
import { first, sum } from "./friends";

// Children as people. A child of yours has a nature (read off their id, so it never changes), a gift,
// and a year-by-year inner life: how seen they feel by you, how they're doing, how school and their
// friends are going. What moves those is what is actually going on in your house (your hours, your
// marriage, your money, your temper) and what you actually do with them, not a stat you press a button on.
// The scenes (kd*) are the moments a parent gets handed: the school calling, the teenager who stops talking,
// the one who leaves. At most one a year, so a child's bad week is a story and not noise.

const money = (n: number) => `$${Math.round(n).toLocaleString()}`;
const rel = (c: Character, id?: string): Relationship | undefined => (id ? c.relationships.find((x) => x.id === id && x.alive) : undefined);
const pick = <T,>(xs: T[]): T => xs[Math.floor(random() * xs.length)];
const pay = (c: Character, n: number) => { c.money -= Math.min(Math.max(0, c.money), n); };
const stressUp = (c: Character, n: number) => { c.stress = clamp((c.stress ?? 25) + n); };
const lv = (r: Relationship, n: number) => { r.level = clamp(r.level + n); };
const he = (r: Relationship) => (r.gender === "male" ? "he" : r.gender === "female" ? "she" : "they");
const him = (r: Relationship) => (r.gender === "male" ? "him" : r.gender === "female" ? "her" : "them");
const his = (r: Relationship) => (r.gender === "male" ? "his" : r.gender === "female" ? "her" : "their");

// ------------------------------------------------------------------ who they are

const GIFTS: KidGift[] = ["music", "sport", "art", "science", "words", "making"];
export const GIFT: Record<KidGift, { word: string; thing: string; job: string }> = {
  music: { word: "music", thing: "the piano", job: "Musician" },
  sport: { word: "sport", thing: "the team", job: "Athlete" },
  art: { word: "drawing and making", thing: "the art club", job: "Designer" },
  science: { word: "how things work", thing: "the science club", job: "Engineer" },
  words: { word: "words and stories", thing: "the writing group", job: "Writer" },
  making: { word: "building things", thing: "the workshop", job: "Carpenter" },
};

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
const draw = (id: string, salt: string): number => (hash(id + salt) % 10000) / 10000;

export const isMine = (r: Relationship): boolean => r.type === "child" && r.alive && r.status !== "placed" && !r.hidden;
export const kidsOf = (c: Character): Relationship[] => c.relationships.filter(isMine);
export const minorsOf = (c: Character): Relationship[] => kidsOf(c).filter((r) => ageOf(c, r) < 18);
export const grownOf = (c: Character): Relationship[] => kidsOf(c).filter((r) => ageOf(c, r) >= 18);

/** A child's growing-up state, made on first sight. Nature comes from the id; the rest starts at a fair middle. */
export function ensureKid(r: Relationship): NonNullable<Relationship["kid"]> {
  const k = (r.kid ??= { smarts: 50, discipline: 50, resent: 0 });
  if (k.mood === undefined) {
    k.mood = 60; k.seen = 55; k.school = clamp(Math.round(30 + k.smarts * 0.5)); k.friends = 45 + Math.round(draw(r.id, "f") * 25);
    k.edge = 15 + Math.round(draw(r.id, "e") * 30);
  }
  if (k.gift === undefined && draw(r.id, "g") < 0.6) k.gift = GIFTS[Math.floor(draw(r.id, "gg") * GIFTS.length)];
  return k;
}
const kd = (r: Relationship) => ensureKid(r) as NonNullable<Relationship["kid"]> & { mood: number; seen: number; school: number; friends: number; edge: number };
const beat = (k: NonNullable<Relationship["kid"]>, key: string) => (k.beats ?? []).includes(key);
const mark = (k: NonNullable<Relationship["kid"]>, key: string) => { k.beats = [...(k.beats ?? []), key]; };

export const parentingOf = (c: Character): Parenting => (c.parenting ??= { warm: 50, firm: 50, beats: [] });
/** Nudge what kind of parent you are. Most choices lean one way or the other. */
export function style(c: Character, warm: number, firm: number): void {
  const p = parentingOf(c);
  p.warm = clamp(p.warm + warm);
  p.firm = clamp(p.firm + firm);
}
/** You were there: time given to this child this year, and a little warmth for it. */
export function credit(c: Character, r: Relationship, pts: number): void {
  const k = ensureKid(r);
  k.time = (k.time ?? 0) + pts;
  style(c, Math.min(2, pts * 0.4), 0);
}

export type ParentKind = "steady" | "soft" | "strict" | "distant";
export function parentKind(c: Character): ParentKind {
  const p = parentingOf(c);
  return p.warm >= 52 && p.firm >= 48 ? "steady" : p.warm >= 52 ? "soft" : p.firm >= 52 ? "strict" : "distant";
}
export const PARENT_WORD: Record<ParentKind, { title: string; line: string }> = {
  steady: { title: "Warm, with limits", line: "They know you love them and they know where the lines are. It is the hardest mix to keep up, and the one that tends to turn out well." },
  soft: { title: "Soft and loving", line: "Easy to talk to and light on rules. They feel safe with you, and sometimes they test how far that goes." },
  strict: { title: "Firm", line: "The rules are clear and they're followed. The warmth can get lost behind them, and kids notice." },
  distant: { title: "Hands-off", line: "Not much structure and not much warmth getting through. Children fill that gap with whatever is nearest." },
};

// ------------------------------------------------------------------ your house, from a child's side

const hasPartner = (c: Character) => { const p = partnerNow(c); return p && ensureUnion(c, p) ? p : undefined; };

/** 0-100: how much of you there is to go round. Hours, a second adult, stress and how many are asking. */
export function attention(c: Character): number {
  let a = 72;
  const hrs = fullTime(c) ? weeklyHours(c) : c.job || c.partTime || c.business ? 22 : 0;
  a -= Math.max(0, hrs - 40) * 1.4;
  if (c.inCollege) a -= 8;
  const p = hasPartner(c);
  const u = p && ensureUnion(c, p);
  if (u && !u.sep) a += u.strain < 50 ? 8 : -2;
  else if (!p) a -= 8;
  if ((c.stress ?? 25) > 70) a -= 10;
  a -= Math.max(0, minorsOf(c).length - 1) * 6;
  if (c.relationships.some((r) => r.alive && (r.type === "mother" || r.type === "father") && r.care?.where === "you")) a -= 6; // a parent living with you takes some of you too
  if (c.inJail) a = 0;
  return clamp(Math.round(a));
}
export const attentionWord = (n: number): string => (n >= 70 ? "Plenty to go round" : n >= 50 ? "Enough, mostly" : n >= 30 ? "Stretched thin" : "Barely any");

/** What the house feels like to a child: a count of the things that make it tense. */
export function climate(c: Character): { n: number; why: string[] } {
  const why: string[] = [];
  const p = partnerNow(c);
  const u = p && p.union;
  if (u && (u.strain >= 60 || u.close < 30)) why.push("things between you and " + first(p!) + " are bad");
  if (u?.sep || (!p && c.relationships.some((r) => r.type === "partner" && !r.alive))) why.push("a parent has gone");
  if (c.money < 0 || c.residence?.housing === "homeless") why.push("money is a worry");
  if ((c.stress ?? 25) > 75) why.push("you're at the end of your rope");
  if (c.inJail) why.push("you're away");
  if ((c.memories ?? []).some((m) => m.kind === "divorced" && c.age - m.age <= 1)) why.push("the split is recent");
  return { n: why.length, why };
}

export function kidCost(c: Character, r: Relationship): number {
  const a = ageOf(c, r);
  const k = ensureKid(r);
  let base = a <= 4 ? 3600 : a <= 12 ? 3900 : a <= 17 ? 5400 : 0;
  if (a <= 5) base += k.care === "daycare" ? 6200 : k.care === "nanny" ? 13500 : 0;
  if (a >= 6 && a <= 17 && k.fed) base += 900;
  return base ? sum(c, base) : 0;
}
export const upkeepOf = (c: Character): number => minorsOf(c).reduce((t, r) => t + kidCost(c, r), 0);

// ------------------------------------------------------------------ how a child is, in words

export function moodWord(n: number): string { return n >= 75 ? "Doing well" : n >= 55 ? "Doing fine" : n >= 38 ? "A bit low" : n >= 22 ? "Struggling" : "Really struggling"; }
export function seenWord(n: number): string { return n >= 75 ? "Feels known" : n >= 55 ? "Mostly feels seen" : n >= 38 ? "Feels overlooked at times" : "Feels invisible"; }
export function schoolWord(n: number, a: number): string { if (a < 5) return "Not yet"; return n >= 75 ? "Thriving" : n >= 55 ? "Getting by well" : n >= 38 ? "Behind" : "Failing"; }
export function friendsWord(n: number): string { return n >= 70 ? "Plenty of friends" : n >= 48 ? "A few good friends" : n >= 30 ? "Few friends" : "Lonely"; }

/** Who a child is, as a parent would describe them. Temper and values come from their persona. */
export function natureLine(c: Character, r: Relationship): string {
  const p = personaOf(r);
  const a = ageOf(c, r);
  const t: Record<string, string> = { steady: "calm", volatile: "fiery", guarded: "private", generous: "big-hearted", anxious: "a worrier", proud: "proud" };
  const v: Record<string, string> = { loyalty: "fiercely loyal", ambition: "driven", freedom: "restless", family: "family-minded", money: "practical", honesty: "blunt", fun: "the fun one", faith: "thoughtful" };
  const word = a < 3 ? "a baby who" : a < 13 ? "a kid who is" : "someone who is";
  const k = ensureKid(r);
  const gift = k.gift && (k.fed || a >= 7) ? ` Drawn to ${GIFT[k.gift].word}.` : "";
  return a < 3 ? `Too young to say yet. ${first(r)} is ${t[p.temper] ?? "settled"}, by the look of it.` : `${first(r)} is ${word === "a baby who" ? "" : ""}${t[p.temper] ?? "steady"} and ${v[p.values[0]] ?? "their own person"}.${gift}`;
}

export function kidNotes(c: Character, r: Relationship): string[] {
  const k = ensureKid(r);
  const a = ageOf(c, r);
  const out: string[] = [];
  if (a < 18) {
    out.push(moodWord(k.mood ?? 60));
    if (a >= 5) out.push(`School: ${schoolWord(k.school ?? 50, a).toLowerCase()}`);
    if (a >= 4) out.push(friendsWord(k.friends ?? 45));
    out.push(seenWord(k.seen ?? 55));
    if (a <= 5 && k.care) out.push(k.care === "family" ? "Looked after by family" : k.care === "daycare" ? "In daycare" : "Has a nanny");
    if (k.gift && k.fed) out.push(`You back their ${GIFT[k.gift].word}`);
  } else {
    out.push(k.home === "home" ? "Lives at home" : k.home === "back" ? "Moved back home" : k.home === "away" ? "Has their own place" : "Grown");
    if (r.job) out.push(r.job);
    if (k.partnered) out.push(r.married ? "Married" : "Seeing someone");
    if (r.status === "estranged") out.push("Not speaking to you");
  }
  return out;
}

export function kidLine(c: Character, r: Relationship): string | null {
  const k = ensureKid(r);
  const a = ageOf(c, r);
  const n = first(r);
  if (a >= 18) {
    if (r.status === "estranged") return `${n} doesn't call. You both know why, and neither of you has said it.`;
    if ((k.rift ?? 0) >= 2) return `Things between you and ${n} have been cool for a while.`;
    if (r.level >= 75) return `${n} rings more than you'd ever ask them to.`;
    return null;
  }
  if ((k.mood ?? 60) < 30) return `${n} hasn't been right for a while, and ${he(r)} isn't saying why.`;
  if ((k.seen ?? 55) < 35) return `${n} has stopped telling you things.`;
  if ((k.school ?? 50) < 35 && a >= 6) return `${n}'s teachers are worried.`;
  if ((k.edge ?? 20) > 70 && a >= 12) return `${n} is running closer to trouble than you'd like.`;
  if ((k.mood ?? 60) >= 75 && (k.seen ?? 55) >= 65) return `${n} is happy, and it shows.`;
  return null;
}

// ------------------------------------------------------------------ the yearly tick

export type KidTrigger = { what: "leave" | "back" | "rift" | "meet" | "sit"; r: Relationship };

function milestone(c: Character, r: Relationship, key: string, good: string, missed: string, towards: "attend" | "any" = "attend"): void {
  const k = ensureKid(r);
  if (beat(k, key)) return;
  mark(k, key);
  const n = first(r);
  const there = towards === "any" || (attention(c) >= 38 && weeklyHours(c) < 56 && !c.inJail);
  if (there) {
    k.seen = clamp((k.seen ?? 55) + 3);
    c.yearLog.push(good.replace(/\{n\}/g, n));
    remember(c, `kid_${key}_${r.id}`, good.replace(/\{n\}/g, n), "Family", { who: r.name, unique: true });
  } else {
    k.seen = clamp((k.seen ?? 55) - 5);
    lv(r, -3);
    c.yearLog.push(missed.replace(/\{n\}/g, n));
    remember(c, `kid_${key}_${r.id}`, missed.replace(/\{n\}/g, n), "Family", { who: r.name, unique: true });
    tell(r, c.age, "missed_big_day", missed.replace(/\{n\}/g, n), -2);
  }
}

/** Once a year: each child's inner life moves, costs are paid, and the grown ones go their own way. */
export function tickChildren(c: Character): KidTrigger[] {
  const out: KidTrigger[] = [];
  const kids = kidsOf(c);
  if (!kids.length) return out;
  const att = attention(c);
  const cl = climate(c);
  const kind = parentKind(c);
  let cost = 0;

  for (const r of kids) {
    const k = kd(r);
    const a = ageOf(c, r);
    const n = first(r);
    if (a < 18) {
      const time = Math.min(10, k.time ?? 0);
      k.time = 0;
      // seen: what you gave, and how much of you there was to give
      const seenT = 18 + att * 0.42 + time * 4.2 + (r.level - 50) * 0.14 + (kind === "steady" ? 6 : kind === "soft" ? 3 : kind === "distant" ? -8 : -2);
      k.seen = clamp(Math.round(k.seen * 0.55 + seenT * 0.45));
      // how they are: being seen is most of it; a tense house, a hard school and no friends pull it down
      const moodT = 30 + k.seen * 0.34 + k.school * 0.1 + k.friends * 0.12 - cl.n * 8 + (c.stats.health < 35 ? -4 : 0) + (kind === "strict" ? -3 : kind === "steady" ? 4 : kind === "distant" ? -5 : 0);
      k.mood = clamp(Math.round(k.mood * 0.55 + moodT * 0.45 + randomInt(-3, 3)));
      if (a >= 5) {
        const schoolT = 22 + k.smarts * 0.38 + k.discipline * 0.2 + k.mood * 0.12 + (kind === "steady" ? 5 : kind === "distant" ? -7 : kind === "soft" ? -2 : 0) + time * 1.1;
        k.school = clamp(Math.round(k.school * 0.6 + schoolT * 0.4 + randomInt(-3, 3)));
      }
      if (a >= 4) {
        const friendsT = 30 + draw(r.id, "f") * 26 + k.mood * 0.22 + (k.fed ? 5 : 0) + (a >= 13 ? 0 : 3);
        k.friends = clamp(Math.round(k.friends * 0.65 + friendsT * 0.35 + randomInt(-3, 3)));
      }
      // how close to trouble they run: the teenage years raise it; being seen and having structure lower it
      if (a >= 11) {
        const edgeT = 18 + (a >= 14 ? 14 : 4) + (60 - k.seen) * 0.35 + (kind === "soft" ? 6 : kind === "distant" ? 14 : kind === "strict" && a >= 14 ? 6 : -4) + (k.friends < 30 ? 6 : 0) + (k.fed ? -5 : 0);
        k.edge = clamp(Math.round(k.edge * 0.7 + edgeT * 0.3 + randomInt(-3, 3)));
      }
      k.low = k.mood < 36 ? (k.low ?? 0) + 1 : Math.max(0, (k.low ?? 0) - 1);
      // the bond follows how known they feel
      lv(r, clamp(Math.round((k.seen - 50) / 22), -2, 2) - 0);
      if (k.resent > 0 && random() < 0.3) k.resent -= 1;
      cost += kidCost(c, r);
      // the big days: were you there?
      if (a === 1) milestone(c, r, "steps", "{n} took first steps across the living room, and you were there to see it.", "{n} took first steps. You heard about it afterwards, and it hurt more than you'd expected.");
      if (a === 5) milestone(c, r, "firstday", "You walked {n} to the school gate on the first day. {n} didn't look back, which was somehow worse.", "{n}'s first day of school came and went with someone else holding a hand at the gate.");
      if (a === 10) milestone(c, r, "show", "{n} was in the school show, and you were in the third row, the loudest one clapping.", "{n} looked for you in the audience. The seat you were meant to be in stayed empty.");
      if (a === 17) milestone(c, r, "gradday", "You were at the front for {n}'s graduation. {n} found you in the crowd straight away.", "{n} graduated. You weren't in the crowd, and {n} noticed which seats were taken.");
    } else {
      // grown: where they live, and whether the bond holds
      if (!k.home) k.home = a <= 21 && !r.married ? "home" : "away";
      k.seen = clamp(Math.round(k.seen - (k.seen - 55) * 0.15));
      if (r.level < 30) k.rift = (k.rift ?? 0) + 1;
      else k.rift = Math.max(0, (k.rift ?? 0) - 1);
      const kinder = k.seen >= 58 ? 1 : k.seen <= 36 ? -2 : 0;
      lv(r, kinder);
      if (c.age >= 60 && k.seen >= 55 && r.level >= 55 && random() < 0.2) lv(r, 1);
      if ((k.rift ?? 0) >= 6 && r.level < 20 && r.status !== "estranged" && random() < 0.5) {
        r.status = "estranged";
        c.yearLog.push(`${n} has stopped calling. Not a fight. Just a door closing, slowly, until it was shut.`);
        remember(c, `kid_estranged_${r.id}`, `${n} stopped speaking to you.`, "Family", { who: r.name, unique: true });
        changeStat(c, "happiness", -6, `${n} stopped speaking to you`);
      }
      if (r.status === "estranged") continue;
      if (k.home === "home" && a >= 19 && a <= 29) {
        const p = 0.1 + (a - 19) * 0.04 + (k.path === "college" ? 0 : 0.05) + (r.married || k.partnered ? 0.2 : 0);
        if (!beat(k, "left") && random() < p) out.push({ what: "leave", r });
      } else if (k.home === "away" && a >= 21 && a <= 38 && !beat(k, "back") && r.level >= 45 && random() < 0.035 + (k.path === "gap" ? 0.05 : 0)) out.push({ what: "back", r });
      if (k.partnered && !k.met && r.level >= 35 && random() < 0.5) out.push({ what: "meet", r });
      if ((k.rift ?? 0) >= 3 && (k.rift ?? 0) % 3 === 0 && !beat(k, "rift" + k.rift)) out.push({ what: "rift", r });
      const baby = c.relationships.find((g) => g.type === "grandchild" && g.alive && g.coParent === r.id && ageOf(c, g) <= 8);
      if (baby && c.age >= 50 && c.age <= 78 && r.level >= 50 && !(k.beats ?? []).some((b) => b.startsWith("sit") && c.age - Number(b.slice(3)) < 5)) out.push({ what: "sit", r });
    }
  }
  if (cost > 0) {
    // two people in the house split it; a lone parent carries all of it
    if (c.relationships.some((x) => x.type === "partner" && x.alive && !x.hidden)) cost = Math.round(cost * 0.6);
    c.money -= cost;
    const b = c.budget && c.budget.age === c.age ? c.budget : (c.budget = { age: c.age, income: 0, tax: 0, rent: 0, living: 0, upkeep: 0 });
    b.upkeep += cost;
  }
  return out;
}

// ------------------------------------------------------------------ scenes

function mem(c: Character, r: Relationship, kind: string, text: string, w: number): void {
  tell(r, c.age, kind, text, w);
  noteHistory(r, c.age, text, w < 0 ? "alert-circle" : "heart");
  if (Math.abs(w) >= 2) remember(c, `${kind}_${r.id}`, text, "Family", { who: r.name, unique: true });
}

type Opt = { label: string; sublabel?: string; tone?: EventChoice["tone"]; disabled?: boolean; run: (c: Character) => string | void };
function ask(id: string, who: Relationship, text: string, result: { text: string }, d: { id: string }, opts: Opt[]): LifeEvent {
  const choices: EventChoice[] = opts.map((o) => ({
    label: o.label, sublabel: o.sublabel, tone: o.tone, disabled: o.disabled,
    effect: (cc) => { finishDecision(cc, d.id); const t = o.run(cc); if (t) result.text = t; },
    resultText: () => result.text,
  }));
  return { id: uid(id), minAge: 0, maxAge: 999, who: who.id, logText: () => "", text: () => text, choices };
}
type Bump = { mood?: number; seen?: number; school?: number; friends?: number; edge?: number; discipline?: number; resent?: number };
function bump(r: Relationship, b: Bump): void {
  const k = kd(r);
  if (b.mood) k.mood = clamp(k.mood + b.mood);
  if (b.seen) k.seen = clamp(k.seen + b.seen);
  if (b.school) k.school = clamp(k.school + b.school);
  if (b.friends) k.friends = clamp(k.friends + b.friends);
  if (b.edge) k.edge = clamp(k.edge + b.edge);
  if (b.discipline) k.discipline = clamp(k.discipline + b.discipline);
  if (b.resent) k.resent = Math.max(0, k.resent + b.resent);
}
const kidFor = (c: Character, d: { data?: Record<string, unknown> }) => rel(c, d.data?.id as string);
const parentOfMine = (c: Character) => c.relationships.filter((r) => r.alive && (r.type === "mother" || r.type === "father") && r.level >= 40 && ageOfSafe(c, r) < 82).sort((a, b) => b.level - a.level)[0];
const ageOfSafe = (c: Character, r: Relationship): number => Math.max(0, c.age - (r.bornOffset ?? 0));

registerDecision("kdNights", (c, _w, d) => {
  const r = kidFor(c, d);
  if (!r) return null;
  const n = first(r);
  const p = hasPartner(c);
  const gp = parentOfMine(c);
  const result = { text: "" };
  const help = sum(c, 1400);
  return ask("kdnights", r, `${n} doesn't sleep. Not for long, not at night, not on any pattern you can learn. By the third week you've started to see colours that aren't there.`, result, d, [
    p && !apart(p) ? { label: `Take turns with ${first(p)}`, sublabel: "Two hours each, with a rota on the fridge", tone: "good" as const,
      run: (cc: Character) => { const u = ensureUnion(cc, p)!; u.close = clamp(u.close + 4); stressUp(cc, 4); style(cc, 3, 0); bump(r, { seen: 4 }); return `You split the nights, and the rota on the fridge turned into a kind of love letter. By the end of the month you and ${first(p)} were on the same team in a way you hadn't been for a while, mostly because you were both too tired to be anything else.`; } } : null,
    { label: "Pay for night help", sublabel: money(help), disabled: c.money < help,
      run: (cc: Character) => { pay(cc, help); stressUp(cc, -4); style(cc, 1, 0); return `A woman called Bernadette came three nights a week and left a note each morning, a tally of feeds and sleeps. You slept for six hours straight and cried a bit when you woke up, from relief.`; } },
    gp ? { label: `Ask ${first(gp)} to come and stay`, sublabel: "A week of someone else being awake",
      run: (cc: Character) => { lv(gp, 6); stressUp(cc, -2); style(cc, 1, 0); return `${first(gp)} arrived with a bag of frozen dinners and took the night shift without being asked. ${n} slept better with ${first(gp)} than with either of you, which was a small insult you were too grateful to mind.`; } } : null,
    { label: "Push through", tone: "danger" as const,
      run: (cc: Character) => { stressUp(cc, 10); changeStat(cc, "health", -3, "No sleep"); changeStat(cc, "happiness", -4, "No sleep"); bump(r, { seen: 3 }); return `You pushed through on caffeine and stubbornness. There are weeks of this you don't really remember. ${n} was fed and held every time, and that is all that mattered, and it cost you.`; } },
  ].filter(Boolean) as Opt[]);
});

registerDecision("kdCare", (c, _w, d) => {
  const r = kidFor(c, d);
  if (!r) return null;
  const n = first(r);
  const p = hasPartner(c);
  const gp = parentOfMine(c);
  const day = sum(c, 6200), nan = sum(c, 13500), one = sum(c, 5000);
  const result = { text: "" };
  const k = kd(r);
  return ask("kdcare", r, `Work starts again soon, and ${n} is too young to be left. Who looks after ${him(r)} while you're out?`, result, d, [
    gp ? { label: `${first(gp)} will have ${him(r)}`, sublabel: "Free, and a favour you'll be repaying for years",
      run: (cc: Character) => { k.care = "family"; lv(gp, 7); bump(r, { seen: 1 }); style(cc, 1, 0); return `${first(gp)} was at the door at 7.40 every morning with a flask of tea. ${n} started calling ${first(gp)}'s house a second home.`; } } : null,
    { label: "A good daycare", sublabel: `${money(day)} a year`, disabled: c.money < day,
      run: (cc: Character) => { k.care = "daycare"; bump(r, { friends: 5 }); void cc; return `The daycare had a goldfish, a rota, and a woman named Precious who knew every child's whole file by heart. ${n} came home with paint in places paint shouldn't be, and new words.`; } },
    { label: "A nanny", sublabel: `${money(nan)} a year`, disabled: c.money < nan,
      run: (cc: Character) => { k.care = "nanny"; stressUp(cc, -5); bump(r, { seen: -3 }); return `The nanny was calm, qualified and slightly better at your child than you were. That stung for about a week, and then you got used to having your evenings.`; } },
    p && !apart(p) ? { label: "One of you stays home a while", sublabel: `A year on one wage · about ${money(one)} less`, disabled: c.money < one, tone: "good" as const,
      run: (cc: Character) => { k.care = "family"; pay(cc, one); stressUp(cc, -5); bump(r, { seen: 6 }); style(cc, 3, 0); const u = ensureUnion(cc, p)!; if (random() < 0.4) addIssue(p, "money", cc.age, 1); return `It cost you. The first year of ${n}'s life had no gaps in it, and nobody who did it would give that part back. Money was a conversation, most Sundays.`; } } : null,
  ].filter(Boolean) as Opt[]);
});

registerDecision("kdTantrum", (c, _w, d) => {
  const r = kidFor(c, d);
  if (!r) return null;
  const n = first(r);
  const result = { text: "" };
  return ask("kdtantrum", r, `${n} lies down on the floor in the middle of the shop and screams. People are watching, the way people watch, kindly and unkindly at once.`, result, d, [
    { label: "Get down to their level and wait it out", tone: "good",
      run: (cc) => { style(cc, 2, 1); bump(r, { seen: 4, discipline: 2 }); credit(cc, r, 1); return `You crouched on the lino and said nothing for a long time. The screaming ran out of road. ${n} climbed into your lap and sniffed, and the woman by the tinned tomatoes gave you a look that was almost a medal.`; } },
    { label: "Buy the thing and get out", sublabel: "Peace, at a price",
      run: (cc) => { style(cc, 1, -3); bump(r, { discipline: -3 }); return `A small bag of sweets and the screaming stopped like a tap. ${n} learned something at the till that day, and you'll see it again.`; } },
    { label: "Carry them out, firmly",
      run: (cc) => { style(cc, -1, 3); bump(r, { discipline: 3, seen: -1 }); stressUp(cc, 2); return `You scooped ${him(r)} up under one arm and walked out of the shop with the shopping abandoned in a basket by the door. It was the least dignified two minutes of your week, and it worked.`; } },
    { label: "Snap at them", tone: "danger",
      run: (cc) => { style(cc, -3, 1); bump(r, { seen: -5, mood: -3 }); stressUp(cc, 3); return `The word came out harder than you meant. ${n} went quiet and wide-eyed, and that was worse than the noise. You apologised in the car, to someone too small to follow all of it.`; } },
  ]);
});

registerDecision("kdSick", (c, _w, d) => {
  const r = kidFor(c, d);
  if (!r) return null;
  const n = first(r);
  const p = hasPartner(c);
  const doc = sum(c, 180);
  const result = { text: "" };
  return ask("kdsick", r, `${n} wakes at 2 a.m. burning up and miserable. By morning it hasn't broken, and you have a day you were supposed to spend elsewhere.`, result, d, [
    { label: "Stay home and nurse them", sublabel: fullTime(c) ? "A day off, and a mark against you" : undefined, tone: "good",
      run: (cc: Character) => { if (cc.job && fullTime(cc)) cc.job.rapport = clamp((cc.job.rapport ?? 50) - 2); bump(r, { seen: 4, mood: 2 }); credit(cc, r, 2); return `You spent a day with a wet flannel and the same cartoon eleven times. ${n} fell asleep on your chest at three in the afternoon, and you didn't move for an hour in case it ended.`; } },
    { label: "See a doctor", sublabel: money(doc), disabled: c.money < doc,
      run: (cc: Character) => { pay(cc, doc); bump(r, { seen: 2 }); return `Ten minutes, a small bottle of something pink, and a doctor who said "very common" three times. It was gone by Thursday.`; } },
    p && !apart(p) ? { label: `Ask ${first(p)} to cover`, sublabel: "It's their turn",
      run: (cc: Character) => { const u = ensureUnion(cc, p)!; u.close = clamp(u.close + 2); return `${first(p)} took the day without a fight, and sent a photo at lunch of ${n} asleep under a blanket. You looked at it for far too long at your desk.`; } } : null,
    { label: "Send them in anyway", tone: "danger",
      run: (cc: Character) => { bump(r, { seen: -4, mood: -2 }); if (random() < 0.3) { pay(cc, doc); lv(r, -2); return `${n} was sent home at ten, hotter than before. You felt like the worst person in the building. The doctor's bill was the least of it.`; } return `${n} got through it. Somebody else's mother noticed, and said nothing, in a way that said a lot.`; } },
  ].filter(Boolean) as Opt[]);
});

registerDecision("kdSchool", (c, _w, d) => {
  const r = kidFor(c, d);
  if (!r) return null;
  const k = kd(r);
  const n = first(r);
  const a = ageOf(c, r);
  const behind = k.school < 45;
  const tut = sum(c, 900);
  const result = { text: "" };
  const why = k.mood < 42 ? "Underneath it, something is wrong. A teacher has said so, carefully." : "It's not a crisis. Yet.";
  return ask("kdschool", r, behind ? `${n}'s school rings. ${n} is falling behind, and not by a little. ${why}` : `${n}'s school rings. ${n} has been disrupting lessons, and the teacher has run out of ways to say it nicely. ${why}`, result, d, [
    { label: "Sit down with them and find out", sublabel: "No lecture", tone: "good",
      run: (cc) => { style(cc, 2, 1); credit(cc, r, 3); bump(r, { seen: 6, mood: 3, school: 4 }); if (k.mood < 45 && random() < 0.6) { k.friends = clamp(k.friends - 3); mark(k, "bullyhint"); return `It took forty minutes and a lot of looking at the table. Then ${n} said it: ${a >= 12 ? "the group chat, the lunch hall, the lot" : "someone at school had been unkind"}. It wasn't about the work at all.`; } return `${n} said it was "boring", then "hard", then, slowly, what it really was. You didn't solve it that evening, but you knew what you were solving.`; } },
    { label: "Get them a tutor", sublabel: money(tut), disabled: c.money < tut,
      run: (cc) => { pay(cc, tut); bump(r, { school: 8, seen: 1 }); return `A graduate with a ring binder came on Tuesdays and Thursdays. By the end of the term ${n}'s marks had stopped being embarrassing.`; } },
    { label: "Lay down the law",
      run: (cc) => { style(cc, -2, 3); bump(r, { discipline: 4, school: 3, mood: -4, resent: 1 }); lv(r, -3); return `No screens until the work was done, a chart on the wall, and a voice you recognised from your own childhood. It moved the marks. It also moved ${n} into the corner of the room furthest from you.`; } },
    { label: "Take their side against the school", tone: "danger",
      run: (cc) => { style(cc, 2, -3); bump(r, { seen: 4, school: -2, edge: 3, discipline: -3 }); return `You told the teacher it was a two-way street. ${n} heard every word through the wall, and stood a little taller for a week. The marks did not move.`; } },
  ]);
});

registerDecision("kdBullied", (c, _w, d) => {
  const r = kidFor(c, d);
  if (!r) return null;
  const k = kd(r);
  const n = first(r);
  const bully = k.edge >= 58;
  const mv = sum(c, 500);
  const result = { text: "" };
  if (bully) {
    return ask("kdbully", r, `A parent rings at dinnertime. ${n} has been picking on a quiet boy in the year below, for months, and the other family have the messages to prove it.`, result, d, [
      { label: "Make them put it right, in person", tone: "good",
        run: (cc) => { style(cc, 0, 3); bump(r, { edge: -6, discipline: 4, seen: 2 }); return `${n} wrote the apology three times. The third one was a real one, and delivered at their door with you on the pavement behind. ${n} didn't speak on the way home, and by bedtime was a little different.`; } },
      { label: "Find out why first", sublabel: "Cruelty usually comes from somewhere",
        run: (cc) => { style(cc, 2, 1); credit(cc, r, 2); bump(r, { seen: 5, mood: 3, edge: -3 }); return `${n} wouldn't say for an hour. Then it came out sideways: ${he(r)} had been on the other end of it, last year, with nobody to tell. You made ${him(r)} make it right anyway, and sat with the rest of it afterwards.`; } },
      { label: "Defend them to the other parents", tone: "danger",
        run: (cc) => { style(cc, 2, -4); bump(r, { edge: 6, discipline: -4 }); return `"Kids will be kids." You heard it come out of your mouth, and so did ${n}. Nothing happened. That's what ${n} took from it.`; } },
      { label: "Come down hard", sublabel: "Everything taken away",
        run: (cc) => { style(cc, -3, 3); bump(r, { edge: -2, mood: -6, seen: -4, resent: 1 }); return `You took the phone, the console, the lot. ${n} went along with it in a flat, silent way, and you weren't sure what it had taught except what you were capable of.`; } },
    ]);
  }
  return ask("kdbullied", r, `${n} has been coming home quieter, with a lunch box that's still full. Tonight, finally, it comes out: someone at school has been making ${his(r)} life miserable.`, result, d, [
    { label: "Go up to the school", tone: "good",
      run: (cc) => { style(cc, 2, 1); bump(r, { seen: 6, mood: 4 }); if (random() < 0.7) { bump(r, { mood: 5, friends: 3 }); return `The head listened and wrote things down. Within a fortnight the seat plan had changed and one family had been called in. ${n} didn't say thank you, but sat next to you on the sofa for the first time in a month.`; } return `The school said all the right things and did half of them. It eased, but it didn't stop. ${n} knows you tried, though. That counts.`; } },
    { label: "Teach them to hold their ground",
      run: (cc) => { style(cc, 0, 2); bump(r, { mood: 3, friends: 3, edge: 4, discipline: 1 }); return `You practised sentences in the kitchen. "Stop that." "I don't think that's funny." By Friday ${n} said one out loud, and the other kid, to ${his(r)} own amazement, stopped.`; } },
    { label: "Move them to another school", sublabel: money(mv), disabled: c.money < mv,
      run: (cc) => { pay(cc, mv); bump(r, { friends: -8, mood: 6, school: -3 }); return `A new uniform and a new gate, and a first week of eating alone. By October ${n} had a friend who liked the same band, and the old school was a story from last year.`; } },
    { label: "Tell them to toughen up", tone: "danger",
      run: (cc) => { style(cc, -3, 2); bump(r, { seen: -7, mood: -6, resent: 1 }); return `"They'll get bored." ${n} nodded, and didn't bring it up again, and the not-bringing-it-up was the warning sign you didn't read.`; } },
  ]);
});

registerDecision("kdGift", (c, _w, d) => {
  const r = kidFor(c, d);
  const k = r && kd(r);
  if (!r || !k || !k.gift) return null;
  const n = first(r);
  const g = GIFT[k.gift];
  const cost = sum(c, 900);
  const result = { text: "" };
  return ask("kdgift", r, `${n}'s teacher stops you at the gate. "I don't say this often. ${n} has something, with ${g.word}. I'd like to see it go somewhere."`, result, d, [
    { label: "Back it properly", sublabel: `${money(cost)} a year · lessons, the kit, the lifts`, tone: "good", disabled: c.money < cost,
      run: (cc) => { pay(cc, cost); k.fed = true; mark(k, "gift"); style(cc, 3, 1); bump(r, { seen: 5, mood: 4, edge: -4, friends: 3 }); mem(cc, r, "backed_gift", `You backed ${n}'s ${g.word}.`, 2); return `${n} had ${g.thing} three times a week by Christmas. You learned the lift rota and the names of the other parents. ${n} stood a little differently, like someone who's been told they're good at something and believes it.`; } },
    { label: "Let them enjoy it, no pressure",
      run: (cc) => { mark(k, "gift"); style(cc, 2, 0); bump(r, { mood: 3, seen: 2 }); return `You said you were glad, and meant it, and left it there. ${n} kept at it in odd moments, for fun, which is the only reason anyone keeps at anything.`; } },
    { label: "Push them hard", sublabel: "Talent needs work",
      run: (cc) => { k.fed = true; mark(k, "gift"); style(cc, -1, 3); bump(r, { discipline: 3, mood: -3, resent: 1, school: 1 }); lv(r, -2); return `Practice before school. Practice after. ${n} got good, fast. ${n} also started saying "you" instead of "we" about it, and you heard that.`; } },
    { label: "School comes first",
      run: (cc) => { mark(k, "gift"); style(cc, -1, 2); bump(r, { mood: -3, seen: -3, school: 2 }); return `You said it was lovely, and that the exams were what mattered. ${n} nodded. The thing ${he(r)} had been about to be quietly put itself away.`; } },
  ]);
});

registerDecision("kdQuit", (c, _w, d) => {
  const r = kidFor(c, d);
  const k = r && kd(r);
  if (!r || !k || !k.gift) return null;
  const n = first(r);
  const g = GIFT[k.gift];
  const result = { text: "" };
  return ask("kdquit", r, `"I want to stop," says ${n}, one evening, to the table rather than to you. "${g.thing[0].toUpperCase() + g.thing.slice(1)}. I don't want to do it anymore."`, result, d, [
    { label: "Ask why, and listen", tone: "good",
      run: (cc) => { mark(k, "quit"); style(cc, 3, 0); credit(cc, r, 2); bump(r, { seen: 7 }); const roll = random(); if (roll < 0.4) { bump(r, { mood: 5 }); return `It wasn't the ${g.word} at all. It was the coach, and the way ${he(r)} was talked to when ${he(r)} got it wrong. You had a word with someone. ${n} went back, and it was better.`; } if (roll < 0.75) { k.fed = false; bump(r, { mood: 4 }); return `${n} was tired. Just tired. You let it go for a season, and ${n} came back to it in the spring, lighter, on ${his(r)} own terms.`; } k.fed = false; return `${n} wanted a life with room in it. You understood that better than you'd expected. It was a good conversation to have with a twelve-year-old.`; } },
    { label: "Let them quit",
      run: (cc) => { mark(k, "quit"); k.fed = false; style(cc, 2, -2); bump(r, { mood: 3, seen: 2 }); return `You said OK. ${n} looked as if someone had taken a coat off ${him(r)}. It went quiet in the house on the days it used to be loud.`; } },
    { label: "Make them see out the term",
      run: (cc) => { mark(k, "quit"); style(cc, -1, 3); bump(r, { discipline: 4, mood: -3, resent: 1 }); return `"You don't walk out halfway through." ${n} finished the term with a face like a closed door, and never touched it again.`; } },
  ]);
});

const HARD: Record<string, { ask: (n: string) => string; honest: string; dodge: string; over: string }> = {
  death: {
    ask: (n) => `${n} asks, at bath time, quite calmly: "Are you going to die too?"`,
    honest: "You said yes, one day, a very long time from now, and that you plan to be around for most of it. It wasn't what they wanted, but it was the truth, and they held onto your sleeve for a while.",
    dodge: "You said \"Don't worry about that\", and moved on to the bubbles. The question stayed, the way those do.",
    over: "You told them more than a child can hold. Dates, illnesses, what's in the will. They went very quiet, and you saw too late what you'd done.",
  },
  split: {
    ask: (n) => `${n} asks, from behind a book: "Is it because of me? That you split up?"`,
    honest: "You told them no. Not even a little. That adults sometimes can't live together and it is never a child's fault, and it was true, and it took three goes before it landed.",
    dodge: "You said it was complicated. They nodded the way children do when they've stopped asking, and not because they've stopped wondering.",
    over: "The whole story came out before you could stop it. The names, the nights, who was to blame. They'll carry it, and it was never theirs to carry.",
  },
  money: {
    ask: (n) => `${n} asks, looking at the empty fridge: "Are we poor?"`,
    honest: "You said money was tight right now, and that you were working on it, and that they would never go hungry while you could do anything about it. They looked at you for a long moment and then asked if they could help.",
    dodge: "\"Of course not.\" They looked at the fridge, then at you, and understood it was a thing you didn't say.",
    over: "You told them everything: the bills, the letters, the fear. They stayed up that night doing sums on the back of a colouring book.",
  },
  open: {
    ask: (n) => `${n} asks, out of nowhere, on the walk home: "Were you ever scared? When you were my age?"`,
    honest: "You told them about a night when you were nine, and what you did to get through it. They listened with their whole face. They've told that story to their friends since, as if it were theirs.",
    dodge: "\"Not really.\" They waited a moment in case there was more, and there wasn't.",
    over: "You told them everything about your childhood, including the parts that were really for a therapist. They were very kind about it, for ten.",
  },
};
registerDecision("kdHard", (c, _w, d) => {
  const r = kidFor(c, d);
  if (!r) return null;
  const n = first(r);
  const topic = (d.data?.topic as string) in HARD ? (d.data?.topic as string) : "open";
  const h = HARD[topic];
  const result = { text: "" };
  return ask("kdhard", r, h.ask(n), result, d, [
    { label: "Tell them the truth, gently", tone: "good", run: (cc) => { style(cc, 3, 0); credit(cc, r, 2); bump(r, { seen: 7, mood: topic === "split" || topic === "money" ? 3 : 1 }); mem(cc, r, "honest_with_kid", `You answered ${n}'s big question honestly.`, 2); return h.honest; } },
    { label: "Change the subject", run: (cc) => { style(cc, -1, 0); bump(r, { seen: -4, mood: -1 }); return h.dodge; } },
    { label: "Tell them everything", tone: "danger", run: (cc) => { style(cc, 1, -1); bump(r, { seen: 1, mood: -7 }); stressUp(cc, 2); return h.over; } },
  ]);
});

registerDecision("kdSibling", (c, _w, d) => {
  const r = kidFor(c, d);
  const o = rel(c, d.data?.other as string);
  if (!r || !o) return null;
  const n = first(r), m = first(o);
  const result = { text: "" };
  return ask("kdsibling", r, `"You like ${m} better." ${n} says it flatly, like something ${he(r)} has known for a while. ${m} isn't in the room, which is the only reason it was said.`, result, d, [
    { label: `Take ${n} out, just the two of you`, sublabel: money(sum(c, 80)), tone: "good", disabled: c.money < sum(c, 80),
      run: (cc) => { pay(cc, sum(c, 80)); style(cc, 3, 0); credit(cc, r, 3); bump(r, { seen: 9, mood: 4 }); lv(r, 4); return `Pancakes, a bad film, and no ${m} to compare against. By the end ${n} had stopped checking whether you were looking at your watch.`; } },
    { label: "Tell them what's brilliant about each of them",
      run: (cc) => { style(cc, 2, 0); bump(r, { seen: 4 }); bump(o, { seen: 2 }); return `You told ${n} what only ${n} was: the wit, the stubbornness, the thing ${he(r)} did when the dog was ill. It was a long list. It didn't fix it, but it made it harder to say again.`; } },
    { label: "Tell them that's not true", tone: "danger",
      run: (cc) => { style(cc, -1, 0); bump(r, { seen: -5, mood: -3 }); return `"Don't be silly." ${n} nodded and went upstairs. It was, in your own private count, probably a bit true, and ${he(r)} knew you knew.`; } },
  ]);
});

registerDecision("kdAsk", (c, _w, d) => {
  const r = kidFor(c, d);
  if (!r) return null;
  const n = first(r);
  const a = ageOf(c, r);
  const price = sum(c, 650);
  const result = { text: "" };
  const thing = a <= 10 ? "the console" : "the phone";
  return ask("kdask", r, `Everyone in ${n}'s class has ${thing}. Everyone. ${n} has worked this out as a statistical certainty and presents it at the table with charts.`, result, d, [
    { label: "Buy it", sublabel: money(price), disabled: c.money < price,
      run: (cc) => { pay(cc, price); style(cc, 2, -2); bump(r, { mood: 4, discipline: -2, seen: 1 }); return `${n} was thrilled for a week. By week three it was just a thing ${he(r)} owned. You'd rather you'd known that before.`; } },
    { label: "They can earn half", sublabel: "Chores, a plan", tone: "good",
      run: (cc) => { style(cc, 1, 2); bump(r, { discipline: 4, seen: 2, mood: 1 }); const half = Math.round(price / 2); if (cc.money >= half) pay(cc, half); return `${n} washed the car, walked a neighbour's dog and kept a ledger. When the day came, ${he(r)} held the box in both hands and wouldn't put it down. It was theirs.`; } },
    { label: "Say no, and say why",
      run: (cc) => { style(cc, 0, 2); bump(r, { seen: 1, discipline: 2 }); return cc.money < price * 2 ? `You said it plainly: it's too much, right now. ${n} was cross for an afternoon, then asked what a sensible thing to want instead would be.` : `You said no, and why. ${n} said it wasn't fair, and was right that it wasn't. You held the line anyway.`; } },
    { label: "\"Because I said so\"", tone: "danger",
      run: (cc) => { style(cc, -2, 2); bump(r, { seen: -3, resent: 1 }); return `${n} stomped off. The thing wasn't the point. The feeling of not being listened to was, and that lasted longer than the sulk.`; } },
  ]);
});

registerDecision("kdSilent", (c, _w, d) => {
  const r = kidFor(c, d);
  if (!r) return null;
  const k = kd(r);
  const n = first(r);
  const result = { text: "" };
  return ask("kdsilent", r, `${n} has gone quiet. The bedroom door stays shut. Meals are eaten in under four minutes, with earphones in, on the way to somewhere else.`, result, d, [
    { label: "Give them space",
      run: (cc) => { style(cc, 0, -1); if (k.seen >= 55) { bump(r, { mood: 3, seen: 2 }); return `You left the door alone, and left a plate outside it twice. A fortnight later ${n} came down and sat at the end of the sofa, and it was like nothing had happened.`; } bump(r, { seen: -4, mood: -3 }); return `You gave ${him(r)} space, and the space did what space does when it isn't backed by anything: it got bigger.`; } },
    { label: "Offer a drive", sublabel: "Side by side, eyes ahead", tone: "good",
      run: (cc) => { style(cc, 3, 0); credit(cc, r, 3); bump(r, { seen: 7, mood: 4 }); return `Nobody talks in a car the way they talk at a table. Forty minutes to nowhere, and then, out of the dark, one sentence about a friend, and then another. You drove home the long way.`; } },
    { label: "Talk through the door anyway",
      run: (cc) => { style(cc, 2, 0); credit(cc, r, 1); bump(r, { seen: k.seen < 40 ? 4 : 2 }); return `You sat on the landing and said you weren't going to ask anything. You just wanted ${him(r)} to know you were there. Nothing answered. Twenty minutes later, a floorboard creaked on the other side of the wood.`; } },
    { label: "Read their phone", tone: "danger",
      run: (cc) => { style(cc, -3, 1); bump(r, { seen: -10, mood: -5, resent: 2 }); lv(r, -6); if (random() < 0.5) { bump(r, { edge: 3 }); mark(k, "snooped"); return `You found a thing that frightened you, and couldn't ask about it without admitting how you'd found it. It sat in your chest for weeks.`; } return `There was nothing there. ${n} found out anyway, the way they always do. It was a long time before the door opened again.`; } },
  ]);
});

registerDecision("kdFound", (c, _w, d) => {
  const r = kidFor(c, d);
  if (!r) return null;
  const k = kd(r);
  const n = first(r);
  const help = sum(c, 600);
  const result = { text: "" };
  const what = pick(["a vape in the pocket of a coat", "a half-empty bottle in the school bag", "a smell on the stairs that you recognise from your own youth"]);
  return ask("kdfound", r, `You find ${what}. ${n} is sixteen and not as clever as ${he(r)} thinks.`, result, d, [
    { label: "Stay calm and talk", sublabel: "Questions, not accusations", tone: "good",
      run: (cc) => { style(cc, 2, 2); credit(cc, r, 2); bump(r, { seen: 5, edge: -6, discipline: 2 }); return `You put it on the table between you and said: "Tell me about this." ${n} stared at it for a full minute before saying it was a friend's. Then, eventually, that it wasn't.`; } },
    { label: "Ground them and take it", 
      run: (cc) => { style(cc, -1, 3); bump(r, { edge: -3, discipline: 3, seen: -3, mood: -3, resent: 1 }); return `A month. Phone in your room. It stopped that one thing, and the not-telling moved to somewhere you couldn't see.`; } },
    { label: "Get them proper help", sublabel: money(help), disabled: c.money < help || k.edge < 55,
      run: (cc) => { pay(cc, help); style(cc, 3, 1); bump(r, { edge: -12, mood: 4, seen: 4 }); return `A counsellor with a sofa and a lot of patience. ${n} said ${he(r)} wasn't going to talk. By the third session ${he(r)} wouldn't stop.`; } },
    { label: "Pretend you didn't see it", tone: "danger",
      run: (cc) => { style(cc, 1, -4); bump(r, { edge: 8, discipline: -3, seen: -2 }); return `You put it back exactly where it was. ${n} would have noticed if it had gone. Neither of you said a word, and a door opened that you won't be able to close.`; } },
  ]);
});

registerDecision("kdLicense", (c, _w, d) => {
  const r = kidFor(c, d);
  if (!r) return null;
  const n = first(r);
  const lessons = sum(c, 500);
  const result = { text: "" };
  return ask("kdlicense", r, `${n} is seventeen next month and has already worked out which of your cars ${he(r)} will be driving.`, result, d, [
    { label: "Pay for lessons, let them borrow yours", sublabel: money(lessons), disabled: c.money < lessons,
      run: (cc) => { pay(cc, lessons); style(cc, 3, -1); bump(r, { mood: 5, seen: 3, discipline: -1 }); lv(r, 5); if (random() < 0.12) { pay(cc, sum(cc, 900)); stressUp(cc, 3); return `${n} passed the first time and scraped the gatepost the second. There was a bill for it and a long silence in the passenger seat, and you remembered your own first car.`; } return `${n} passed first time and cried in the car park. You pretended not to. For a month you got asked to be the shopping-trip driver.`; } },
    { label: "Make them earn half", tone: "good",
      run: (cc) => { style(cc, 1, 3); bump(r, { discipline: 5, seen: 2, mood: 1, friends: 2 }); return `${n} got a Saturday job and a spreadsheet. The test came eleven months late, and ${he(r)} walked out of it as someone who'd paid for it.`; } },
    { label: "Not yet",
      run: (cc) => { style(cc, -1, 2); bump(r, { seen: -3, resent: 1, mood: -2 }); return `"When you're ready." ${n} looked at you the way the teenage look at the gatekeeper. It wasn't unreasonable, but the timing felt personal.`; } },
  ]);
});

registerDecision("kdCrush", (c, _w, d) => {
  const r = kidFor(c, d);
  if (!r) return null;
  const n = first(r);
  const result = { text: "" };
  return ask("kdcrush", r, `${n} has somebody ${he(r)} likes. You know because ${he(r)} has gone strange about a name, and then, over the washing up, asks if ${he(r)} can bring them round.`, result, d, [
    { label: "Of course. Put the kettle on", tone: "good",
      run: (cc) => { style(cc, 3, 0); bump(r, { seen: 6, mood: 5 }); lv(r, 5); mem(cc, r, "met_crush", `You welcomed the person ${n} likes.`, 1); return `They were both terrified. You asked polite questions about the person's mum and left them on the sofa with the door open and a plate of biscuits. They watched half a film, sitting a foot apart, and ${n} floated for three days.`; } },
    { label: "Yes, with some ground rules",
      run: (cc) => { style(cc, 1, 3); bump(r, { seen: 2, discipline: 1 }); return `Doors open. Back by nine. ${n} rolled ${his(r)} eyes so hard it was nearly audible, then agreed. They kept to it, and a little resentment kept the rest honest.`; } },
    { label: "Tease them", tone: "danger",
      run: (cc) => { style(cc, -2, 0); bump(r, { seen: -4, mood: -4 }); return `You couldn't help it. A joke over dinner, a look at your partner, a "so is it serious?" ${n} went the colour of a postbox and never brought it up again.`; } },
    { label: "Say they're too young",
      run: (cc) => { style(cc, -2, 3); bump(r, { seen: -4, edge: 3, resent: 1 }); return `You said it wasn't the right time. ${n} nodded, and the next time it came up you heard about it from someone else's parents.`; } },
  ]);
});

registerDecision("kdTruth", (c, _w, d) => {
  const r = kidFor(c, d);
  if (!r) return null;
  const k = kd(r);
  const n = first(r);
  const result = { text: "" };
  const gender = draw(r.id, "tg") < 0.4;
  const line = gender
    ? `${n} asks if you've got a minute. Then, in a steady voice, very obviously practised in a mirror: "I don't think I'm who you think I am. I think I'm ${r.gender === "male" ? "not a boy" : r.gender === "female" ? "not a girl" : "something else"}."`
    : `${n} asks if you've got a minute. Then, with a face so tense it looks painful: "I need to tell you something. I'm ${r.gender === "female" ? "gay" : r.gender === "male" ? "gay" : "not straight"}."`;
  return ask("kdtruth", r, line, result, d, [
    { label: "Tell them you love them, and ask what they need", tone: "good",
      run: (cc) => { k.told = true; style(cc, 4, 0); bump(r, { seen: 14, mood: 10 }); lv(r, 8); mem(cc, r, "told_me", `${n} told you who they are, and you were there for it.`, 4); changeStat(cc, "happiness", 2, `${n} trusted you`); return `You said "Thank you for telling me", and that nothing about how you felt had moved an inch. ${n} cried, properly, for the first time in a year. You didn't know everything you'd need to learn. You knew what the first sentence was.`; } },
    { label: "Say you need a little time, but you're not going anywhere",
      run: (cc) => { k.told = true; style(cc, 1, 0); bump(r, { seen: 3, mood: 1 }); lv(r, 2); mem(cc, r, "told_me", `${n} told you who they are. It took you a while, and you stayed.`, 2); return `You said it honestly: it was a lot, and you were going to need to catch up. But you weren't leaving the room. ${n} nodded. It wasn't the best sentence you could have found, but it wasn't a closed door either.`; } },
    { label: "Say it's probably a phase", tone: "danger",
      run: (cc) => { k.told = true; style(cc, -3, 0); bump(r, { seen: -10, mood: -8 }); lv(r, -8); mem(cc, r, "told_me", `${n} told you who they are, and you didn't listen.`, -3); return `"You're young. Give it a few years." ${n} said "OK" in a voice that had put something away for good. You'll get that morning back later, and wish you hadn't spent it that way.`; } },
    { label: "Go quiet and leave the room", tone: "danger",
      run: (cc) => { k.told = true; style(cc, -4, 1); bump(r, { seen: -14, mood: -12 }); lv(r, -14); mem(cc, r, "told_me", `${n} told you who they are, and you walked out.`, -4); changeStat(cc, "happiness", -4, "Walking out on your child"); return `It wasn't a decision. It was your body, going to the kitchen and standing at the sink. When you came back ${n} had gone upstairs. You have been trying to find the right words ever since, and the longer it goes, the heavier they get.`; } },
  ]);
});

registerDecision("kdLow", (c, _w, d) => {
  const r = kidFor(c, d);
  if (!r) return null;
  const k = kd(r);
  const n = first(r);
  const help = sum(c, 700);
  const grave = (k.low ?? 0) >= 4;
  const result = { text: "" };
  return ask("kdlow", r, grave
    ? `You're called to the hospital at midnight. ${n} said something that frightened the school, and then you. ${n} is safe, and tired, and looks about nine years old. The doctor says: "This is the moment to get ${him(r)} proper support."`
    : `${n} has been low for a long time now. Not sulking. Low. ${he(r) === "they" ? "They've" : he(r) === "he" ? "He's" : "She's"} stopped eating dinner with you, stopped seeing friends, and stopped, somewhere in the spring, laughing.`, result, d, [
    { label: "Get them proper support", sublabel: money(help), disabled: c.money < help && !grave, tone: "good",
      run: (cc) => { pay(cc, Math.min(help, cc.money)); style(cc, 3, 1); bump(r, { mood: 14, seen: 5 }); k.low = 0; mem(cc, r, "got_help", `You got ${n} the help ${he(r)} needed.`, 3); return `A GP, then someone with a notebook and a calm voice. It was slow. Eight weeks in ${n} said "I don't hate everything", which sounds like nothing and was the most hopeful sentence of the year.`; } },
    { label: "Spend real time, no agenda",
      run: (cc) => { style(cc, 4, 0); credit(cc, r, 4); bump(r, { seen: 9, mood: 6 }); k.low = Math.max(0, (k.low ?? 0) - 1); return `You cancelled things. You sat on the end of the bed and watched whatever ${n} watched. You asked nothing. At about the seventh evening, ${n} leaned an inch closer.`; } },
    { label: "Talk to the school counsellor",
      run: (cc) => { style(cc, 1, 1); bump(r, { mood: 6, seen: 2 }); return `The school had been quietly worried for months and had a plan, which you wished somebody had mentioned earlier. It helped. It didn't fix it.`; } },
    { label: "Tell them to snap out of it", tone: "danger",
      run: (cc) => { style(cc, -4, 2); bump(r, { mood: -8, seen: -8 }); lv(r, -6); mem(cc, r, "snap_out", `You told ${n} to snap out of it.`, -3); return `You said it with love, which made it worse. ${n} nodded, and the next time you asked how things were, the answer was "fine."`; } },
  ]);
});

registerDecision("kdPath", (c, _w, d) => {
  const r = kidFor(c, d);
  if (!r) return null;
  const k = kd(r);
  const n = first(r);
  const wish: "college" | "work" | "gap" | "gift" = k.gift && k.fed ? "gift" : k.smarts + k.school >= 110 ? "college" : k.discipline >= 55 ? "work" : "gap";
  const wishLine = { college: "go to college", work: "get a job and get going", gap: "take a year to work out what comes next", gift: `make something of ${his(r)} ${k.gift ? GIFT[k.gift].word : "gift"}` }[wish];
  const result = { text: "" };
  return ask("kdpath", r, `Graduation is coming and ${n} sits you down. "I know what I want to do." ${n} says it like it's been rehearsed. "I want to ${wishLine}."`, result, d, [
    { label: "Back them", tone: "good",
      run: (cc) => { k.chosen = wish; mark(k, "path"); style(cc, 3, 0); bump(r, { seen: 8, mood: 5 }); lv(r, 5); return `You said OK, and meant it. ${n} had been braced for the argument for weeks, and the missing argument made ${him(r)} look suddenly very young.`; } },
    { label: "Push for college", disabled: wish === "college",
      run: (cc) => { mark(k, "path"); style(cc, -1, 3); if (random() < 0.5) { k.chosen = "college"; bump(r, { seen: -2, resent: 1 }); return `${n} sighed, then filled in the forms. It was your idea, and it will be a while before ${he(r)} lets you forget that.`; } k.chosen = wish; bump(r, { seen: -5, resent: 2 }); lv(r, -5); return `${n} said it was ${his(r)} life. ${he(r) === "they" ? "They were" : he(r) === "he" ? "He was" : "She was"} right, and you both knew it. The plan stayed ${n}'s. Some of the warmth didn't come back.`; } },
    { label: "Push for steady work", disabled: wish === "work",
      run: (cc) => { mark(k, "path"); style(cc, -1, 3); k.chosen = random() < 0.5 ? "work" : wish; bump(r, { seen: -4, resent: 1 }); lv(r, -3); return `"Something with a pay cheque." It was practical, and sounded to ${n} like a sentence being handed down.`; } },
    { label: "Let them take their time",
      run: (cc) => { k.chosen = "gap"; mark(k, "path"); style(cc, 2, -1); bump(r, { seen: 3, mood: 2 }); return `You said there was no deadline. ${n} was relieved, and a little scared, which is about how it should feel.`; } },
  ]);
});

registerDecision("kdLeave", (c, _w, d) => {
  const r = kidFor(c, d);
  if (!r) return null;
  const k = kd(r);
  const n = first(r);
  const dep = sum(c, 1800);
  const result = { text: "" };
  return ask("kdleave", r, `${n} has found a place. Two rooms over a bakery, with a view of the car park. ${he(r) === "they" ? "They" : he(r) === "he" ? "He" : "She"} tells you in the doorway, with a box already in ${his(r)} arms.`, result, d, [
    { label: "Help with the deposit", sublabel: money(dep), tone: "good", disabled: c.money < dep,
      run: (cc) => { pay(cc, dep); k.home = "away"; mark(k, "left"); lv(r, 8); r.favor = clamp((r.favor ?? 50) + 6); style(cc, 3, 0); empty(cc, r); return `You carried boxes up three flights on a Saturday and stood in the empty kitchen, and said all the sensible things about bills. On the way out ${n} hugged you, a hard hug, a bit longer than it needed to be.`; } },
    { label: "Let them go, and cheer them on",
      run: (cc) => { k.home = "away"; mark(k, "left"); lv(r, 4); style(cc, 2, 0); empty(cc, r); return `You said you were proud, and it was true. The house was louder in your head than it ever was in real life, for about a week.`; } },
    { label: "Ask them to stay a bit longer",
      run: (cc) => { mark(k, "left"); style(cc, 1, 1); if (random() < 0.55) { lv(r, -2); return `${n} stayed another year, and was pleasant about it, and slightly less pleasant by the end.`; } k.home = "away"; lv(r, -7); bump(r, { resent: 1 }); empty(cc, r); return `${n} went anyway, and said so in a way that left no room. It was the right thing for ${him(r)} and an unkind thing for you to have said, and you both knew.`; } },
  ]);
});
function empty(c: Character, r: Relationship): void {
  addNews(c, "milestone", r, `${first(r)} moved out.`);
  c.yearLog.push(`${first(r)} moved out.`);
  if (!minorsOf(c).length && kidsOf(c).every((x) => (kd(x).home ?? "away") !== "home")) {
    changeStat(c, "happiness", -3, "The house is quiet");
    stressUp(c, -4);
    c.yearLog.push("The house has gone quiet. You find yourself standing in the empty bedroom more than you'd admit.");
  }
}

registerDecision("kdBack", (c, _w, d) => {
  const r = kidFor(c, d);
  if (!r) return null;
  const k = kd(r);
  const n = first(r);
  const help = sum(c, 2200);
  const result = { text: "" };
  return ask("kdback", r, `${n} rings, and doesn't say why. Then: "Things have gone wrong. Could I come home for a bit?"`, result, d, [
    { label: "Of course. Come home", sublabel: "Open-ended", tone: "good",
      run: (cc) => { k.home = "back"; mark(k, "back"); lv(r, 9); stressUp(cc, 3); style(cc, 3, -1); return `${n} arrived with three bin bags and a plant. The first evening was easy. By the second month you had the old arguments about the bathroom again, and a new warmth underneath them.`; } },
    { label: "Yes, with terms", sublabel: "Rent, and a date", 
      run: (cc) => { k.home = "back"; mark(k, "back"); lv(r, 3); style(cc, 1, 3); bump(r, { discipline: 3 }); return `Rent, a chore chart, and a day written on the calendar. ${n} grumbled and stuck to it, and was out by the end of the following year, on ${his(r)} own feet.`; } },
    { label: "No, but let me help you find somewhere", sublabel: money(help), disabled: c.money < help,
      run: (cc) => { pay(cc, help); mark(k, "back"); lv(r, 2); return `It wasn't what ${n} had come for. But you sat down with a laptop and made it happen, and a month later ${n} had a key to a room of ${his(r)} own.`; } },
    { label: "No", tone: "danger",
      run: (cc) => { mark(k, "back"); style(cc, -3, 1); lv(r, -10); bump(r, { mood: -4 }); return `You said you couldn't, and gave the reasons. ${n} said OK, and thanked you for hearing ${him(r)} out, in a voice that sounded like an end.`; } },
  ]);
});

registerDecision("kdMeet", (c, _w, d) => {
  const r = kidFor(c, d);
  if (!r) return null;
  const k = kd(r);
  const n = first(r);
  const result = { text: "" };
  return ask("kdmeet", r, `${n} has been seeing someone for a while. Now: "I'd like you to meet them. Sunday lunch? Please, be normal."`, result, d, [
    { label: "Welcome them like family", tone: "good",
      run: (cc) => { k.met = true; lv(r, 6); style(cc, 2, 0); return `You cooked far too much. They arrived early, with flowers, looking as if they'd been practising on the doorstep. By pudding they were laughing at an old story you'd have bet money on being embarrassing for ${n}.`; } },
    { label: "Be polite but keep your guard up",
      run: (cc) => { k.met = true; lv(r, 1); return `Everything correct, nothing warm. ${n} noticed, and it sat between you for the rest of the afternoon like a quiet third guest.`; } },
    { label: "Ask a lot of questions", tone: "danger",
      run: (cc) => { k.met = true; lv(r, -6); style(cc, -1, 1); return `Where do you work. What do your parents do. What are your intentions. ${n} sat with ${his(r)} jaw tight, and called the next day to say it had been "an interview, not a lunch".`; } },
    { label: "Find a reason not to go", tone: "danger",
      run: (cc) => { k.met = true; lv(r, -8); return `A sudden appointment. ${n} said "of course," which sounded like a door being politely shut.`; } },
  ]);
});

registerDecision("kdRift", (c, _w, d) => {
  const r = kidFor(c, d);
  if (!r) return null;
  const k = kd(r);
  const n = first(r);
  const result = { text: "" };
  return ask("kdrift", r, `${n} hasn't been in touch for a long time. Then a message arrives, two lines long, which has plainly been written and deleted many times: "I think we should talk. About how it was."`, result, d, [
    { label: "Ask what you did, and listen", tone: "good",
      run: (cc) => { mark(k, "rift" + (k.rift ?? 0)); k.rift = 0; lv(r, 12); style(cc, 3, 0); if (r.status === "estranged" && random() < 0.6) r.status = "active"; mem(cc, r, "listened_to_kid", `You listened to ${n}'s side, and didn't defend yourself.`, 3); changeStat(cc, "happiness", 4, "Hearing them out"); return `It was two hours and none of it was easy. A lot of it was true, and a bit of it was about things you'd never known you'd done. You didn't argue. At the end ${n} said: "That's all I wanted. For you to hear it."`; } },
    { label: "Explain your side",
      run: (cc) => { mark(k, "rift" + (k.rift ?? 0)); lv(r, -2); style(cc, -1, 1); return `You said it had been hard, and you'd done your best, and that things were different then. All true. ${n} listened to it with a face that had heard it before.`; } },
    { label: "Write them a letter", sublabel: "Say it on paper",
      run: (cc) => { mark(k, "rift" + (k.rift ?? 0)); k.rift = Math.max(0, (k.rift ?? 0) - 1); lv(r, 5); style(cc, 2, 0); return `It took eleven drafts. The one you sent said what you wished you'd said ten years ago. ${n} didn't answer for three weeks, and then did, in three words, which was a start.`; } },
    { label: "Wait for them to come to you", tone: "danger",
      run: (cc) => { mark(k, "rift" + (k.rift ?? 0)); lv(r, -4); style(cc, -2, 0); return `You told yourself you'd reply when the time was right. The time came, and went, and the message sat on your phone with a small green dot beside it.`; } },
  ]);
});

registerDecision("kdSit", (c, _w, d) => {
  const r = kidFor(c, d);
  if (!r) return null;
  const k = kd(r);
  const n = first(r);
  const gk = c.relationships.find((g) => g.type === "grandchild" && g.alive && g.coParent === r.id && ageOf(c, g) <= 8);
  const gn = gk ? first(gk) : "the baby";
  const result = { text: "" };
  return ask("kdsit", r, `${n}'s back at work, and the cost of childcare is eating ${his(r)} pay. "Could you take ${gn} on Wednesdays? Just if you can."`, result, d, [
    { label: "Yes, every Wednesday", tone: "good",
      run: (cc) => { mark(k, "sit" + cc.age); lv(r, 6); if (gk) lv(gk, 9); stressUp(cc, 2); changeStat(cc, "happiness", 4, `Time with ${gn}`); style(cc, 2, 0); return `Wednesdays became the best day of the week and the one you needed a nap after. ${gn} learned your whole repertoire of songs, and sang them back at the wrong moments.`; } },
    { label: "A few times a year", 
      run: (cc) => { mark(k, "sit" + cc.age); lv(r, 2); if (gk) lv(gk, 3); return `${n} said that was kind. It was just not what ${he(r)} had needed, and you both pretended it was.`; } },
    { label: "No, you've earned your rest",
      run: (cc) => { mark(k, "sit" + cc.age); lv(r, -4); stressUp(cc, -1); return `${n} said it was fine. It wasn't a lie, exactly. But the next time ${he(r)} needed something ${he(r)} asked a friend.`; } },
  ]);
});

// ------------------------------------------------------------------ what you do with them (actions)

export function talkKid(c: Character, r: Relationship, dampen: number): string {
  const k = kd(r);
  const n = first(r);
  const a = ageOf(c, r);
  credit(c, r, 1.5 * dampen);
  lv(r, Math.max(1, Math.round(3 * dampen)));
  k.mood = clamp(k.mood + 1);
  if (a >= 13 && k.seen < 40) return `You asked ${n} how the day was. "Fine." You asked again, differently. "...Fine." Nothing came back, but you were there, and that gets counted.`;
  if (a >= 13) return `You and ${n} talked for twenty minutes about nothing, which is where the something always is. (+${Math.max(1, Math.round(3 * dampen))} bond)`;
  return `${n} told you about the whole day, in order, with the sound effects. (+${Math.max(1, Math.round(3 * dampen))} bond)`;
}

export function cheerKid(c: Character, r: Relationship): string {
  const k = kd(r);
  const n = first(r);
  const g = k.gift ? GIFT[k.gift] : null;
  credit(c, r, 3);
  lv(r, 5);
  k.seen = clamp(k.seen + 4);
  k.mood = clamp(k.mood + 3);
  mem(c, r, "was_there", `You were there for ${n}'s ${g ? g.word : "big moment"}.`, 1);
  return `You were there for ${n}'s ${g ? g.word : "thing"}, in the second row, phone down. ${n} looked for you in the first ten seconds, found you, and relaxed. (+5 bond)`;
}

export function dayOut(c: Character, r: Relationship): string {
  const n = first(r);
  pay(c, sum(c, 120));
  credit(c, r, 3);
  lv(r, 6);
  changeStat(c, "happiness", 3, `A day out with ${n}`);
  return `You and ${n} spent the day doing what ${he(r)} wanted: ${pick(["a long lunch and a bad film", "the park, the pond, and the good ice cream", "the arcade, where you lost at everything", "a walk with no destination, and a hot chocolate"])}. (+6 bond)`;
}

// ------------------------------------------------------------------ the yearly step

const QUEUE: Record<KidTrigger["what"], string> = { rift: "kdRift", back: "kdBack", leave: "kdLeave", meet: "kdMeet", sit: "kdSit" };
const kidQueued = (c: Character) => (c.decisions ?? []).some((q) => q.kind.startsWith("kd"));
const recent = (k: NonNullable<Relationship["kid"]>, kind: string, yrs: number, age: number) => (k.beats ?? []).some((b) => b.startsWith(kind) && /\d+$/.test(b) && age - Number(b.slice(kind.length)) < yrs);

export function kidYear(c: Character, _w: WorldState): void {
  const triggers = tickChildren(c);
  const minors = minorsOf(c);
  // what your children's lives do to yours
  for (const r of minors) {
    const k = kd(r);
    if (k.mood < 30 && random() < 0.7) { stressUp(c, 3); changeStat(c, "happiness", -2, `Worrying about ${first(r)}`); }
  }
  if (minors.length && minors.every((r) => kd(r).mood >= 72 && kd(r).seen >= 60) && random() < 0.5) changeStat(c, "happiness", 2, "Your children are doing well");
  for (const r of grownOf(c)) {
    const k = kd(r);
    if (k.home === "back") {
      c.money -= sum(c, 1500);
      if (random() < 0.3) { k.home = "away"; c.yearLog.push(`${first(r)} found a place of ${his(r)} own and moved out again, with a lot less in the bin bags this time.`); }
    }
  }
  const par = parentingOf(c);
  if (par.qAge === c.age || kidQueued(c) || c.inJail) return;

  if (triggers.length && random() < 0.9) {
    const order: KidTrigger["what"][] = ["rift", "back", "leave", "meet", "sit"];
    const t = [...triggers].sort((a, b) => order.indexOf(a.what) - order.indexOf(b.what))[0];
    queueDecision(c, { kind: QUEUE[t.what], data: { id: t.r.id } });
    par.qAge = c.age;
    return;
  }

  if (!minors.length) return;
  const opts: { kind: string; weight: number; data: Record<string, unknown>; beat: string; who: Relationship }[] = [];
  const add = (kind: string, w: number, r: Relationship, data: Record<string, unknown> = {}, cool = 0) => {
    const k = kd(r);
    if (cool && recent(k, kind, cool, c.age)) return;
    if (w > 0) opts.push({ kind, weight: w, data: { id: r.id, ...data }, beat: kind + c.age, who: r });
  };
  const deaths = c.relationships.some((x) => !x.alive && x.diedAge !== undefined && ["mother", "father", "sibling"].includes(x.type) && c.age - (x.diedAge - (x.bornOffset ?? 0)) <= 2);
  const cl = climate(c);
  for (const r of minors) {
    const k = kd(r);
    const a = ageOf(c, r);
    if (a <= 1 && !beat(k, "nights")) { mark(k, "nights"); add("kdNights", 6, r); }
    if ((a === 1 || a === 2) && !k.care && !beat(k, "care")) { mark(k, "care"); add("kdCare", 6, r); }
    if (a >= 2 && a <= 4) add("kdTantrum", 1.1, r, {}, 2);
    if (a <= 11) add("kdSick", a <= 4 ? 1.2 : 0.7, r, {}, 3);
    if (a >= 6) add("kdSchool", 0.5 + (k.school < 45 ? 3 : 0) + (k.edge > 60 ? 1 : 0), r, {}, 3);
    if (a >= 7 && a <= 14 && !k.edge) add("kdBullied", 0, r);
    if (a >= 7 && a <= 14) add("kdBullied", k.edge >= 58 ? 1.6 : k.friends < 40 || k.mood < 45 ? 2.2 : 0.25, r, {}, 4);
    if (a >= 7 && a <= 12 && k.gift && !k.fed && !beat(k, "gift")) add("kdGift", 3, r);
    if (a >= 10 && a <= 15 && k.fed && !beat(k, "quit")) add("kdQuit", k.mood < 55 ? 1.8 : 0.6, r);
    if (a >= 6 && a <= 13) {
      const topic = deaths ? "death" : cl.why.some((w) => /gone|split/.test(w)) ? "split" : c.money < 0 ? "money" : "open";
      add("kdHard", topic === "open" ? 0.9 : 3, r, { topic }, 4);
    }
    if (a >= 4 && a <= 15 && minors.length >= 2) {
      const other = minors.filter((x) => x.id !== r.id && ageOf(c, x) >= 4).sort((x, y) => y.level - x.level)[0];
      if (other && r.level + 6 < other.level) add("kdSibling", 1.2, r, { other: other.id }, 5);
    }
    if (a >= 8 && a <= 14 && !beat(k, "ask")) { mark(k, "ask"); add("kdAsk", 0.9, r); }
    if (a >= 13 && a <= 16) add("kdSilent", 0.6 + (k.seen < 50 ? 2.5 : 0), r, {}, 3);
    if (a >= 14 && a <= 17 && k.edge >= 45) add("kdFound", 0.5 + (k.edge - 45) / 12, r, {}, 3);
    if (a >= 16 && a <= 17 && !beat(k, "license")) { mark(k, "license"); add("kdLicense", 4, r); }
    if (a >= 14 && a <= 17 && !beat(k, "crush")) { mark(k, "crush"); add("kdCrush", 1.1, r); }
    if (a === 13 + Math.floor(draw(r.id, "ta") * 5) && draw(r.id, "t") < 0.12 && !k.told) add("kdTruth", 6, r);
    if (a >= 12 && a <= 17 && (k.low ?? 0) >= 2) add("kdLow", 5, r, {}, 2);
    if (a === 17 && !beat(k, "path")) add("kdPath", 6, r);
  }
  if (!opts.length) return;
  const total = opts.reduce((s, o) => s + o.weight, 0);
  const strong = opts.some((o) => o.weight >= 5);
  if (!strong && (c.decisions ?? []).length >= 1) return;
  if (!strong && random() > Math.min(0.55, 0.14 + total * 0.06)) return;
  let x = random() * total;
  let chosen = opts[0];
  for (const o of opts) { x -= o.weight; if (x <= 0) { chosen = o; break; } }
  queueDecision(c, { kind: chosen.kind, data: chosen.data });
  mark(kd(chosen.who), chosen.beat);
  par.qAge = c.age;
}
