import type { BossStyle, Character, Job, Relationship, WorkLife, Workplace, WorldState } from "../types";
import { clamp, randomInt } from "./util";
import { random } from "./rng";
import { changeStat } from "./stats";
import { personaOf } from "./persona";
import { addPerson, ageOf } from "./people";
import { queueDecision } from "./decisionQueue";
import { FIELD_TALENT, MIN_YEARS } from "../data/careers";
import { hasActiveCondition } from "./worldState";

// A job is a place, not a number. This is the state of THIS employer (who your boss is and how they
// run things, who's in your corner, who's after the same step, how you feel about going in, how long the
// week really is) and of the career that follows you from one employer to the next (what your field
// thinks of you, how close you are to the edge, the moments you'd tell the story with).
//
//   sat     how you feel about the job. Worked out each year from real things (pay, hours, the boss, the
//           work, the place, the commute, being stuck) and shown with its reasons, never a bare number.
//   burn    how far gone you are. Hours, stress, broken sleep and a bad place wear it up; time off, a
//           shorter week and a place you like wear it down. Past 70 your work and body pay for it.
//   rep     what your field thinks of you. It follows you: headhunters, interviews, references.
//
// The people are the ones from people.ts (the boss and two coworkers every workplace gets); this file only
// decides who they are TO you, from their persona. Decisions live in workLife.ts.

export const rel = (c: Character, id?: string): Relationship | undefined => (id ? c.relationships.find((x) => x.id === id && x.alive) : undefined);
export const fullTime = (c: Character): boolean => !!c.job && c.job.kind === "fulltime" && !c.inJail && !c.retired;
const first = (r: Relationship) => r.name.split(" ")[0];

// ------------------------------------------------------------------ the career that follows you

export function ensureWork(c: Character): WorkLife {
  if (!c.work) {
    const years = Object.values(c.fieldYears ?? {}).reduce((s, n) => s + n, 0);
    c.work = { rep: clamp(46 + Math.min(14, years * 1.5) + ((c.job?.perf ?? 55) - 55) / 4), burn: 15, wins: [] };
  }
  const w = c.work;
  w.wins ??= [];
  return w;
}

export function addWin(c: Character, text: string): void {
  const w = ensureWork(c);
  w.wins.push({ age: c.age, text });
  if (w.wins.length > 9) w.wins.shift();
}

export const repWord = (n: number): string => (n >= 82 ? "A name in the field" : n >= 66 ? "Well regarded" : n >= 46 ? "Known and fine" : n >= 30 ? "A mixed reputation" : "Damaged goods");
export const burnWord = (n: number): string => (n >= 85 ? "At the edge" : n >= 70 ? "Running on fumes" : n >= 50 ? "Worn down" : n >= 30 ? "Getting by" : "Rested");
export const satWord = (n: number): string => (n >= 80 ? "You love it" : n >= 62 ? "Happy enough" : n >= 45 ? "It's a job" : n >= 30 ? "Restless" : "Miserable");

// ------------------------------------------------------------------ the boss, from who they are

export const STYLE: Record<BossStyle, { word: string; line: string }> = {
  backer: { word: "Backs their people", line: "Goes in to bat for the people who work for them, and remembers who did the work." },
  fair: { word: "Straight and even-handed", line: "Says what they think, rewards what they see, and doesn't play games." },
  "hands-off": { word: "Leaves you to it", line: "Hardly looks over your shoulder. That's freedom, or it's being on your own, depending on the week." },
  micromanager: { word: "Needs to see everything", line: "Wants every draft, every update, every reason. Trust is something you earn in small instalments." },
  "credit-taker": { word: "Likes the credit", line: "Good at the room, better at the slide with their name on it." },
  volatile: { word: "Runs hot", line: "Warm one day, a storm the next. You learn to read the door before you go in." },
};

