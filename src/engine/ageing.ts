import type { Character, EventChoice, LifeEvent, PlayerCondition, Relationship, WorldState } from "../types";
import { clamp, randomInt } from "./util";
import { random } from "./rng";
import { changeStat } from "./stats";
import { ageOf, uid } from "./people";
import { registerDecision, finishDecision, queueDecision } from "./decisionQueue";
import { remember } from "./memory";
import { tell, noteHistory } from "./personMemory";
import { addNews } from "./relatives";
import { partnerNow, ensureUnion, addIssue, apart } from "./union";
import { first, sum } from "./friends";
import { getRegion } from "../data/regions";
import { medicalBill, playerConditionDef, treatCondition, treatmentCost } from "./health";
import { personaOf } from "./persona";
import { kidsOf, ensureKid } from "./kidLife";
import { hostedAway } from "./careState";

// Growing old, as a life and not a number. Your body keeps a margin (frailty) that shrinks with age, illness and
// neglect; long illnesses have stages; a fall, a diagnosis or a bad winter is the day the question changes from
// "how long" to "how". Then the real choices: who helps you, where you live, what you give up and what you keep,
// what you want from the last years, and who you spend them with. The same system runs from the other side: your
// parents get old while you are busy, and what you do about it costs money, time and your family's patience.
// What your children do for you is what your parenting, years ago, made them willing to do.

const money = (n: number) => `$${Math.round(n).toLocaleString()}`;
const rel = (c: Character, id?: string): Relationship | undefined => (id ? c.relationships.find((x) => x.id === id && x.alive) : undefined);
const pick = <T,>(xs: T[]): T => xs[Math.floor(random() * xs.length)];
const stressUp = (c: Character, n: number) => { c.stress = clamp((c.stress ?? 25) + n); };
const lv = (r: Relationship, n: number) => { r.level = clamp(r.level + n); };
const pay = (c: Character, n: number) => { c.money -= Math.min(Math.max(0, c.money), n); };

export function ensureAgeing(c: Character): NonNullable<Character["ageing"]> {
  return (c.ageing ??= { frailty: 0, living: "own", falls: 0, beats: [] });
}
const beat = (a: NonNullable<Character["ageing"]>, k: string) => (a.beats ?? []).includes(k);
const mark = (a: NonNullable<Character["ageing"]>, k: string) => { a.beats = [...(a.beats ?? []), k]; };

// ------------------------------------------------------------------ what a long illness does

/** The conditions that get worse on their own timetable, and how fast an untreated one moves. */
const PROGRESS: Record<string, { up: number; deadly?: boolean }> = {
  dementia: { up: 0.2, deadly: true },
  copd: { up: 0.14, deadly: true },
  "heart disease": { up: 0.16, deadly: true },
  "kidney disease": { up: 0.14, deadly: true },
  cancer: { up: 0.4, deadly: true },
  diabetes: { up: 0.1 },
  arthritis: { up: 0.1 },
  hypertension: { up: 0.06 },
};
export const STAGE_WORD: Record<1 | 2 | 3, string> = { 1: "Early", 2: "Developing", 3: "Advanced" };
export const stageOf = (cond: PlayerCondition): 1 | 2 | 3 => cond.stage ?? 1;

export function frailtyWord(n: number): string {
  return n >= 75 ? "Very frail" : n >= 55 ? "Frail" : n >= 35 ? "Slowing down" : n >= 18 ? "A little stiff" : "Spry";
}
export const LIVING_WORD: Record<NonNullable<Character["ageing"]>["living"], string> = {
  own: "On your own", help: "At home, with help", family: "With family", care: "In a care home",
};

const REGION_SHARE = (c: Character): number => {
  const m = getRegion(c.originRegion).healthcare;
  return m === "public" ? 0.3 : m === "mixed" ? 0.6 : 1;
};
/** Yearly cost of care you pay for, in today's money, after whatever your country's system covers. */
export const HELP_COST = (c: Character): number => sum(c, 9000 * REGION_SHARE(c));
export const HOME_COST = (c: Character, tier: "basic" | "good"): number => sum(c, (tier === "good" ? 52000 : 30000) * REGION_SHARE(c));
/** What your medicines cost each year: the chronic conditions you have under treatment. */
export function medsCost(c: Character): number {
  let n = 0;
  for (const cond of c.conditions ?? []) {
    if (!cond.treated || !PROGRESS[cond.key] && cond.key !== "asthma") continue;
    n += (playerConditionDef(cond.key)?.treatCost ?? 400) * 0.16;
  }
  return n ? medicalBill(c, n) : 0;
}
export function careCost(c: Character): number {
  const a = c.ageing;
  if (!a || a.free) return 0;
  if (a.living === "help") return HELP_COST(c);
  if (a.living === "care") return HOME_COST(c, a.tier ?? "basic");
  if (a.living === "family") return sum(c, 2500);
  return 0;
}

const willingKids = (c: Character): Relationship[] =>
  kidsOf(c).filter((r) => ageOf(c, r) >= 20 && r.status !== "estranged" && r.level >= 48 && (ensureKid(r).rift ?? 0) < 3).sort((a, b) => b.level - a.level);

// ------------------------------------------------------------------ the yearly tick

type ScenePick = { kind: string; data?: Record<string, unknown>; weight: number };

