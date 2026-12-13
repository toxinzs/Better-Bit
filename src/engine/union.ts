import type { Character, Relationship, Union, UnionIssue, UnionIssueKey } from "../types";
import { clamp } from "./util";
import { random } from "./rng";
import { ageOf } from "./people";
import { personaOf, type Persona } from "./persona";
import { kidsStance } from "./family";
import { inlawsOf } from "./inlaws";
import { queueDecision } from "./decisionQueue";
import { tell } from "./personMemory";
import { remember } from "./memory";
import { changeStat } from "./stats";
import { livingIndex, inflation } from "./where";
import { spaceHave, spaceNeed } from "./housing";
import { hooked } from "./addiction";
import { weeklyHours } from "./workplace";

// A partnership is more than a bond number. Underneath `level` there are three things that move for
// different reasons:
//   close    how known and heard each of you feels (talking, time, being there when it's hard)
//   spark    desire and romance (dates, getaways, novelty; it fades on its own and kids, stress and
//            years all pull on it)
//   strain   the weight of the outside world on the pair: your hours, money, young kids, illness,
//            a habit, a secret, a family that doesn't approve. It's recomputed every year from the
//            real state of your life and it is the thing that wears the other two down.
// Strain that goes on long enough, and isn't dealt with, hardens into an ISSUE: a named thing that is
// wrong ("you're never home"). Issues are what a partner raises, what a fight is about, and what you
// have to actually change (not just apologise for). What each person does about it comes from who they
// are: persona.ts decides how they hold it in, say it, or save it up.
// The yearly step (`unionTick`) moves `level` toward what close and spark say it should be, so the
// number everything else reads stays honest. Adults only: nothing here exists unless both are 18+.

const first = (r: Relationship) => r.name.split(" ")[0];
const scale = (c: Character) => livingIndex(c.originRegion) * inflation(c);
const money = (n: number) => `$${Math.round(n).toLocaleString()}`;
const r1 = (n: number) => Math.round(n * 10) / 10;
const sum = (o: Record<string, number> | undefined) => (o ? Object.values(o).reduce((a, b) => a + b, 0) : 0);

export const partnerNow = (c: Character): Relationship | undefined => c.relationships.find((r) => r.type === "partner" && r.alive);
export const adultCouple = (c: Character, r: Relationship): boolean => c.age >= 18 && ageOf(c, r) >= 18;

export function ensureUnion(c: Character, r: Relationship): Union | undefined {
  if (r.type !== "partner" || !r.alive || !adultCouple(c, r)) return undefined;
  if (!r.union) {
    r.union = { since: c.age - (r.married ? 4 : r.engaged ? 2 : 1), close: r.level, spark: clamp(r.level - 4), strain: 0, why: [], issues: [] };
  }
  const u = r.union;
  u.issues ??= [];
  u.why ??= [];
  return u;
}
export const newUnion = (c: Character, r: Relationship): void => {
  r.union = { since: c.age, close: clamp(r.level), spark: clamp(r.level + 6), strain: 0, why: [], issues: [] };
};
export const yearsTogether = (c: Character, r: Relationship): number => Math.max(0, c.age - (r.union?.since ?? c.age));
export const apart = (r: Relationship): boolean => !!r.union?.sep;

// ------------------------------------------------------------------ what they need (read off who they are)

// what each of them values changes what 'enough' looks like
const LIKES: Record<string, string[]> = {
  fun: ["goOut", "party", "getaway", "gift"],
  family: ["spendTime", "hobbyTogether", "checkIn"],
  freedom: ["getaway", "hobbyTogether", "goOut"],
  ambition: ["talk", "askLife", "doFavor", "stateOfUs"],
  money: ["gift", "getaway"],
  faith: ["confide", "reminisce", "talk"],
  honesty: ["talk", "confide", "stateOfUs"],
  loyalty: ["checkIn", "doFavor", "spendTime"],
};
export const likes = (r: Relationship, key: string): boolean => personaOf(r).values.some((v) => (LIKES[v] ?? []).includes(key));