export function styleOf(r: Relationship): BossStyle {
  const p = personaOf(r);
  if (p.temper === "volatile") return "volatile";
  if (p.temper === "anxious" || (p.conflict === "keeps score" && p.temper === "guarded")) return "micromanager";
  if (p.temper === "proud" || (p.values.includes("ambition") && p.conflict === "keeps score")) return "credit-taker";
  if (p.temper === "generous" || p.values.includes("loyalty") || p.values.includes("family")) return "backer";
  if (p.values.includes("honesty") || p.temper === "steady") return "fair";
  return "hands-off";
}

export const bossOf = (c: Character): Relationship | undefined => {
  const wp = c.job?.wp;
  return rel(c, wp?.boss) ?? c.relationships.find((r) => r.type === "coworker" && r.boss && r.alive);
};
export const bossStyle = (c: Character): BossStyle | undefined => { const b = bossOf(c); return b ? styleOf(b) : undefined; };

const mentorScore = (c: Character, r: Relationship): number => {
  const p = personaOf(r);
  return (ageOf(c, r) >= c.age + 4 ? 2 : 0) + (p.values.some((v) => v === "loyalty" || v === "family" || v === "honesty") ? 1 : 0) + (p.temper === "generous" || p.temper === "steady" ? 1 : 0) + (r.level >= 50 ? 1 : 0);
};
const rivalScore = (c: Character, r: Relationship): number => {
  const p = personaOf(r);
  return (p.values.some((v) => v === "ambition" || v === "money") ? 2 : 0) + (p.temper === "proud" || p.temper === "guarded" ? 1 : 0) + (p.conflict === "keeps score" || p.conflict === "confronts" ? 1 : 0) + (Math.abs(ageOf(c, r) - c.age) <= 8 ? 1 : 0);
};

// what a coworker is TO you: the boss, the mentor, the rival, or just a colleague
export function roleOf(c: Character, r: Relationship): "boss" | "mentor" | "rival" | "colleague" {
  const wp = c.job?.wp;
  if (r.boss && r.type === "coworker") return "boss";
  if (wp?.mentor === r.id) return "mentor";
  if (wp?.rival === r.id) return "rival";
  return "colleague";
}

// ------------------------------------------------------------------ the place

export function ensureWorkplace(c: Character): Workplace | null {
  const j = c.job;
  if (!j || j.kind !== "fulltime") return null;
  const fresh = !j.wp;
  const wp: Workplace = (j.wp ??= { sat: 55, why: [], hrs: j.hours ?? 40 });
  wp.beats ??= [];
  const staff = c.relationships.filter((r) => r.type === "coworker" && r.alive);
  const boss = staff.find((r) => r.boss);
  wp.boss = boss?.id;
  if (!rel(c, wp.mentor) || !staff.some((r) => r.id === wp.mentor)) wp.mentor = undefined;
  if (!rel(c, wp.rival) || !staff.some((r) => r.id === wp.rival)) wp.rival = undefined;
  // who is who, decided once, from who they are
  if (!wp.beats.includes("roles") && staff.length) {
    wp.beats.push("roles");
    const rest = staff.filter((r) => !r.boss);
    const m = rest.map((r) => ({ r, s: mentorScore(c, r) })).sort((a, b) => b.s - a.s)[0];
    if (m && m.s >= 4 && !wp.mentor) wp.mentor = m.r.id;
    const v = rest.filter((r) => r.id !== wp.mentor).map((r) => ({ r, s: rivalScore(c, r) })).sort((a, b) => b.s - a.s)[0];
    if (v && v.s >= 3 && !wp.rival) wp.rival = v.r.id;
  }
  wp.raised ??= j.since ?? c.age;
  if (fresh) {
    const f = satFactors(c);
    wp.sat = satTarget(c);
    wp.why = f.slice().sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta)).slice(0, 4).map((x) => `${x.delta > 0 ? "+" : "-"} ${x.label}`);
  }
  return wp;
}

// ------------------------------------------------------------------ the week