export function ageingYear(c: Character, _w: WorldState): void {
  const a = ensureAgeing(c);
  const cond = c.conditions ?? [];

  // ---- frailty: where your body is heading, and how fast it gets there
  if (c.age >= 40 || cond.some((x) => stageOf(x) >= 2)) {
    let target = Math.max(0, c.age - 55) * 1.6;
    if (c.stats.health < 60) target += (60 - c.stats.health) * 0.5;
    const fit = c.fitness ?? 50;
    if (fit < 50) target += (50 - fit) * 0.3; else target -= Math.min(10, (fit - 50) * 0.2);
    for (const x of cond) { const s = stageOf(x); if (PROGRESS[x.key]?.deadly || x.key === "arthritis") target += s === 3 ? 14 : s === 2 ? 6 : 0; }
    if (a.living === "care") target -= 6; else if (a.living === "help") target -= 3;
    target = clamp(Math.round(target));
    a.frailty = clamp(Math.round(a.frailty + (target - a.frailty) * 0.4));
  }

  // ---- how a diagnosis lands: caught at a check-up, or found late
  for (const x of cond) {
    if (x.since !== c.age || x.stage !== undefined) continue;
    const def = playerConditionDef(x.key);
    if (!def || (def as { acute?: boolean }).acute || !PROGRESS[x.key]) { x.stage = 1; continue; }
    const screened = a.screen !== undefined && c.age - a.screen <= 3;
    if (screened) { x.stage = 1; x.early = true; c.yearLog.push(`It was caught early, at a check-up. That counts for a great deal.`); }
    else x.stage = random() < (def.severe ? 0.4 : 0.2) ? 2 : 1;
  }
  for (const x of cond) x.stage ??= 1;

  // ---- long illnesses move
  const kept: PlayerCondition[] = [];
  for (const x of c.conditions ?? []) {
    const p = PROGRESS[x.key];
    if (!p || x.since === c.age) { kept.push(x); continue; }
    const def = playerConditionDef(x.key)!;
    if (x.key === "cancer" && x.treated && random() < 0.22 + (x.early ? 0.18 : 0)) {
      c.yearLog.push(`The scans are clear. Your ${def.label} is in remission.`);
      remember(c, `remission_${x.since}`, `The scans came back clear. Your cancer went into remission.`, "Health");
      changeStat(c, "health", 8, "Remission");
      changeStat(c, "happiness", 8, "Remission");
      continue;
    }
    let up = p.up * (x.treated ? 0.4 : 1) * (x.early ? 0.65 : 1) * ((c.fitness ?? 50) >= 65 ? 0.85 : 1) * (a.living === "care" ? 0.9 : 1);
    if (random() < up && stageOf(x) < 3) {
      x.stage = (stageOf(x) + 1) as 2 | 3;
      const t = x.stage === 3 ? `Your ${def.label} has reached an advanced stage.` : `Your ${def.label} has got worse. The doctors call it "developing".`;
      c.yearLog.push(t);
      remember(c, `stage_${x.key}_${x.stage}`, t, "Health");
      changeStat(c, "health", -(x.stage === 3 ? 8 : 4), `${def.label[0].toUpperCase() + def.label.slice(1)}, worsening`);
    } else if (stageOf(x) >= 2) changeStat(c, "health", -(stageOf(x) === 3 ? 3 : 1), "A long illness");
    kept.push(x);
  }
  c.conditions = kept;

  // ---- memory loss changes what you can do
  const mind = (c.conditions ?? []).find((x) => x.key === "dementia");
  if (mind && stageOf(mind) >= 2 && (c.job || c.partTime || c.business) && !c.retired) {
    c.job = null as never; c.partTime = null as never; c.retired = true;
    c.yearLog.push("You can't hold a job any more. Someone from work came to the house, and it was kind, and that was the worst of it.");
  }
  if (mind && stageOf(mind) >= 2 && a.hid && random() < 0.3 && c.money > 800) {
    const lost = Math.min(c.money, sum(c, a.poa ? 300 : 1800));
    c.money -= lost;
    c.yearLog.push(a.poa ? "You paid a bill twice. Your affairs were in order, so it was caught." : `You paid a stranger ${money(lost)} for a repair that never happened. You can't think why you did.`);
  }

  // ---- looking after yourself pays: what's treated is held steady, and a body that's checked is a body that lasts
  if (c.age >= 45) {
    const heldBack = (c.conditions ?? []).filter((x) => x.treated && stageOf(x) < 3).length;
    const watched = a.screen !== undefined && c.age - a.screen <= 3;
    const lift = Math.min(2, heldBack) + (watched ? 1 : 0) + (a.living === "care" || a.living === "help" ? 1 : 0);
    if (lift > 0 && c.stats.health < 85) changeStat(c, "health", Math.min(3, lift), watched ? "Looking after yourself" : "Keeping it under control");
  }

  // ---- what it costs each year
  const meds = medsCost(c);
  const care = careCost(c);
  const bill = meds + care;
  if (bill > 0) {
    const b = c.budget && c.budget.age === c.age ? c.budget : (c.budget = { age: c.age, income: 0, tax: 0, rent: 0, living: 0, upkeep: 0 });
    let owed = bill;
    if (c.money < owed && c.retirement && c.retirement.balance > 0 && c.age >= 55) {
      const draw = Math.min(c.retirement.balance, owed - Math.max(0, c.money));
      c.retirement.balance -= draw; c.money += draw;
    }
    if (c.money < owed && a.living === "care" && !a.free) {
      // the money ran out: the state's cheaper bed, or a child's spare room
      const kid = willingKids(c)[0];
      if (kid) { a.living = "family"; a.with = kid.id; a.tier = undefined; lv(kid, 4); owed = meds + sum(c, 2500); c.yearLog.push(`The fees outgrew your savings. ${first(kid)} said, "Come to us," before you'd finished the sentence.`); }
      else { a.tier = "basic"; owed = meds + Math.round(HOME_COST(c, "basic") * 0.35); changeStat(c, "happiness", -4, "The money ran out"); c.yearLog.push("Your savings ran out and the state took over the bill. The room is smaller. The staff are still kind."); }
    } else if (c.money < owed && a.living === "help") {
      a.living = "own"; owed = meds; c.yearLog.push("You couldn't keep paying for help at home, and it stopped.");
    }
    c.money -= owed;
    b.upkeep += owed;
  }

  // ---- how the place you live shapes the year
  const visitors = willingKids(c);
  if (a.living === "care") {
    const good = a.tier === "good";
    changeStat(c, "health", good ? 1 : 0, "Good care");
    changeStat(c, "happiness", (good ? 1 : -1) + Math.min(3, visitors.length), good ? "A good home" : "A care home");
    if (visitors.length && random() < 0.4) { const v = pick(visitors); lv(v, 2); c.yearLog.push(`${first(v)} came every Sunday and brought the crossword.`); }
    else if (!visitors.length) { changeStat(c, "happiness", -3, "Nobody visits"); if (random() < 0.3) c.yearLog.push("The days run together. Nobody came this month."); }
  } else if (a.living === "family") {
    const host = rel(c, a.with);
    if (!host) { a.living = "own"; a.with = undefined; }
    else {
      lv(host, host.level >= 70 ? 1 : -1);
      const k = ensureKid(host);
      if (random() < 0.12) { k.rift = (k.rift ?? 0) + 1; c.yearLog.push(`${first(host)} loves you, and you are in ${first(host)}'s house. Both of those are true, and it was a hard year for it.`); }
      changeStat(c, "happiness", 1, "Family around you");
    }
  } else if (a.living === "help") {
    changeStat(c, "happiness", 1, "Looked after");
    if (a.free) { const p = partnerNow(c); if (p && !apart(p)) { const u = ensureUnion(c, p); if (u) { u.strain = clamp(u.strain + 2); } c.stress = clamp((c.stress ?? 25) + 1); } }
  }

  // ---- the driving you kept
  if (a.keys === "kept" && c.car && random() < 0.06 + a.frailty / 900) {
    const cost = medicalBill(c, 2200);
    c.money -= Math.min(Math.max(0, c.money), cost + 1500);
    changeStat(c, "health", -10, "A crash");
    c.yearLog.push(`You misjudged a turn. Nobody else was hurt, and you have not stopped thinking about how close it was. ${money(cost)} in bills.`);
    remember(c, `crash_${c.age}`, "You had a crash that could have been much worse.", "Health");
    a.keys = undefined;
  }

  // ---- parents who need looking after
  parentsYear(c);
  offerParentScene(c);

  // ---- scenes: one a year, and the urgent ones first
  if (c.inJail || a.qAge === c.age || (c.decisions ?? []).some((q) => q.kind.startsWith("hl"))) return;
  const opts: ScenePick[] = [];
  const dem = (c.conditions ?? []).find((x) => x.key === "dementia");
  const terminal = (c.conditions ?? []).some((x) => PROGRESS[x.key]?.deadly && stageOf(x) === 3 && x.key !== "dementia") || (dem && stageOf(dem) === 3);
  if (terminal && !a.wish && !beat(a, "last")) opts.push({ kind: "hlLast", weight: 9 });
  if (dem && stageOf(dem) >= 2 && !beat(a, "mind")) opts.push({ kind: "hlMind", weight: 8 });
  if (c.age >= 66 || a.frailty >= 40) {
    const loneBoost = a.living === "own" && !partnerNow(c) ? 1.4 : 1;
    const p = (0.012 + a.frailty / 100 * 0.16) * loneBoost * (a.living === "care" ? 0.5 : a.living === "help" ? 0.7 : 1) * (c.age >= 66 ? 1 : 0.5);
    if (random() < p) opts.push({ kind: "hlFall", weight: 8 });
  }
  const needsHelp = a.living === "own" && (a.frailty >= 50 || (dem && stageOf(dem) === 3) || a.falls >= 2);
  if ((needsHelp || (a.living === "help" && a.frailty >= 72)) && (a.asked === undefined || c.age - a.asked >= 3)) opts.push({ kind: "hlHelp", weight: 7 });
  if (c.car && a.keys === undefined && (c.age >= 75 || a.frailty >= 55 || (dem && stageOf(dem) >= 2))) opts.push({ kind: "hlDrive", weight: dem && stageOf(dem) >= 2 ? 6 : 2.5 });
  if (a.wish === "count" && (a.farewells ?? 0) < 2 && a.qAge !== c.age) opts.push({ kind: "hlFarewell", weight: 7 });
  if (!a.refuses && c.age >= 45 && c.age < 80 && (a.screen === undefined || c.age - a.screen >= 4) && !beat(a, "screen" + Math.floor(c.age / 3))) opts.push({ kind: "hlScreen", weight: 1.4 });
  if (a.living === "own" && c.age >= 72 && !partnerNow(c) && c.relationships.some((r) => r.type === "partner" && !r.alive) && !beat(a, "alone")) opts.push({ kind: "hlAlone", weight: 1.6 });
  if (!opts.length) return;
  const strong = opts.some((o) => o.weight >= 6);
  if (!strong && (c.decisions ?? []).length >= 1) return;
  if (!strong && random() > 0.45) return;
  const total = opts.reduce((s, o) => s + o.weight, 0);
  let x = random() * total, chosen = opts[0];
  for (const o of opts) { x -= o.weight; if (x <= 0) { chosen = o; break; } }
  queueDecision(c, { kind: chosen.kind, data: chosen.data });
  a.qAge = c.age;
  if (chosen.kind === "hlScreen") mark(a, "screen" + Math.floor(c.age / 3));
  if (chosen.kind === "hlAlone") mark(a, "alone");
  if (chosen.kind === "hlLast") mark(a, "last");
  if (chosen.kind === "hlMind") mark(a, "mind");
}