const ISSUE_LABEL: Record<UnionIssueKey, string> = {
  hours: "You're never home",
  money: "Money is a constant worry",
  kids: "The kids are mostly on them",
  inlaws: "Things with your families",
  drink: "What you're hooked on",
  secret: "They feel you're keeping something from them",
  dream: "You never backed their dream",
  spark: "The romance has gone",
  unheard: "They don't feel heard",
  future: "You want different futures",
  uprooted: "The move",
  illness: "Carrying the illness alone",
  tight: "No room to breathe at home",
};
export const issueLabel = (k: UnionIssueKey): string => ISSUE_LABEL[k];

// ------------------------------------------------------------------ where the strain comes from

type Source = { key?: UnionIssueKey; w: number; why: string };

function kidsOf(c: Character): Relationship[] {
  return c.relationships.filter((k) => k.type === "child" && k.alive && !k.hidden && !k.adoption && k.status !== "placed" && ageOf(c, k) < 18);
}

export function sourcesOf(c: Character, r: Relationship): Source[] {
  const u = r.union;
  const out: Source[] = [];
  const add = (key: UnionIssueKey | undefined, w: number, why: string) => { if (w > 0) out.push({ key, w, why }); };
  const hrs = weeklyHours(c);
  const owner = !!c.business || !!c.empire;
  if (!c.retired && !c.inJail) {
    const w = (hrs >= 60 ? 24 : hrs >= 50 ? 14 : 0) + (owner ? 12 : 0);
    add("hours", Math.min(30, w), owner && hrs < 50 ? "Running a business" : "Long hours");
  }
  if ((c.stress ?? 25) >= 70) add(undefined, 8, "The job follows you home");
  const worry = c.worry ?? 0;
  add("money", (worry >= 70 ? 22 : worry >= 45 ? 12 : 0) + (c.unemp ? 12 : 0) + (r.job === "Between jobs" ? 12 : 0), c.unemp ? "You're out of work" : r.job === "Between jobs" ? "They're between jobs" : "Money worries");
  const kids = kidsOf(c);
  const small = kids.filter((k) => ageOf(c, k) < 3).length;
  const mid = kids.filter((k) => ageOf(c, k) >= 3 && ageOf(c, k) < 8).length;
  const school = kids.filter((k) => ageOf(c, k) >= 8 && ageOf(c, k) < 13).length;
  const teens = kids.filter((k) => ageOf(c, k) >= 13).length;
  let kw = (small ? 18 + (small - 1) * 8 : 0) + mid * 8 + school * 4 + (teens ? 8 + (teens - 1) * 4 : 0);
  if (u?.shared !== undefined && c.age - u.shared <= 2) kw *= 0.6; // you took on your share
  add(small || mid || teens ? "kids" : undefined, Math.round(kw), small ? "A baby in the house" : mid ? "Little kids" : teens ? "Teenagers" : "Kids");
  if (c.pregnancy) add(undefined, 6, "A pregnancy");
  if ((c.conditions ?? []).length > 0) add("illness", 10, "Your health");
  if ((r.health ?? 80) < 40 || (r.conditions ?? []).length > 0) add("illness", 14, "Their health");
  const hook = hooked(c);
  if (hook.some((a) => a.key === "alcohol" || a.key === "gambling" || a.key === "drugs")) add("drink", 20, "A habit that's taken over");
  else if (hook.length) add(undefined, 6, "A habit");
  if ((c.under?.heat ?? 0) >= 40 || (c.under?.crew?.length ?? 0) > 0) add("secret", 14, "Something you won't talk about");
  if (c.relationships.some((x) => x.affair?.ongoing && !x.affair.known)) add("secret", 8, "They can feel you're somewhere else");
  if (inlawsOf(c, r).regard <= -2) add("inlaws", 10, "Their family");
  const stance = kidsStance(r).stance;
  const plan = c.familyPlan?.plan;
  if ((stance === "wants" && plan === "never") || (stance === "doesnt" && (plan === "trying" || kids.length >= 2))) add("future", 12, "Different ideas about kids");
  if (u && (c.moves ?? 0) > (u.moves ?? c.moves ?? 0)) add("uprooted", 10, "A move");
  const need = spaceNeed(c), have = spaceHave(c);
  if (have !== null && have >= 0 && have < need) add("tight", 6, "Too little room");
  if (c.street) add(undefined, 25, "No home");
  if (r.goal?.help === "refused") add("dream", 8, "Their dream, unbacked");
  if (c.inJail) add(undefined, 20, "You're inside");
  return out;
}