export function commuteMins(j: Job | null | undefined): number {
  const t = j?.company?.commute ?? "";
  if (/around the corner/i.test(t)) return 3;
  const m = /(\d+)/.exec(t);
  return m ? Number(m[1]) : 20;
}

export const benefitsOf = (j: Job | null | undefined): string[] => j?.company?.benefits ?? [];
export const hasBenefit = (j: Job | null | undefined, name: string): boolean => benefitsOf(j).includes(name);

/** The working week as it's really lived: the contract, the grind, the crunch, the stretch, half the commute. */
export function weeklyHours(c: Character): number {
  const j = c.job;
  if (!j) return c.business ? 50 : 0;
  const wp = j.wp;
  const rung = j.rung ?? 0;
  let h = j.hours ?? 40;
  if (j.kind === "fulltime") {
    h += rung >= 4 ? 5 : rung >= 3 ? 3 : 0;
    if (c.workMode === "grind") h += 10;
    else if (c.workMode === "coast") h -= 4;
    if (wp?.crunch !== undefined && c.age - wp.crunch <= 0) h += 8;
    if (wp?.stretch !== undefined && c.age - wp.stretch <= 3) h += 5;
    if (wp?.flex === "hours") h -= 5;
    if (wp?.flex !== "remote") h += Math.round((commuteMins(j) * 2 * 5) / 60 / 2);
  }
  return Math.max(0, Math.round(h));
}

// ------------------------------------------------------------------ what the perks actually do

export const PERK_DOES: Record<string, string> = {
  "Health cover": "Your medical bills are covered (without it, in a private-insurance country, you pay in full)",
  "Pension match": "The employer adds to your retirement account (without it, nothing is added)",
  "Paid holidays": "Time off costs nothing and rests you twice as well",
  "Flexible shifts": "Wears you down less, and a flexible week is easy to ask for",
  "Friendly team": "A warm place to be; your rapport can't sink far",
  "Training budget": "Courses cost half",
  "Training programmes": "Courses cost half",
  "Learning stipend": "Courses cost half",
  "Career ladder": "One less year in each role before you can move up",
  "Bonus scheme": "A good year comes with a bonus",
  "Overtime pay": "Hours past 45 are paid",
  "Relocation help": "A move for the job doesn't cost you",
  "Staff discount": "Little savings that add up to a nicer mood",
  "Free meals on shift": "Little savings that add up to a nicer mood",
};

const PUBLIC_PENSION = ["Public Service", "Healthcare", "Education & Care"];

/** Does your employer top up your retirement account? Old jobs with no company on file always did. */
export function matchEligible(c: Character): boolean {
  const j = c.job;
  if (!j) return true;
  if (!j.company) return true;
  return hasBenefit(j, "Pension match") || PUBLIC_PENSION.includes(j.field ?? "") || j.company.size === "Corporation";
}

/** In a private-insurance country, does your job's plan cover you? */
export function employerCover(c: Character): boolean {
  const j = c.job;
  if (!j || !j.company) return true;
  return hasBenefit(j, "Health cover") || j.company.size === "Corporation" || PUBLIC_PENSION.includes(j.field ?? "");
}

export function overtimePay(c: Character, gross: number): number {
  const j = c.job;
  if (!j || j.kind !== "fulltime" || !hasBenefit(j, "Overtime pay")) return 0;
  const h = Math.min(60, weeklyHours(c));
  return h > 45 ? Math.round((gross * (h - 45)) / 40 * 0.5) : 0;
}

export const courseDiscount = (c: Character): number => (["Training budget", "Training programmes", "Learning stipend"].some((b) => hasBenefit(c.job, b)) ? 0.5 : 1);

/** what you're paid while you're on leave: 1 otherwise */
export function leaveFactor(c: Character): number {
  const l = c.work?.leave;
  return l && l.since < c.age ? l.pay : 1;
}

// ------------------------------------------------------------------ the place and you