/** ageingMortality: a frail body is closer to the edge; looked-after bodies are further from it. */
export function ageingMortality(c: Character): number {
  const a = c.ageing;
  if (!a) return 1;
  let m = a.frailty >= 75 ? 1.3 : a.frailty >= 55 ? 1.15 : 1;
  if (a.living === "care" || a.living === "help") m *= 0.88;
  if (a.screen !== undefined && c.age - a.screen <= 4) m *= 0.95;
  return m;
}

// ------------------------------------------------------------------ the people who raised you

/** 0-100: how much help a parent of yours needs, from their age, health and what's wrong with them. */
export function parentNeed(c: Character, r: Relationship): number {
  const age = ageOf(c, r);
  const conds = r.conditions ?? [];
  let n = Math.max(0, age - 68) * 3.4 + Math.max(0, 55 - (r.health ?? 70)) * 1.1;
  if (conds.includes("dementia")) n += 38;
  if (conds.includes("stroke")) n += 24;
  for (const k of ["copd", "heart disease", "kidney disease", "cancer"]) if (conds.includes(k)) n += 12;
  if (conds.includes("arthritis")) n += 6;
  return clamp(Math.round(n));
}
export const CARE_WORD: Record<NonNullable<Relationship["care"]>["where"], string> = {
  own: "Lives alone", you: "Lives with you", help: "Has help at home", home: "In a care home",
};