const VALUE_MULT: Partial<Record<UnionIssueKey, Partial<Record<string, number>>>> = {
  hours: { ambition: 0.5, family: 1.3, fun: 1.1 },
  money: { money: 1.4, freedom: 0.85 },
  kids: { family: 0.85, freedom: 1.25 },
  secret: { honesty: 1.4, loyalty: 1.2 },
  dream: { ambition: 2 },
  inlaws: { family: 1.2, freedom: 1.3 },
  future: { family: 1.2 },
};
const scaled = (s: Source, p: Persona): number => {
  let w = s.w;
  for (const v of p.values) w *= (s.key ? VALUE_MULT[s.key]?.[v] : undefined) ?? 1;
  return w;
};
const TEMPER_MULT: Record<string, number> = { volatile: 1.2, anxious: 1.2, proud: 1.05, guarded: 1, steady: 0.85, generous: 0.85 };

export function strainOf(c: Character, r: Relationship): { strain: number; why: string[]; byKey: Partial<Record<UnionIssueKey, number>> } {
  const u = r.union!;
  const p = personaOf(r);
  const src = sourcesOf(c, r);
  let total = 0;
  const byKey: Partial<Record<UnionIssueKey, number>> = {};
  const parts: { why: string; w: number }[] = [];
  for (const s of src) {
    const w = scaled(s, p);
    total += w;
    if (s.key) byKey[s.key] = (byKey[s.key] ?? 0) + w;
    parts.push({ why: s.why, w });
  }
  total *= TEMPER_MULT[p.temper] ?? 1;
  if (u.close >= 70) total *= 0.8; // when you're close you carry things together
  else if (u.close < 40) total *= 1.15;
  if (u.helped !== undefined && c.age - u.helped <= 2) total -= 6; // you've been learning how to do this
  parts.sort((a, b) => b.w - a.w);
  return { strain: clamp(Math.round(total)), why: parts.filter((x) => x.w >= 5).slice(0, 4).map((x) => x.why), byKey };
}

// ------------------------------------------------------------------ words

export const closeWord = (n: number): string => (n >= 80 ? "Inseparable" : n >= 65 ? "Close" : n >= 50 ? "Comfortable" : n >= 35 ? "Distant" : n >= 20 ? "Strangers at home" : "Barely speaking");
export const sparkWord = (n: number): string => (n >= 75 ? "Electric" : n >= 55 ? "Warm" : n >= 40 ? "Faded" : n >= 22 ? "Dormant" : "Gone");
export const strainWord = (n: number): string => (n < 15 ? "Calm" : n < 35 ? "Some pressure" : n < 55 ? "A lot on" : "Overwhelmed");

export type Phase = "Separated" | "Rebuilding" | "Still new" | "Under strain" | "Drifting apart" | "In a rut" | "Thriving" | "Steady";
export function phaseOf(c: Character, r: Relationship): Phase | null {
  const u = r.union;
  if (!u) return null;
  if (u.sep) return "Separated";
  if (u.rebuilding !== undefined && c.age - u.rebuilding <= 2) return "Rebuilding";
  if (c.age - u.since < 2 && u.close >= 55) return "Still new";
  if (u.strain >= 55) return "Under strain";
  if (u.close < 35) return "Drifting apart";
  if (u.spark < 32 && u.close >= 42) return "In a rut";
  if (u.close >= 75 && u.spark >= 55) return "Thriving";
  return "Steady";
}