type Factor = { label: string; delta: number };

const CULTURE: { re: RegExp; fit: (p: NonNullable<Character["personality"]>) => Factor }[] = [
  { re: /Friendly and informal|Family-run/, fit: (p) => ({ label: "A warm place to be", delta: 2 + (p.a - 50) * 0.06 + (p.e - 50) * 0.04 }) },
  { re: /Fast-paced/, fit: (p) => ({ label: (p.c - 50) - (p.n - 50) >= 0 ? "The pace suits you" : "The pace wears on you", delta: ((p.c - 50) - (p.n - 50)) * 0.07 }) },
  { re: /Professional and structured/, fit: (p) => ({ label: p.c >= p.o ? "Clear rules suit you" : "The rules feel tight", delta: (p.c - p.o) * 0.06 }) },
  { re: /Laid-back/, fit: (p) => ({ label: "A relaxed place", delta: 2 + (p.n - 50) * 0.04 - (p.c - 50) * 0.02 }) },
  { re: /Ambitious/, fit: (p) => ({ label: (p.c + p.e) / 2 >= 50 ? "People here are going somewhere, and so are you" : "Everyone's racing and you're not", delta: ((p.c + p.e) / 2 - 50) * 0.08 }) },
  { re: /Old-school and stable/, fit: (p) => ({ label: p.o >= 55 ? "Too set in its ways for you" : "Stable and settled", delta: (50 - p.o) * 0.07 + (p.n - 50) * 0.03 }) },
  { re: /Young, loud/, fit: (p) => ({ label: (p.e + p.o) / 2 >= 50 ? "Loud, in a way you like" : "Louder than you'd choose", delta: ((p.e + p.o) / 2 - 50) * 0.08 }) },
];

export function topOfLadder(c: Character, j: Job): number {
  if (j.company?.size === "Small business") return 3;
  return j.requiresCollege || j.needsMajor || c.hasCollegeDegree || (c.degrees ?? []).length > 0 ? 5 : 4;
}