function parentsYear(c: Character): void {
  for (const r of c.relationships) {
    if (!r.alive || (r.type !== "mother" && r.type !== "father")) continue;
    const need = parentNeed(c, r);
    const care = r.care;
    if (care) {
      // what the arrangement costs and does, every year they're in it
      if (care.where === "help") { const f = sum(c, 9000 * REGION_SHARE(c)) * (care.split ? 0.5 : 1); if (c.money >= f) { c.money -= f; addUpkeep(c, f); } else { r.care = { ...care, where: "own" }; c.yearLog.push(`You couldn't keep paying for ${first(r)}'s help at home.`); } }
      else if (care.where === "home") { const f = Math.round(HOME_COST(c, "basic") * (care.split ? 0.5 : 1)); if (c.money >= f) { c.money -= f; addUpkeep(c, f); } else { r.care = { ...care, where: "own" }; c.yearLog.push(`The fees for ${first(r)}'s care home got ahead of you, and ${first(r)} had to come out.`); } }
      else if (care.where === "you") {
        const f = sum(c, 2800); c.money -= Math.min(Math.max(0, c.money), f); addUpkeep(c, f);
        stressUp(c, 4);
        const p = partnerNow(c); if (p && !apart(p) && random() < 0.35) addIssue(p, "illness", c.age, 1);
      }
      if (care.where !== "own") { r.treated = true; r.health = clamp((r.health ?? 60) + 2); lv(r, 1); }
      if (care.where === "own" && need >= 60) {
        care.neglect = (care.neglect ?? 0) + 1;
        if (care.neglect >= 2 && random() < 0.4) addNews(c, "health", r, `${first(r)} had a fall at home and wasn't found until the next morning.`, true);
      }
    } else if (need >= 52 && c.age >= 28 && r.level >= 20) {
      r.care = { where: "own", since: c.age };
    }
  }
}
function addUpkeep(c: Character, n: number): void {
  const b = c.budget && c.budget.age === c.age ? c.budget : (c.budget = { age: c.age, income: 0, tax: 0, rent: 0, living: 0, upkeep: 0 });
  b.upkeep += n;
}
/** A parent in need, who hasn't been talked about for a while. Queued from the year tick below. */
export function parentToDiscuss(c: Character): Relationship | undefined {
  return c.relationships.find((r) => r.alive && (r.type === "mother" || r.type === "father") && r.care && r.care.where === "own" && parentNeed(c, r) >= 58 && (r.care.asked === undefined || c.age - r.care.asked >= 3) && r.level >= 20 && r.status !== "estranged");
}
export function offerParentScene(c: Character): void {
  const a = ensureAgeing(c);
  if (a.qAge === c.age || (c.decisions ?? []).length > 0 || c.age < 30) return;
  const r = parentToDiscuss(c);
  if (!r || random() > 0.55) return;
  r.care!.asked = c.age;
  queueDecision(c, { kind: "hlParent", relId: r.id, data: { id: r.id } });
  a.qAge = c.age;
}

// ------------------------------------------------------------------ scenes

type Opt = { label: string; sublabel?: string; tone?: EventChoice["tone"]; disabled?: boolean; run: (c: Character) => string | void };
function ask(id: string, text: string, result: { text: string }, d: { id: string }, opts: Opt[], who?: string): LifeEvent {
  const choices: EventChoice[] = opts.map((o) => ({
    label: o.label, sublabel: o.sublabel, tone: o.tone, disabled: o.disabled,
    effect: (cc) => { finishDecision(cc, d.id); const t = o.run(cc); if (t) result.text = t; },
    resultText: () => result.text,
  }));
  return { id: uid(id), minAge: 0, maxAge: 999, who, logText: () => "", text: () => text, choices };
}
function note(c: Character, r: Relationship, kind: string, text: string, w: number): void {
  tell(r, c.age, kind, text, w);
  noteHistory(r, c.age, text, w < 0 ? "alert-circle" : "heart");
  remember(c, `${kind}_${r.id}_${c.age}`, text, "Family", { who: r.name, unique: true });
}
const draw = (id: string, salt: string): number => { let h = 2166136261; for (const ch of id + salt) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return ((h >>> 0) % 1000) / 1000; };

// ---- a check-up