export const airedIssues = (r: Relationship): UnionIssue[] => (r.union?.issues ?? []).filter((i) => i.aired);
export const topIssue = (r: Relationship, aired?: boolean): UnionIssue | undefined => [...(r.union?.issues ?? [])].filter((i) => aired === undefined || !!i.aired === aired).sort((a, b) => b.w - a.w)[0];
export const hasIssue = (r: Relationship, k: UnionIssueKey): boolean => !!r.union?.issues.some((i) => i.key === k);
export function addIssue(r: Relationship, key: UnionIssueKey, age: number, w = 1, aired = false): void {
  const u = r.union;
  if (!u) return;
  const ex = u.issues.find((i) => i.key === key);
  if (ex) { ex.w = Math.min(4, ex.w + w); if (aired) ex.aired = true; return; }
  u.issues.push({ key, since: age, w: Math.min(4, w), aired });
}
export function easeIssue(r: Relationship, key: UnionIssueKey, by = 1): boolean {
  const u = r.union;
  const i = u?.issues.find((x) => x.key === key);
  if (!u || !i) return false;
  i.w -= by;
  if (i.w <= 0) { u.issues = u.issues.filter((x) => x !== i); return true; }
  return false;
}
export function clearIssue(r: Relationship, key: UnionIssueKey): void {
  if (r.union) r.union.issues = r.union.issues.filter((i) => i.key !== key);
}

// ------------------------------------------------------------------ what the two of you do together

// Immediate, lasting effect of doing something with them. Called from the interaction layer for every
// action, so a new action only has to be named here (or fall under the default).
const TOGETHER: Record<string, [number, number]> = {
  talk: [3, 0], spendTime: [2, 1], goOut: [3, 3], party: [1, 2], gift: [1, 2], hobbyTogether: [3, 1], makeLove: [2, 4],
  checkIn: [2, 0], confide: [4, 1], reminisce: [2, 2], askLife: [2, 0], argue: [-3, -1],
};
export function togetherBump(c: Character, r: Relationship, key: string): void {
  const u = ensureUnion(c, r);
  const t = TOGETHER[key];
  if (!u || !t) return;
  const used = r.yr && r.yr.age === c.age ? r.yr.n[key] ?? 1 : 1;
  const fade = used <= 1 ? 1 : used === 2 ? 0.6 : 0.3;
  const hit = likes(r, key) ? 1.3 : 1;
  const stretched = u.strain >= 60 ? 0.7 : 1; // hard to connect when you're both stretched
  u.close = clamp(r1(u.close + t[0] * fade * hit * stretched));
  u.spark = clamp(r1(u.spark + t[1] * fade * hit * (u.sep ? 0.5 : 1)));
}

// ------------------------------------------------------------------ living apart

export function startSeparation(c: Character, r: Relationship, by: "you" | "them", leaver: "you" | "them"): void {
  const u = ensureUnion(c, r);
  if (!u) return;
  const n = first(r);
  u.sep = { since: c.age, by, leaver };
  u.strain = 0;
  for (const k of kidsOf(c)) k.level = clamp(k.level - 3);
  changeStat(c, "happiness", -6, "Living apart");
  tell(r, c.age, "separated", leaver === "you" ? "You moved out." : "They moved out, and you let them.", -1);
  remember(c, "separated", leaver === "you" ? `You moved out of the home you shared with ${n}.` : `${n} moved out. The house was very quiet.`, "Love", { who: r.name, unique: false });
  c.yearLog.push(leaver === "you" ? `You moved out. You and ${n} are living apart.` : `${n} moved out. You are living apart.`);
}

export function endSeparation(c: Character, r: Relationship, how: "together"): void {
  const u = r.union;
  if (!u || !u.sep) return;
  const n = first(r);
  u.sep = undefined;
  u.rebuilding = c.age;
  u.close = Math.max(u.close, 48);
  u.spark = Math.max(u.spark, 38);
  for (const i of [...u.issues]) if (i.aired) easeIssue(r, i.key, 1);
  r.level = clamp(Math.max(r.level, 52));
  tell(r, c.age, "came_back", "You tried again.", 2);
  remember(c, "reconciled", `You and ${n} decided to try again.`, "Love", { who: r.name, unique: false });
  c.yearLog.push(`You and ${n} are back under one roof, and trying again.`);
  void how;
}