/** Everything that decides how you feel about this job, with its reasons. */
export function satFactors(c: Character, world?: WorldState): Factor[] {
  const j = c.job;
  if (!j || j.kind !== "fulltime") return [];
  const wp = j.wp;
  const out: Factor[] = [];
  const add = (label: string, delta: number) => { if (Math.abs(delta) >= 0.5) out.push({ label, delta: Math.round(delta) }); };
  const hrs = weeklyHours(c);
  const worry = c.worry ?? 0;
  const style = bossStyle(c);
  // pay
  if (worry >= 60) add("The money doesn't stretch", -7);
  else if (worry <= 25) add("Pay that covers things", 3);
  if (wp && c.age - (wp.raised ?? j.since ?? c.age) >= 3) add("No real raise in years", -5);
  // the week
  if (hrs >= 55) add("Punishing hours", -10);
  else if (hrs >= 48) add("Long hours", -5);
  else if (hrs <= 40) add("A reasonable week", 2);
  if (wp?.flex === "remote") add("Working from home", 3);
  if (wp?.flex === "hours") add("A week you control", 2);
  // people
  add("Your boss and team", ((j.rapport ?? 50) - 50) * 0.2);
  if (style === "backer") add("A boss who backs you", 4);
  else if (style === "fair") add("A boss who's straight with you", 2);
  else if (style === "micromanager") add("A boss who hovers", -5);
  else if (style === "credit-taker") add("Someone else gets the credit", -4);
  else if (style === "volatile") add("A boss who runs hot", -6);
  else if (style === "hands-off") add(((c.personality?.c ?? 50) >= 50) ? "Left to get on with it" : "Nobody steering", ((c.personality?.c ?? 50) >= 50) ? 2 : -2);
  if (wp?.mentor && (wp.beats ?? []).includes("mentoring")) add("Someone in your corner", 4);
  if (wp?.contest) add("A rival going for the same step", -3);
  // the work itself
  const field = j.field ?? "";
  const talent = c.talents?.[FIELD_TALENT[field] ?? "business"] ?? 50;
  add(talent >= 50 ? "Work that suits you" : "Work that doesn't suit you", (talent - 50) * 0.12);
  // getting somewhere
  const top = topOfLadder(c, j);
  const yrs = Math.max(0, c.age - (j.since ?? c.age));
  if ((j.rung ?? 0) < top && yrs >= (MIN_YEARS[j.rung ?? 0] ?? 3) + 2 && (j.perf ?? 55) >= 65) add("Stuck at the same level", -5);
  if (wp?.passed !== undefined && c.age - wp.passed <= 1) add("Passed over", -5);
  if (yrs <= 2 && (j.rung ?? 0) >= 1) add("Moving up", 3);
  // the place
  const co = j.company;
  const pers = c.personality;
  if (co && pers) for (const k of CULTURE) if (k.re.test(co.culture)) { const f = k.fit(pers); add(f.label, f.delta); break; }
  const mins = commuteMins(j);
  if (wp?.flex !== "remote") { if (mins >= 40) add("A long commute", -4); else if (mins <= 10) add("A short commute", 2); }
  const perks = benefitsOf(j).filter((b) => ["Flexible shifts", "Paid holidays", "Health cover", "Friendly team", "Career ladder"].includes(b)).length;
  add("Perks that matter", Math.min(3, perks * 1.5));
  // you, and what's going on around you
  const burn = c.work?.burn ?? 15;
  if (burn >= 60) add("Exhaustion", -(burn - 55) * 0.2);
  const kids = c.relationships.filter((r) => r.type === "child" && r.alive && ageOf(c, r) < 13).length;
  if (kids && hrs >= 50) add("Missing the kids", -4);
  if ((c.work?.rep ?? 50) >= 75) add("Respected in your field", 2);
  if (wp?.rumour !== undefined && c.age - wp.rumour <= 1) add("Redundancies in the air", -6);
  else if (world && hasActiveCondition(world, "recession")) add("Nobody feels safe", -2);
  return out;
}

export const satTarget = (c: Character, world?: WorldState): number => clamp(52 + 1.6 * satFactors(c, world).reduce((s, x) => s + x.delta, 0));

// ------------------------------------------------------------------ the boss changes

/** The boss moves on (promoted away, poached, retired) and somebody new takes the chair. */
export function bossChange(c: Character, why: "moved" | "rival"): Relationship | undefined {
  const j = c.job;
  if (!j) return undefined;
  const old = bossOf(c);
  let from = "";
  if (old) {
    old.boss = false;
    from = first(old);
    if (old.level >= 55) old.type = "friend";
    else c.relationships = c.relationships.filter((r) => r.id !== old.id);
  }
  let boss: Relationship | undefined;
  const wp = ensureWorkplace(c);
  if (why === "rival" && wp?.rival) {
    boss = rel(c, wp.rival);
    if (boss) { boss.boss = true; boss.job = "Manager"; wp.rival = undefined; }
  }
  if (!boss) boss = addPerson(c, { type: "coworker", age: clamp(c.age + randomInt(-2, 12), 26, 66), level: randomInt(30, 50), fields: { boss: true, job: "Manager" } });
  j.rapport = clamp(48 + randomInt(-6, 8));
  const w2 = ensureWorkplace(c);
  if (w2) w2.boss = boss.id;
  c.yearLog.push(`${from ? `${from} moved on. ` : ""}${first(boss)} is your boss now.`);
  return boss;
}

// ------------------------------------------------------------------ the year

const isQueued = (c: Character, ...kinds: string[]) => (c.decisions ?? []).some((d) => kinds.includes(d.kind));