const SILENT = ["hypertension", "diabetes", "heart disease", "cancer", "kidney disease"];
function screenFind(c: Character): string {
  const a = ensureAgeing(c);
  const age = c.age;
  const p = 0.05 + (age - 40) / 250 + (c.stats.health < 60 ? 0.06 : 0) + ((c.fitness ?? 50) < 35 ? 0.04 : 0) + ((c.stress ?? 25) > 70 ? 0.03 : 0);
  a.screen = age;
  changeStat(c, "health", 3, "A proper check-up");
  const candidates = SILENT.filter((k) => !(c.conditions ?? []).some((x) => x.key === k) && age >= (playerConditionDef(k)?.minAge ?? 0));
  if (!candidates.length || random() >= p) return "Everything came back clear. The nurse said, \"Keep doing whatever you're doing,\" and you decided not to ask her what that was.";
  const key = pick(candidates);
  const def = playerConditionDef(key)!;
  (c.conditions ??= []).push({ key, since: age, stage: 1, early: true });
  if (def.severe) { queueDecision(c, { kind: "diagnosis", data: { cond: key } }); }
  else { const cost = treatmentCost(c, key); if (c.money >= cost * 3) treatCondition(c, key); }
  remember(c, `caught_${key}_${age}`, `A check-up caught ${def.label} early.`, "Health");
  return `They found something: ${def.label}. Early, small and manageable, which is a very different thing from finding it in two years.`;
}
registerDecision("hlScreen", (c, _w, d) => {
  const result = { text: "" };
  const std = medicalBill(c, 260), full = medicalBill(c, 780);
  return ask("hlscreen", "A letter from the surgery: it's been a while since you had a proper check-up. Bloods, blood pressure, the long list of questions nobody likes answering.", result, d, [
    { label: "Book the check-up", sublabel: money(std), tone: "good", disabled: c.money < std, run: (cc: Character) => { pay(cc, std); return screenFind(cc); } },
    { label: "The full screening", sublabel: `${money(full)} · scans as well, and a better chance of finding things`, disabled: c.money < full, run: (cc: Character) => { pay(cc, full); const a = ensureAgeing(cc); const before = (cc.conditions ?? []).length; let t = screenFind(cc); if ((cc.conditions ?? []).length === before) { t = screenFind(cc); } a.screen = cc.age; return t; } },
    { label: "Not now", sublabel: "You'll be asked again", run: () => "You put the letter on the fridge, under the takeaway menu. It'll be there when you're ready." },
    { label: "I don't go to doctors", tone: "danger", run: (cc: Character) => { ensureAgeing(cc).refuses = true; return "You've never gone, and you've done fine. The letter went in the bin. Nobody argued, which is how you know it might be a mistake."; } },
  ]);
});

// ---- a fall

registerDecision("hlFall", (c, _w, d) => {
  const a = ensureAgeing(c);
  const where = ["the kitchen", "the stairs", "the bathroom", "the garden path", "the hall"][Math.floor(draw(c.firstName + c.lastName, "fall" + c.age) * 5)];
  const alone = a.living === "own" && !partnerNow(c);
  const kid = willingKids(c)[0];
  const result = { text: "" };
  const hosp = medicalBill(c, 3200), rehab = medicalBill(c, 1800);
  const sev = a.frailty + (alone ? 18 : 0) + randomInt(-10, 10);
  const text = `You went down in ${where}. ${alone ? "There was no one in the house to hear it. You lay there a long time, long enough to count the cracks in the ceiling, before you could reach the phone." : "Someone was there within seconds, which is the whole difference."} Nothing feels right in your hip.`;
  const hurt = (cc: Character, big: boolean) => { const x = ensureAgeing(cc); x.falls++; x.frailty = clamp(x.frailty + (big ? 12 : 6)); changeStat(cc, "health", big ? -14 : -5, "A fall"); };
  return ask("hlfall", text, result, d, [
    { label: "Hospital, and then proper rehab", sublabel: `${money(hosp + rehab)} · a broken hip is a long road, and this is the best one`, tone: "good", disabled: c.money < hosp + rehab,
      run: (cc: Character) => { pay(cc, hosp + rehab); const big = sev > 55; hurt(cc, big); const x = ensureAgeing(cc); x.frailty = clamp(x.frailty - 7); cc.fitness = clamp((cc.fitness ?? 50) + 5); remember(cc, `fall_${cc.age}`, "You had a fall that changed what you could do.", "Health"); return big ? "It was the hip. Six weeks of rehab with a physio named Dumisani who didn't accept 'I can't' as an answer. You walk now with a frame, and you walk." : "Bruised, scared and nothing broken. The physio taught you how to get up from the floor, and you practised until it was boring."; } },
    { label: "Hospital, then home", sublabel: money(hosp), disabled: c.money < hosp,
      run: (cc: Character) => { pay(cc, hosp); hurt(cc, sev > 55); remember(cc, `fall_${cc.age}`, "You had a fall that changed what you could do.", "Health"); return "They fixed what was broken and sent you home with a leaflet. The leaflet was good. The leaflet did not carry the shopping." ; } },
    kid ? { label: `Ring ${first(kid)}`, sublabel: "Don't make a thing of it, but let someone know",
      run: (cc: Character) => { hurt(cc, sev > 70); lv(kid, 5); note(cc, kid, "fell", `You rang ${first(kid)} from the floor.`, 2); return `${first(kid)} was there in twenty minutes, hair on end, still in ${kid.gender === "male" ? "his" : "her"} work shoes. Neither of you said anything about what it meant that you'd rung.`; } } : undefined,
    { label: "It's nothing, I'm fine", tone: "danger",
      run: (cc: Character) => { const bad = sev > 52 && random() < 0.5; hurt(cc, bad); if (bad) { changeStat(cc, "health", -8, "A fall left untreated"); return "It wasn't nothing. By the evening you couldn't stand, and you lay in bed rehearsing what you'd tell them. They told you, kindly, that you should have come in."; } return "You were right: bruised pride and one very large bruise. You weren't, though, the sort of right you'd want to bet on again."; } },
  ].filter(Boolean) as Opt[]);
});

// ---- the question of driving