// what a divorce does beyond the paperwork: friends choose, kids feel it, it's remembered
export function divorceFallout(c: Character, r: Relationship, wasMarried: boolean): string {
  const n = first(r);
  const parts: string[] = [];
  const kids = kidsOf(c);
  for (const k of kids) { k.level = clamp(k.level - 4); }
  if (kids.length) { c.stress = clamp((c.stress ?? 25) + 4); parts.push(`${kids.length === 1 ? "Your child is" : "The kids are"} quieter than before.`); }
  const friends = c.relationships.filter((x) => x.alive && x.type === "friend" && x.level >= 35 && x.id !== r.id);
  const sided = friends.filter(() => random() < 0.3).slice(0, 2);
  for (const f of sided) f.level = clamp(f.level - 5);
  if (sided.length) parts.push(`${first(sided[0])}${sided.length > 1 ? ` and ${first(sided[1])}` : ""} got awkward about ${n}.`);
  if (wasMarried) {
    remember(c, "divorced", `You and ${n} divorced.`, "Love", { who: r.name, unique: false });
    c.worry = clamp((c.worry ?? 0) + 4);
  }
  if (c.familyPlan?.withId === r.id) c.familyPlan = { plan: "open", since: c.age, tried: 0 };
  r.union = undefined;
  return parts.join(" ");
}

// ------------------------------------------------------------------ how open each of you is to someone else

// how restless a partnership has made someone: 0 when it's good, up to ~0.5 when it's hollow
export function restless(c: Character, r: Relationship): number {
  const u = r.union;
  if (!u) return 0;
  let x = (55 - u.close) / 110 + (42 - u.spark) / 160 + (u.sep ? 0.15 : 0);
  if (u.mid !== undefined && c.age - u.mid <= 3) x += 0.1;
  return clamp(x, -0.12, 0.5);
}

// ------------------------------------------------------------------ the year

let endAuto: ((c: Character, r: Relationship) => void) | undefined;
export const onDeadMarriage = (f: (c: Character, r: Relationship) => void): void => { endAuto = f; };
const MILESTONES = [1, 5, 10, 15, 20, 25, 30, 40, 50];
const queued = (c: Character, ...kinds: string[]) => (c.decisions ?? []).some((d) => kinds.includes(d.kind));