export function tickWorkplace(c: Character, world: WorldState): void {
  const w = ensureWork(c);
  if (w.leave && w.leave.since < c.age) w.leave = undefined;
  const j = c.job;
  if (!j || j.kind !== "fulltime" || c.inJail || c.retired) {
    w.burn = clamp(w.burn - 8);
    if (!j && c.unemp && c.age - c.unemp.since >= 2) w.rep = clamp(w.rep - 2);
    return;
  }
  const wp = ensureWorkplace(c)!;
  const hrs = weeklyHours(c);
  wp.hrs = hrs;
  const stress = c.stress ?? 25;

  // the boss and your rapport are the same relationship seen from two sides
  const boss = bossOf(c);
  if (boss) {
    const rp = j.rapport ?? 50;
    const mix = (rp + boss.level) / 2;
    j.rapport = clamp(rp + (mix - rp) * 0.4);
    boss.level = clamp(Math.round(boss.level + (mix - boss.level) * 0.4));
  }
  if (hasBenefit(j, "Friendly team")) j.rapport = Math.max(j.rapport ?? 50, 40);

  // how far gone you are
  const kidsSmall = c.relationships.filter((r) => r.type === "child" && r.alive && ageOf(c, r) < 3).length;
  const why: string[] = [];
  let d = -4;
  if (hrs > 44) { d += (hrs - 44) * 0.9; why.push("a long week"); }
  if (hrs <= 40) d -= 3;
  if (stress > 60) { d += (stress - 60) * 0.25; why.push("stress"); }
  if (c.workMode === "grind") { d += 5; why.push("the grind"); } else if (c.workMode === "coast") d -= 5;
  if (kidsSmall) { d += 2 * Math.min(2, kidsSmall); why.push("broken sleep"); }
  if (wp.sat < 35) { d += 3; why.push("a job you dislike"); } else if (wp.sat > 70) d -= 2;
  if (hasBenefit(j, "Flexible shifts") || hasBenefit(j, "Paid holidays")) d -= 2;
  if (c.work?.restAge === c.age) d -= 6;
  w.burn = clamp(w.burn + d);
  if (w.burn >= 70) {
    changeStat(c, "health", -1, "Burnout");
    changeStat(c, "happiness", -1, "Running on empty");
  }

  // how you feel about it
  const target = satTarget(c, world);
  const f = satFactors(c, world);
  wp.sat = clamp(wp.sat + (target - wp.sat) * 0.6 + (random() - 0.5) * 4);
  wp.why = f.slice().sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta)).slice(0, 4).map((x) => `${x.delta > 0 ? "+" : "-"} ${x.label}`);
  wp.low = wp.sat < 42 ? (wp.low ?? 0) + 1 : 0;
  if (wp.sat >= 70) changeStat(c, "happiness", 1, "Work you like");
  else if (wp.sat < 35) changeStat(c, "happiness", -2, "A job you dislike");

  // what your field thinks
  w.rep = clamp(w.rep + ((j.perf ?? 55) - 60) / 15 - (w.rep - 60) * 0.04);

  // a job that eats the week eats the kids' time too
  if (hrs >= 55) {
    for (const k of c.relationships) if (k.type === "child" && k.alive && ageOf(c, k) < 13 && !k.adoption) k.level = clamp(k.level - 2);
  }

  // the redundancies in the air
  if (wp.rumour === undefined || c.age - wp.rumour >= 2) {
    const size = j.company?.size;
    const p = (hasActiveCondition(world, "recession") ? 0.22 : 0.025) + ((j.perf ?? 55) < 50 ? 0.1 : 0) + (size === "Small business" ? 0.02 : 0) - (c.inUnion ? 0.03 : 0);
    if (!isQueued(c, "wkWarning") && random() < p && c.age - (wp.protect ?? -9) > 1) {
      wp.rumour = c.age;
      queueDecision(c, { kind: "wkWarning" });
    }
  }
  if (w.burn >= 85 && !isQueued(c, "wkBurnout")) queueDecision(c, { kind: "wkBurnout" });
}