registerDecision("hlDrive", (c, _w, d) => {
  const car = c.car;
  if (!car) return null;
  const a = ensureAgeing(c);
  const kid = willingKids(c)[0];
  const dem = (c.conditions ?? []).find((x) => x.key === "dementia" && stageOf(x) >= 2);
  const result = { text: "" };
  const worth = Math.round(car.value * 0.8);
  return ask("hldrive", dem
    ? "You drove to the shop and then couldn't remember the way back. A man in a hi-vis jacket asked if you were all right, and you said you were, and you weren't. It's time to think about the keys."
    : "Your reflexes aren't what they were. You know it. The doctor knows it. Last month the car behind you leaned on its horn for a long time at a green light, and you didn't understand why until it was past.", result, d, [
    { label: "Hand in the keys", sublabel: `Sell the car for about ${money(worth)}`, tone: "good",
      run: (cc: Character) => { cc.money += worth; cc.car = null; a.keys = "handed"; changeStat(cc, "happiness", -6, "No more driving"); stressUp(cc, -2); remember(cc, `keys_${cc.age}`, "You gave up driving.", "Health"); return "You handed them over yourself, which is the only way that doesn't feel like being sentenced. The first week you kept reaching for them. After that you found out the bus goes more places than you'd given it credit for."; } },
    kid ? { label: `Give the car to ${first(kid)}`, sublabel: "A gift, and the end of driving",
      run: (cc: Character) => { cc.car = null; a.keys = "handed"; lv(kid, 9); note(cc, kid, "car", `You gave ${first(kid)} your car.`, 3); changeStat(cc, "happiness", -3, "No more driving"); return `${first(kid)} cried a little and tried to refuse it. ${first(kid)} drives it now, and sends you a photo whenever it takes your old route.`; } } : undefined,
    { label: "Keep driving", sublabel: "You're careful. You're fine.", tone: "danger",
      run: () => { a.keys = "kept"; return "You told them you'd be careful, and you will be. You're also seventy-odd and very sure of yourself, which is a combination people's families lose sleep over."; } },
  ].filter(Boolean) as Opt[]);
});

// ---- when the memory goes

registerDecision("hlMind", (c, _w, d) => {
  const a = ensureAgeing(c);
  const result = { text: "" };
  const lawyer = sum(c, 1200);
  const kids = willingKids(c);
  return ask("hlmind", "The words for things go first. You've lost your keys in the fridge twice and, this week, your own telephone number. The doctor has a name for it now, and says it slowly so you'll hear it. Dementia.", result, d, [
    { label: "Tell the family, all of it", tone: "good",
      run: (cc: Character) => { a.hid = false; for (const r of cc.relationships.filter((x) => x.alive && ["child", "partner"].includes(x.type))) { lv(r, 4); } const p = partnerNow(cc); if (p) { const u = ensureUnion(cc, p); if (u) u.close = clamp(u.close + 4); } stressUp(cc, 3); return `They were quiet, and then they were practical, and then ${kids[0] ? first(kids[0]) : "someone"} said, "We'll work it out," in a way that made it true. It's still awful. It is less lonely.`; } },
    { label: "Put your affairs in order first", sublabel: `${money(lawyer)} · a lawyer, power of attorney, writing it all down`, disabled: c.money < lawyer,
      run: (cc: Character) => { pay(cc, lawyer); a.poa = true; a.hid = false; stressUp(cc, -3); remember(cc, `poa_${cc.age}`, "You put your affairs in order while you still could.", "Health"); return "You did it in one clear week: the lawyer, the signatures, a letter to each of them. It felt like writing your own eulogy, and it was also the kindest thing you could have done for the people you'll confuse."; } },
    { label: "Keep it to yourself", tone: "danger",
      run: (cc: Character) => { a.hid = true; changeStat(cc, "happiness", 2, "Not saying it"); return "You told no one. It's easier, for now: nobody looks at you differently. You've also made yourself the only person who knows what's happening, and the only person who will find out what you've done."; } },
  ]);
});

// ---- when you can't manage alone

registerDecision("hlHelp", (c, _w, d) => {
  const a = ensureAgeing(c);
  a.asked = c.age;
  const result = { text: "" };
  const kids = willingKids(c).slice(0, 2);
  const p = partnerNow(c);
  const help = HELP_COST(c), basic = HOME_COST(c, "basic"), good = HOME_COST(c, "good");
  const opts: Opt[] = [];
  if (p && !apart(p) && ageOf(c, p) < 85) opts.push({ label: `${first(p)} will manage with you`, sublabel: "Free, and it will cost the two of you", run: (cc: Character) => { a.living = "help"; a.free = true; const u = ensureUnion(cc, p); if (u) u.strain = clamp(u.strain + 5); return `${first(p)} said, "That's what marriage is for," and meant it. ${first(p)} is also tired, in a way the next few years will not improve.`; } });
  opts.push({ label: "Someone to help at home", sublabel: `${money(help)} a year · carers in the mornings and evenings`, tone: "good", disabled: c.money < help, run: (cc: Character) => { a.living = "help"; a.free = false; return "A carer named Joy comes at eight and again at six. She knows where the tea is, which of your tablets to be strict about, and exactly how much silence you want."; } });
  for (const k of kids) opts.push({ label: `Move in with ${first(k)}`, sublabel: `${money(sum(c, 2500))} a year towards the house · ${first(k)}'s spare room`, run: (cc: Character) => { a.living = "family"; a.with = k.id; lv(k, 6); note(cc, k, "movein", `You moved into ${first(k)}'s spare room.`, 3); if (cc.residence?.housing === "own" && cc.home) { /* the house stays in your name for now */ } return `${first(k)} cleared the spare room, put your chair by the window and put up a shelf for your photographs without being asked. It's ${first(k)}'s house, and it is, from the first week, full of your things.`; } });
  opts.push({ label: "A good care home", sublabel: `${money(good)} a year · food, nurses and company included`, disabled: c.money + (c.retirement?.balance ?? 0) < good, run: (cc: Character) => { a.living = "care"; a.tier = "good"; changeStat(cc, "happiness", -3, "Leaving home"); return "The home had a garden, a piano that someone actually played, and a woman in the next room who has opinions about the news. You hated moving in for about three weeks."; } });
  opts.push({ label: "A basic care home", sublabel: `${money(basic)} a year`, disabled: c.money + (c.retirement?.balance ?? 0) < basic, run: (cc: Character) => { a.living = "care"; a.tier = "basic"; changeStat(cc, "happiness", -5, "Leaving home"); return "It's clean, it's kind enough, and there are never quite enough staff. They know your name. They don't always have time to use it."; } });
  opts.push({ label: "Stay as you are", sublabel: "You'll manage", tone: "danger", run: () => "You'll manage. You said it firmly enough that nobody pushed. The stairs are a bit steeper than they were." });
  return ask("hlhelp", `It's getting hard to do this alone. The jar you can't open, the stairs, the winter coming. Everyone has noticed, and no one has said it yet. How do you want to live from here?`, result, d, opts);
});