export function unionTick(c: Character): void {
  for (const x of c.relationships) if (x.union && x.type !== "partner") x.union = undefined; // it ended, or never was
  const r = partnerNow(c);
  if (!r) return;
  const u = ensureUnion(c, r);
  if (!u) return;
  const p = personaOf(r);
  const n = first(r);
  const years = c.age - u.since;
  const yrs = r.yr && r.yr.age === c.age - 1 ? r.yr.n : {};
  const did = sum(yrs);
  const romantic = (yrs.goOut ?? 0) + (yrs.getaway ?? 0) + (yrs.makeLove ?? 0) + (yrs.party ?? 0);
  const kids = kidsOf(c);
  const affairOn = c.relationships.some((x) => x.affair?.ongoing && !x.affair.known);

  if (c.inJail) {
    u.close = clamp(r1(u.close - 5));
    u.spark = clamp(r1(u.spark - 4));
    return;
  }

  // ---- apart: the years go by
  if (u.sep) {
    u.close = clamp(r1(u.close - 1.5 + Math.min(4, did * 0.8)));
    u.spark = clamp(r1(u.spark - 2));
    u.strain = 0;
    u.why = [];
    if (u.sep.leaver === "you") {
      const cost = Math.round(9000 * scale(c));
      c.money = Math.max(0, c.money - cost);
      c.yearLog.push(`Keeping two homes cost you ${money(cost)} this year.`);
      c.worry = clamp((c.worry ?? 0) + 3);
    }
    for (const k of kids) k.level = clamp(k.level - 1);
    r.level = clamp(Math.round(r.level + (0.6 * u.close + 0.3 * u.spark - 5 - r.level) * 0.4));
    const away = c.age - u.sep.since;
    if (away >= 3 && !queued(c, "unApartEnd")) {
      // three years is a decision made by default
      queueDecision(c, { kind: "unApartEnd", relId: r.id, data: { forced: true } });
    } else if (away >= 1 && !queued(c, "unApartEnd") && u.qAge !== c.age) {
      u.qAge = c.age;
      queueDecision(c, { kind: "unApartEnd", relId: r.id });
    }
    return;
  }

  // ---- the pressure on the pair, this year
  const s = strainOf(c, r);
  u.strain = s.strain;
  u.why = s.why;
  u.moves = c.moves ?? 0;

  // ---- closeness
  let dc = 0;
  if (years < 2) dc += 3;
  dc += 1.5; // a shared home carries its own ordinary contact
  dc -= u.strain * 0.08;
  if (years >= 3) dc -= 0.6;
  if (did === 0) dc -= 2.2; // nothing deliberate together, all year
  else dc += Math.min(3, did * 0.4);
  dc -= 0.8 * Math.min(4, u.issues.length);
  if (u.close > 70) dc -= (u.close - 70) * 0.12; // nothing stays perfect without being tended
  if (affairOn) dc -= 4;
  if (p.values.includes("family") && kids.length && u.close >= 45) dc += 1.5;
  if (p.values.includes("money") && (c.worry ?? 0) < 25) dc += 1.5;
  if (u.helped !== undefined && c.age - u.helped <= 2) dc += 2;
  dc += random() * 2 - 1;
  // a long partnership settles: left alone it cools to a quiet, ordinary level, not to nothing. Only a real
  // cause (an affair, heavy strain, a year in jail) takes it lower than that.
  const settle = years >= 6 && !affairOn && u.strain < 55 ? 36 : 0;
  u.close = clamp(r1(Math.max(u.close >= settle ? settle : 0, u.close + dc)));

  // ---- spark
  let ds = years < 2 ? 5 : -1.5;
  if (ds < 0 && p.values.includes("fun") && romantic === 0) ds *= 1.4;
  ds -= u.strain * 0.07;
  if (kids.some((k) => ageOf(c, k) < 3)) ds -= 2;
  if (romantic === 0) ds -= 2;
  if (u.spark > 65) ds -= (u.spark - 65) * 0.1;
  if (u.spark < 35 && ds < 0) ds *= 0.5; // there's a floor most long partnerships settle on
  if (affairOn) ds -= 5;
  ds += random() * 2 - 1;
  u.spark = clamp(r1(u.spark + ds));

  // ---- what you said you'd change
  const kept: string[] = [];
  const broken: string[] = [];
  u.promises = (u.promises ?? []).filter((pr) => {
    if (pr.age > c.age - 1) return true;
    const live = (s.byKey[pr.key] ?? 0) >= 8 || (pr.key === "spark" && u.spark < 40) || (pr.key === "unheard" && u.close < 45);
    (live ? broken : kept).push(pr.key);
    return false;
  });
  for (const k of kept) { u.close = clamp(r1(u.close + 5)); easeIssue(r, k as UnionIssueKey, 2); tell(r, c.age, "kept_word", `You did what you said you would about ${ISSUE_LABEL[k as UnionIssueKey].toLowerCase()}.`, 1); c.yearLog.push(`${n} noticed you'd done what you said you would. It meant more than the words had.`); }
  for (const k of broken) { u.close = clamp(r1(u.close - 7)); addIssue(r, k as UnionIssueKey, c.age, 1, true); tell(r, c.age, "broken_word", `You said you'd change, and it stayed the same.`, -2); c.yearLog.push(`${n} remembered what you promised, and what happened instead.`); }

  // ---- strain that goes on and isn't dealt with hardens into something named
  const crystal = clamp(0.35 + (50 - u.close) / 150 + (p.conflict === "keeps score" ? 0.2 : 0) - (u.talked === c.age - 1 ? 0.15 : 0), 0.1, 0.8);
  for (const key of Object.keys(s.byKey) as UnionIssueKey[]) {
    const w = s.byKey[key] ?? 0;
    u.gone ??= {};
    if (w < 8) continue;
    u.gone[key] = 0;
    const ex = u.issues.find((i) => i.key === key);
    if (ex) ex.w = Math.max(ex.w, Math.min(4, Math.round(w / 8) + 1));
    else if (random() < crystal) addIssue(r, key, c.age, Math.min(3, Math.round(w / 8)));
  }
  if (u.spark < 32 && !hasIssue(r, "spark") && random() < 0.6) addIssue(r, "spark", c.age, 2);
  if (u.close < 38 && !hasIssue(r, "unheard") && random() < 0.6) addIssue(r, "unheard", c.age, 2);
  for (const i of [...u.issues]) {
    if (i.key === "spark") { if (u.spark >= 50) clearIssue(r, "spark"); continue; }
    if (i.key === "unheard") { if (u.close >= 55) clearIssue(r, "unheard"); continue; }
    if ((s.byKey[i.key] ?? 0) >= 8) continue;
    u.gone ??= {};
    u.gone[i.key] = (u.gone[i.key] ?? 0) + 1;
    if (u.gone[i.key]! >= 2 || random() < 0.5) {
      clearIssue(r, i.key);
      if (i.aired) c.yearLog.push(`${n} stopped bringing up ${ISSUE_LABEL[i.key].toLowerCase()}. It has eased.`);
    }
  }
  // a goal you refused is only an issue while it stands
  if (r.goal?.help !== "refused") clearIssue(r, "dream");

  // ---- the number everyone else reads follows what's underneath
  const trust = r.trust ?? 80;
  const target = 0.65 * u.close + 0.35 * u.spark - Math.max(0, 60 - trust) * 0.3;
  const move = clamp(Math.round((target - r.level) * 0.5), -15, 15);
  r.level = clamp(r.level + move);

  // ---- a marriage that has been dead for years ends on paper
  const dead = u.close < 12 && r.level < 22;
  u.low = dead ? (u.low ?? 0) + 1 : 0;
  if (r.married && (u.low ?? 0) >= 3) {
    // nobody decided; it just ended
    c.yearLog.push(`You and ${n} had been over for years. This year it was made official.`);
    endAuto?.(c, r);
    return;
  }

  // ---- a stretch of rebuilding ends
  if (u.rebuilding !== undefined && c.age - u.rebuilding > 2) u.rebuilding = undefined;

  // ---- something to decide, at most once a year, and never on top of a crisis already waiting
  if (u.qAge === c.age || queued(c, "afCaught", "afFound", "afPressure", "afAsk", "unApart", "unTalk", "unFight", "unRut", "unMile", "unCrisis", "unMid", "unApartEnd")) return;
  const open = u.issues.length;
  const style = p.conflict;
  const q = (kind: string, data?: Record<string, string | number | boolean>) => { u.qAge = c.age; queueDecision(c, { kind, relId: r.id, data }); };
  if (r.married && u.close < 30 && r.level < 36 && years >= 2 && random() < (u.close < 15 ? 0.6 : 0.3)) return q("unApart");
  if (open > 0 && u.strain >= 40 && (p.temper === "volatile" || style === "confronts" || style === "keeps score") && random() < 0.16 + u.strain / 420) return q("unFight");
  const talkP = ({ confronts: 0.36, "keeps score": 0.24, withdraws: 0.12, smooths: 0.08 } as Record<string, number>)[style] ?? 0.15;
  if ((open > 0 || u.close < 45) && random() < talkP * (0.5 + open * 0.4 + Math.max(0, 50 - u.close) / 60)) return q("unTalk");
  if (r.married && MILESTONES.includes(years)) return q("unMile");
  if (u.spark < 32 && u.close >= 42 && years >= 3 && random() < 0.22) return q("unRut");
  if (ageOf(c, r) >= 25 && ageOf(c, r) <= 60 && r.job && !["Retired", "Student", "Between jobs"].includes(r.job) && random() < 0.03) return q("unCrisis", { kind: "laidoff" });
  if (ageOf(c, r) >= 40 && ageOf(c, r) <= 55 && u.mid === undefined && random() < 0.05) return q("unMid");
}