// ---- what you want from the last years

registerDecision("hlLast", (c, _w, d) => {
  const a = ensureAgeing(c);
  const result = { text: "" };
  const worst = (c.conditions ?? []).filter((x) => PROGRESS[x.key]?.deadly && stageOf(x) === 3).map((x) => playerConditionDef(x.key)?.label ?? x.key)[0] ?? "this";
  const bill = medicalBill(c, 4500), hosp = sum(c, 6000);
  return ask("hllast", `The specialist doesn't use the soft voice. It's ${worst}, it's advanced, and they say "time" in a way that has a number in it. They ask what you want, and for the first time in years it's a question with a real answer.`, result, d, [
    { label: "Spend it at home, comfortably", sublabel: `${money(hosp)} a year · nurses, good days and your own bed`, tone: "good", disabled: c.money < hosp,
      run: (cc: Character) => { a.wish = "home"; a.living = "help"; a.free = false; changeStat(cc, "happiness", 6, "Home"); stressUp(cc, -8); return "The room faces the garden. Someone changes the bed linen with a care that reminds you of being little. You have some of the best afternoons of your life in it."; } },
    { label: "Fight it", sublabel: `${money(bill)} · everything they have, and the odds are the odds`, disabled: c.money < bill,
      run: (cc: Character) => { pay(cc, bill); a.wish = "fight"; const cancer = (cc.conditions ?? []).find((x) => x.key === "cancer"); if (cancer) { cancer.treated = true; if (random() < 0.28) { cc.conditions = (cc.conditions ?? []).filter((x) => x !== cancer); changeStat(cc, "health", 12, "Beating it"); remember(cc, `beat_${cc.age}`, "Against the odds, you beat it.", "Health"); return "Eleven months of it: the chair, the drip, the long afternoons. Then a scan the colour of a good result, and a doctor who couldn't stop smiling. Nobody had budgeted for that."; } } for (const x of cc.conditions ?? []) if (PROGRESS[x.key]?.deadly) x.treated = true; changeStat(cc, "health", -6, "Fighting it"); stressUp(cc, 6); return "You went at it with everything. It bought you time, and the time was rougher than the version where you didn't, and you don't regret a day of it."; } },
    { label: "Make it count", sublabel: "Time for the people who matter, and the things left unsaid", tone: "good",
      run: (cc: Character) => { a.wish = "count"; changeStat(cc, "happiness", 4, "Choosing"); stressUp(cc, -5); return "You made a list on the back of an envelope, not of places but of people. You looked at it for a long time. It was shorter than you expected, and longer than you'd have believed ten years ago."; } },
  ]);
});

registerDecision("hlFarewell", (c, _w, d) => {
  const a = ensureAgeing(c);
  const result = { text: "" };
  const strays = kidsOf(c).filter((r) => r.status === "estranged" || (ensureKid(r).rift ?? 0) >= 3);
  const near = c.relationships.filter((r) => r.alive && !r.hidden && ["partner", "child", "friend", "sibling"].includes(r.type) && r.level >= 35 && r.status !== "estranged").sort((x, y) => y.level - x.level).slice(0, 2);
  const opts: Opt[] = [];
  for (const r of strays.slice(0, 1)) opts.push({ label: `Make peace with ${first(r)}`, sublabel: "The one you stopped speaking to", tone: "good",
    run: (cc: Character) => { r.status = "active"; const k = ensureKid(r); k.rift = 0; lv(r, 25); note(cc, r, "peace", `You and ${first(r)} finally spoke, at the end.`, 5); a.farewells = (a.farewells ?? 0) + 1; changeStat(cc, "happiness", 10, "Peace made"); return `You wrote one line and sent it: "I'd like to see you." ${first(r)} came the next day and stood in the doorway for a full minute before coming in. The conversation took four hours and neither of you was good at it and both of you got to the end.`; } });
  for (const r of near) opts.push({ label: `A day with ${first(r)}`, sublabel: r.type === "partner" ? "Your person" : r.type === "child" ? "One of yours" : r.type === "sibling" ? "The one who knew you before everyone" : "A friend of many years",
    run: (cc: Character) => { lv(r, 12); note(cc, r, "lastday", `You spent a long day with ${first(r)}, knowing what it was.`, 4); a.farewells = (a.farewells ?? 0) + 1; changeStat(cc, "happiness", 6, "A day that mattered"); return `You did nothing particular: a walk, a long lunch, a half-forgotten song on the radio. Neither of you said what it was. It was one of the best days, and part of what made it was that you both knew.`; } });
  opts.push({ label: "Write letters", sublabel: "One for each of them, to open later", run: (cc: Character) => { a.farewells = (a.farewells ?? 0) + 1; for (const r of cc.relationships.filter((x) => x.alive && ["child", "partner"].includes(x.type))) lv(r, 4); remember(cc, `letters_${cc.age}`, "You wrote a letter for each of them.", "Family"); changeStat(cc, "happiness", 4, "Said it all"); return "It took three weeks. Some of the letters got easier as they went. One of them took a whole evening and a bottle of something, and you put it in the envelope without reading it back."; } });
  return ask("hlfarewell", "You have time, not much, and a better idea than most people ever get of what to do with it. Who do you spend this part on?", result, d, opts);
});

// ---- being on your own after

registerDecision("hlAlone", (c, _w, d) => {
  const result = { text: "" };
  const kid = willingKids(c)[0];
  const cost = sum(c, 700);
  return ask("hlalone", "The house is the right size for two. Mornings used to have a sound in them, and now they have a clock. Some days nobody's voice is the first one you hear.", result, d, [
    { label: "Join a day centre", sublabel: `${money(cost)} a year · lunch, cards, a choir you will deny joining`, tone: "good", disabled: c.money < cost,
      run: (cc: Character) => { pay(cc, cost); changeStat(cc, "happiness", 6, "Company again"); stressUp(cc, -4); return "You went the first time because a neighbour wouldn't stop asking. You stayed because of a man called Desmond who cheats at dominoes and has never once been caught, except by you."; } },
    kid ? { label: `Spend more time with ${first(kid)}`, run: (cc: Character) => { lv(kid, 6); changeStat(cc, "happiness", 4, "More time with family"); return `You started going round on Thursdays. ${first(kid)} pretended it was nothing, and now keeps the good biscuits in.`; } } : undefined,
    { label: "I'm fine on my own", run: (cc: Character) => { changeStat(cc, "happiness", -3, "The quiet"); return "You are, mostly. You just notice more now where the quiet starts and where it ends."; } },
  ].filter(Boolean) as Opt[]);
});

// ---- a parent who needs you

registerDecision("hlParent", (c, _w, d) => {
  const r = rel(c, d.data?.id as string);
  if (!r || !r.alive || !r.care) return null;
  const n = first(r);
  const p = partnerNow(c);
  const sibs = c.relationships.filter((x) => x.alive && x.type === "sibling" && x.level >= 25 && x.status !== "estranged");
  const dem = (r.conditions ?? []).includes("dementia");
  const result = { text: "" };
  const help = sum(c, 9000 * REGION_SHARE(c)), home = HOME_COST(c, "basic"), move = sum(c, 2800);
  const sibWilling = (s: Relationship): boolean => { const per = personaOf(s); const base = per.values.includes("family") ? 0.8 : per.values.includes("money") ? 0.3 : 0.55; return draw(s.id, "care" + r.id) < base; };
  const split = (cc: Character, set: (share: boolean) => void): string => {
    if (!sibs.length) { set(false); return ""; }
    const yes = sibs.filter(sibWilling);
    if (yes.length) { set(true); for (const s of yes) lv(s, 3); for (const s of sibs.filter((x) => !yes.includes(x))) { lv(s, -8); note(cc, s, "care", `${first(s)} wouldn't share the cost of looking after ${n}.`, -3); } return ` ${first(yes[0])} agreed to split it, without a fight, and that mattered more than the money.`; }
    set(false); for (const s of sibs) { lv(s, -8); note(cc, s, "care", `${first(s)} wouldn't share the cost of looking after ${n}.`, -3); } return ` You asked your ${sibs.length > 1 ? "siblings" : "sibling"}. The answers were all some version of "I can't," and you're going to remember each one.`;
  };
  const opts: Opt[] = [
    { label: `${n} moves in with you`, sublabel: `${money(move)} a year · and a household that has to make room`, tone: "good",
      run: (cc: Character) => { r.care = { where: "you", since: cc.age }; lv(r, 12); stressUp(cc, 5); note(cc, r, "movein", `${n} moved in with you.`, 4); if (p && !apart(p)) addIssue(p, "illness", cc.age, 1); return `${n} arrived with three suitcases and a lamp ${r.gender === "male" ? "he" : "she"} wouldn't leave behind. The house has a new sound. It isn't always a bad one.`; } },
    { label: "Pay for help at home", sublabel: `${money(help)} a year`, disabled: c.money < help,
      run: (cc: Character) => { let s = ""; const t = split(cc, (b) => { r.care = { where: "help", since: cc.age, split: b }; }); s = t; if (!r.care || r.care.where !== "help") r.care = { where: "help", since: cc.age }; lv(r, 7); return `${n} stays in ${r.gender === "male" ? "his" : "her"} own home, with a carer in twice a day. It's the answer that lets everybody stay who they were.${s}`; } },
    { label: "A care home", sublabel: `${money(home)} a year · somewhere safe, and not with you`, disabled: c.money < home,
      run: (cc: Character) => { const s = split(cc, (b) => { r.care = { where: "home", since: cc.age, split: b }; }); if (!r.care || r.care.where !== "home") r.care = { where: "home", since: cc.age }; lv(r, dem ? -4 : -2); stressUp(cc, 2); return `You chose the one with a garden. ${n} said, "I know why," on the day, and didn't speak for most of the drive. You visit on Saturdays. Neither of you mentions the drive.${s}`; } },
    { label: "Visit more, and see", sublabel: "Time, not money · but the problem doesn't go away", run: (cc: Character) => { lv(r, 7); stressUp(cc, 4); return `You put Tuesdays and Saturdays in the diary. ${n} pretends not to count the days. You do the shopping, the pill box, the forms nobody should have to understand. It helps, and it isn't a plan.`; } },
    { label: "Leave it to them", tone: "danger", run: (cc: Character) => { lv(r, -10); r.care!.neglect = (r.care!.neglect ?? 0) + 1; note(cc, r, "ignored", `You didn't step in when ${n} needed you to.`, -4); return `You told yourself ${n} was tougher than this and would ask if it was bad. ${n} is the kind of person who wouldn't.`; } },
  ];
  return ask("hlparent", `${n} isn't managing the way ${r.gender === "male" ? "he" : "she"} used to. The post piles up. The fridge is wrong. ${dem ? `The doctor said the word you were both avoiding: dementia. ` : ""}${n} still says "I'm fine" before you finish asking. Somebody has to decide what happens next, and it's going to be you.`, result, d, opts, r.id);
});
