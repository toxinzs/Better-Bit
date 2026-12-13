import type { Character, EventChoice, LifeEvent, Relationship, WorldState } from "../types";
import { clamp } from "./util";
import { random } from "./rng";
import { changeStat } from "./stats";
import { PERSON_JOBS, addPerson, ageOf, uid } from "./people";
import { registerDecision, finishDecision, queueDecision } from "./decisionQueue";
import { remember } from "./memory";
import { tell, noteHistory } from "./personMemory";
import { addNews } from "./relatives";
import { first, sum } from "./friends";
import { ensureAgeing } from "./ageing";

// Grandchildren as people. A grandchild is one of your child's children: the child decides how often you see them,
// and what you do with the time you get decides what you are to them. Nobody hands you a stat to press: the bond
// moves with how near they live, how well you and their parent get on, and the days you actually give.
// The scenes (gk*) are the moments a grandparent gets: the call from the hospital, the sweets stash, the teenager who
// tells you what they can't tell their mother, the question about where the family came from. At most one a year.
// Everything here is age-appropriate: nothing in these scenes is romantic, and the children in them are only ever children.

const money = (n: number) => `$${Math.round(n).toLocaleString()}`;
const pick = <T,>(xs: T[]): T => xs[Math.floor(random() * xs.length)];
const pay = (c: Character, n: number) => { c.money -= Math.min(Math.max(0, c.money), n); };
const stressUp = (c: Character, n: number) => { c.stress = clamp((c.stress ?? 25) + n); };
const lv = (r: Relationship | undefined, n: number) => { if (r) r.level = clamp(r.level + n); };
const he = (r: Relationship) => (r.gender === "male" ? "he" : r.gender === "female" ? "she" : "they");
const him = (r: Relationship) => (r.gender === "male" ? "him" : r.gender === "female" ? "her" : "them");
const his = (r: Relationship) => (r.gender === "male" ? "his" : r.gender === "female" ? "her" : "their");

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
const draw = (id: string, salt: string): number => (hash(id + salt) % 10000) / 10000;

// ------------------------------------------------------------------ who, and how near

type Grand = NonNullable<Relationship["grand"]>;
export const ensureGrand = (r: Relationship): Grand => (r.grand ??= { time: 0, beats: [] });
const gb = (g: Grand, k: string) => (g.beats ?? []).includes(k);
const gm = (g: Grand, k: string) => { g.beats = [...(g.beats ?? []), k]; };
const recent = (g: Grand, kind: string, yrs: number, age: number) => (g.beats ?? []).some((b) => b.startsWith(kind) && /\d+$/.test(b) && age - Number(b.slice(kind.length)) < yrs);

export const isGrand = (r: Relationship): boolean => r.type === "grandchild" && r.alive && !r.hidden;
export const grandkidsOf = (c: Character): Relationship[] => c.relationships.filter(isGrand);
/** Their parent: one of your children. May be gone (a child who died leaves the grandchildren to you more, not less). */
export const parentOfGrand = (c: Character, g: Relationship): Relationship | undefined => c.relationships.find((x) => x.id === g.coParent);
export const liveParent = (c: Character, g: Relationship): Relationship | undefined => { const p = parentOfGrand(c, g); return p && p.alive ? p : undefined; };
/** Whether they live close enough to drop in. It belongs to the parent, so all of a child's children share it. */
export const nearBy = (c: Character, g: Relationship): boolean => { const p = parentOfGrand(c, g); return p ? draw(p.id, "near") < 0.55 : true; };
/** What stands between you and them: their parent not speaking to you, or a bond gone cold. */
export function keptApart(c: Character, g: Relationship): boolean {
  const p = parentOfGrand(c, g);
  return !!p && p.alive && (p.status === "estranged" || p.blocked === true || p.level < 22);
}

export function closeWord(n: number): string {
  return n >= 80 ? "Adores you" : n >= 62 ? "Close" : n >= 45 ? "Fond of you" : n >= 28 ? "Shy of you" : "Hardly knows you";
}

const THINGS = ["fix a bike", "bake your mother's loaf", "play cards properly", "plant tomatoes", "fish off the pier", "whittle a spoon", "sew on a button", "play three chords on the guitar"];

export function grandNotes(c: Character, r: Relationship): string[] {
  const g = ensureGrand(r);
  const a = ageOf(c, r);
  const p = parentOfGrand(c, r);
  const out: string[] = [];
  out.push(closeWord(r.level));
  if (g.great) out.push("Your great-grandchild");
  else if (a >= 18 && r.job) out.push(r.job === "Between jobs" ? "Between jobs" : r.job === "Student" ? "At college" : r.job);
  if (!g.great && g.rough && g.rough > 0) out.push("Going through a rough patch");
  if (!g.great && a >= 18 && r.married) out.push((g.kids ?? 0) > 0 ? `Married, ${g.kids} ${g.kids === 1 ? "child" : "children"}` : "Married");
  else if (!g.great && a >= 18 && g.partnered) out.push("Seeing someone");
  if (p) out.push(`${first(p)}'s ${a < 18 ? "child" : "grown child"}`);
  out.push(keptApart(c, r) ? "You rarely see them" : nearBy(c, r) ? "Lives nearby" : "Lives far away");
  if (g.skill) out.push(`You taught them to ${g.skill}`);
  if (g.helped) out.push("You helped them start out");
  return out;
}

export function grandLine(c: Character, r: Relationship): string | null {
  const g = ensureGrand(r);
  const a = ageOf(c, r);
  const n = first(r);
  if (keptApart(c, r)) return `You haven't seen ${n} much. That isn't ${n}'s doing.`;
  if (g.trust && g.trust >= 2) return `${n} tells you things ${he(r)} doesn't tell anyone else.`;
  if (a <= 3) return r.level >= 60 ? `${n} lights up when you come in.` : null;
  if (r.level >= 80) return `${n} saves things up to tell you.`;
  if (r.level < 35 && a >= 4) return `${n} is still a bit shy of you.`;
  return null;
}

// ------------------------------------------------------------------ being there

export function grandLock(c: Character, r: Relationship, key: string): string | null {
  if (!isGrand(r)) return "n/a";
  const a = ageOf(c, r);
  if (c.inJail) return "Not from in here";
  if (keptApart(c, r)) return "Their parent isn't letting you";
  switch (key) {
    case "grandDay":
      if (a < 2) return "n/a";
      return c.money < 120 ? "$120" : null;
    case "grandStory":
      return a >= 3 ? null : "n/a";
  }
  return "n/a";
}

export function grandDay(c: Character, r: Relationship): string {
  const g = ensureGrand(r);
  const n = first(r);
  const a = ageOf(c, r);
  pay(c, sum(c, 120));
  g.time = (g.time ?? 0) + 3;
  g.seen = c.age;
  lv(r, 6);
  changeStat(c, "happiness", 3, `A day with ${n}`);
  const day = a <= 5
    ? pick(["the swings, the duck pond and a long nap on your shoulder", "a picnic where more of the sandwich ended up on you than in them", "feeding the geese, then arguing about which goose was whose", "the toy shop, where you promised only to look"])
    : a <= 12
      ? pick(["the cinema, the big popcorn and a very detailed plot summary on the walk home", "the museum, which turned out to be mostly about the shop", "a bike ride at ${his} speed, which was faster than yours", "the swimming baths, where you were judged on your dive"]).replace("${his}", his(r))
      : a <= 17
        ? pick(["a long lunch where ${he} actually talked", "a drive with the music ${he} chose, loud", "a walk with no plan and a lot of unplanned conversation"]).replace(/\$\{he\}/g, he(r))
        : pick(["a long lunch that ran into the afternoon, ${he} paying, over your protests", "a walk by the water, catching up on the year", "a trip to the market, then cooking whatever you'd bought together", "a slow drive somewhere neither of you had been"]).replace(/\$\{he\}/g, he(r));
  return `You and ${n} spent the day on ${day}. ${a >= 18 ? `${n} said it was the best part of the month, and meant it.` : `${n} told ${a <= 5 ? "the car" : "you"} it was the best day ever, which at ${a} is a statement of fact.`} (+6 bond)`;
}

export function grandStory(c: Character, r: Relationship): string {
  const g = ensureGrand(r);
  const n = first(r);
  const a = ageOf(c, r);
  g.time = (g.time ?? 0) + 2;
  g.seen = c.age;
  lv(r, 5);
  changeStat(c, "happiness", 2, `A story for ${n}`);
  const what = a < 12
    ? pick(["the time you got lost on the way to school", "the dog you had as a child, with embellishments", "the winter the pipes froze and the whole street ate at one table", "what your mother said when you broke the good window"])
    : pick(["the year you nearly gave everything up and didn't", "the first job, and how bad you were at it", "the night you met someone who changed things", "a mistake you're still a bit proud of"]);
  return `You told ${n} ${what}. ${n} asked three questions, one of them very good. (+5 bond)`;
}

// ------------------------------------------------------------------ a new one

/** A grandchild is born: they're added by kids.ts, and this is the moment you hear about it. */
export function welcomeGrandchild(c: Character, g: Relationship, parent: Relationship): void {
  ensureGrand(g);
  queueDecision(c, { kind: "gkBorn", data: { id: g.id, pid: parent.id } });
}

// ------------------------------------------------------------------ the yearly step

export function grandYear(c: Character, _w: WorldState): void {
  const kids = grandkidsOf(c);
  if (!kids.length) return;
  growUp(c);
  let close = 0;
  for (const g of kids) {
    const gr = ensureGrand(g);
    const a = ageOf(c, g);
    const p = parentOfGrand(c, g);
    const apart = keptApart(c, g);
    const near = nearBy(c, g);
    // the days you get: a nearby grandchild turns up on their own; one far away needs you to go
    const free = apart ? 0 : near ? 2.5 : 0.6;
    const t = Math.min(10, (gr.time ?? 0) + free);
    gr.time = 0;
    const target = 30 + t * 5.5 + (near && !apart ? 6 : 0) + (a <= 12 ? 4 : 0) + (p && p.level >= 70 ? 4 : p && p.level < 40 ? -6 : 0) + (a >= 13 && a <= 17 ? -4 : 0);
    const next = g.level + (target - g.level) * 0.3 + (random() * 3 - 1.5);
    g.level = clamp(Math.round(next));
    if (g.level >= 62 && !apart) close++;
    // a child's parent hears how you were with their child
    if (p && p.alive && t >= 6 && random() < 0.4) lv(p, 1);
    if (p && p.alive && apart && random() < 0.3) tell(p, c.age, "kept_apart", `You've hardly seen ${first(g)}.`, -1);
  }
  if (close > 0 && c.age >= 40 && random() < 0.65) changeStat(c, "happiness", Math.min(3, close), "Your grandchildren");
  splitUp(c);
  offerScene(c);
}

/** A grown child's marriage can end. It's their story, and it lands on you as the grandparent. */
function splitUp(c: Character): void {
  const gp = (c.grandparenting ??= { beats: [] });
  for (const p of c.relationships) {
    if (!p.alive || p.type !== "child" || !p.married || p.status === "placed") continue;
    const little = grandkidsOf(c).filter((g) => g.coParent === p.id && ageOf(c, g) <= 14);
    if (!little.length || gp.qAge === c.age || (c.decisions ?? []).length >= 1) continue;
    if (!(gp.beats ?? []).some((b) => b === "split" + p.id) && random() < 0.012) {
      gp.beats = [...(gp.beats ?? []), "split" + p.id];
      p.married = false;
      addNews(c, "milestone", p, `${first(p)}'s marriage ended.`);
      queueDecision(c, { kind: "gkSplit", data: { id: p.id } });
      gp.qAge = c.age;
      return;
    }
  }
}

function offerScene(c: Character): void {
  const gp = (c.grandparenting ??= { beats: [] });
  if (gp.qAge === c.age || c.inJail || (c.decisions ?? []).length >= 1) return;
  const opts: { kind: string; weight: number; g: Relationship; beat: string }[] = [];
  const add = (kind: string, weight: number, g: Relationship, cool = 3) => {
    const gr = ensureGrand(g);
    if (weight <= 0 || recent(gr, kind, cool, c.age)) return;
    opts.push({ kind, weight, g, beat: kind + c.age });
  };
  const frail = ensureAgeing(c).frailty;
  for (const g of grandkidsOf(c)) {
    const gr = ensureGrand(g);
    const a = ageOf(c, g);
    const p = liveParent(c, g);
    const apart = keptApart(c, g);
    if (!p && a <= 17 && parentOfGrand(c, g) && !gb(gr, "orphan")) add("gkOrphan", 6, g, 99);
    if (apart) { if (a <= 14) add("gkKept", 3, g, 3); continue; }
    if (a >= 2 && a <= 9) add("gkStay", nearBy(c, g) ? 1.2 : 0.6, g, 3);
    if (a >= 3 && a <= 12 && (gr.spoil ?? 0) >= 1) add("gkRules", 2.4 + (gr.spoil ?? 0), g, 3);
    if (a >= 5 && a <= 14) add("gkLearn", 1.0, g, 4);
    if (a <= 11 && p) add("gkSick", a <= 5 ? 1.2 : 0.7, g, 4);
    if (a >= 5 && a <= 13) add("gkDay", 1.1, g, 3);
    if (a >= 13 && a <= 17 && g.level >= 45) add("gkConfide", 1.8 + (gr.trust ?? 0), g, 3);
    if (a >= 17 && a <= 18 && !gb(gr, "fund") && g.level >= 40) add("gkFund", 6, g, 99);
    if (a >= 21 && a <= 30 && g.level >= 50 && !gr.great) add("gkGrown", 0.9, g, 5);
    if (!gr.great && a >= 19 && a <= 55) {
      if (gr.wed) add("gkWedding", 8, g, 99);
      if (gr.partnered && !gr.met && g.level >= 40) add("gkMeet", 3, g, 99);
      if (g.job === "Between jobs" && g.level >= 35) add("gkBroke", 1.8, g, 4);
      if (a <= 45 && (gr.rough ?? 0) >= 1 && g.level >= 40) add("gkTrouble", 2.2, g, 5);
      if (a >= 19 && a <= 28 && g.level >= 30) add("gkLaw", 0.2, g, 10);
      if (a >= 24 && a <= 42 && g.job && g.job !== "Between jobs" && g.job !== "Student" && g.level >= 50) add("gkBiz", 0.7, g, 8);
    }
    if (c.age >= 66 && a >= 11 && g.level >= 55 && !gr.heard) add("gkStories", 1.6 + (frail >= 55 ? 1.5 : 0), g, 6);
  }
  if (!opts.length) return;
  const total = opts.reduce((t, o) => t + o.weight, 0);
  const strong = opts.some((o) => o.weight >= 6);
  if (!strong && random() > Math.min(0.5, 0.14 + total * 0.07)) return;
  let x = random() * total, chosen = opts[0];
  for (const o of opts) { x -= o.weight; if (x <= 0) { chosen = o; break; } }
  queueDecision(c, { kind: chosen.kind, data: { id: chosen.g.id } });
  gm(ensureGrand(chosen.g), chosen.beat);
  gp.qAge = c.age;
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

const rel = (c: Character, id?: string): Relationship | undefined => (id ? c.relationships.find((x) => x.id === id && x.alive) : undefined);
const gkFor = (c: Character, d: { data?: Record<string, unknown> }) => rel(c, d.data?.id as string);
const frailNow = (c: Character) => ensureAgeing(c).frailty >= 55 || c.stats.health < 35;

registerDecision("gkOrphan", (c, _w, d) => {
  const g = gkFor(c, d); const gone = g ? parentOfGrand(c, g) : undefined;
  if (!g || !gone) return null;
  const gr = ensureGrand(g);
  gm(gr, "orphan");
  const gn = first(g), pn = first(gone);
  const keep = sum(c, 8000), help = sum(c, 3000);
  const result = { text: "" };
  return ask("gkorphan", g, `${pn} is gone, and ${gn} is ${ageOf(c, g)}. The funeral is over and the casseroles have stopped. ${gn} is standing in your hallway with a bag, not saying anything. Whatever happens next, it's going to be partly up to you.`, result, d, [
    { label: `Take ${gn} in`, sublabel: `${money(keep)} a year, and the rest of your life rearranged`, tone: "good", disabled: c.money < keep,
      run: (cc) => { pay(cc, keep); gr.time = (gr.time ?? 0) + 8; lv(g, 22); stressUp(cc, 6); changeStat(cc, "happiness", 2, `Raising ${gn}`); mem(cc, g, "took_in", `You took ${gn} in after ${pn} died.`, 3); return `You made up the spare bed and put the nightlight on, the one from thirty years ago that you'd kept without knowing why. ${gn} asked, in the dark, if ${he(g)} could stay. "As long as you like," you said. It was the beginning of the hardest and best part of your life.`; } },
    { label: `Help ${gn}'s other family, and visit all the time`, sublabel: money(help), disabled: c.money < help,
      run: (cc) => { pay(cc, help); gr.time = (gr.time ?? 0) + 5; lv(g, 14); stressUp(cc, 3); changeStat(cc, "happiness", 1, `${gn} needs you`); return `You were at the door every week with the shopping and a plan. It wasn't the same as being there every night. ${gn} said it was enough, and you both knew it was the best you could manage.`; } },
    { label: "Stay close, but leave the decisions to those nearer", sublabel: "You're not able to do more",
      run: (cc) => { lv(g, 6); changeStat(cc, "happiness", -2, `Not doing more for ${gn}`); return `You rang on Sundays. It wasn't enough, and it was what you had. You thought about it often, in the middle of the night.`; } },
  ]);
});

registerDecision("gkBorn", (c, _w, d) => {
  const g = gkFor(c, d);
  const p = rel(c, d.data?.pid as string) ?? (g ? parentOfGrand(c, g) : undefined);
  if (!g || !p) return null;
  const gr = ensureGrand(g);
  const gn = first(g);
  const pn = first(p);
  const near = nearBy(c, g);
  const trip = near ? sum(c, 40) : sum(c, 650);
  const named = draw(g.id, "nm") < 0.25;
  const result = { text: "" };
  const word = g.gender === "male" ? "a boy" : g.gender === "female" ? "a girl" : "a baby";
  if (gr.great) {
    const trip2 = near ? sum(c, 40) : sum(c, 650);
    return ask("gkborn", g, `${pn} rings, and you can hear the baby behind ${him(p)}. "It's ${word}. ${gn}. We wanted you to be the first to know." You have to sit down. You're a great-grandparent, and you've lived long enough to be told.`, result, d, [
      { label: "Go and hold them", sublabel: near ? "Not far" : `Travel, ${money(trip2)}`, tone: "good", disabled: c.money < trip2 || frailNow(c) && !near,
        run: (cc) => { pay(cc, trip2); lv(g, 14); lv(p, 6); gr.time = (gr.time ?? 0) + 3; gr.seen = cc.age; changeStat(cc, "happiness", 9, `Holding ${gn}`); mem(cc, g, "first_held", `You held your great-grandchild ${gn}.`, 3); return `${pn} put ${gn} in your arms with the particular care you give to something that might outlast you. ${gn} gripped your finger. Four generations in one room, and a photograph, and your hands not entirely steady.`; } },
      { label: "Send a gift and your love", sublabel: "You're not up to the journey",
        run: (cc) => { lv(g, 4); lv(p, 2); changeStat(cc, "happiness", 4, "A great-grandchild"); return `${pn} held the phone up so you could see ${gn} breathing. It wasn't the same, and you cried a little anyway, and ${pn} pretended not to hear.`; } },
      { label: "Ring, and say you'll visit when you can",
        run: (cc) => { lv(g, 2); changeStat(cc, "happiness", 3, "A great-grandchild"); return `You said all the right things. ${pn} said it was fine. You put a reminder in the calendar and, for once, kept it.`; } },
    ]);
  }
  return ask("gkborn", g, `${pn} rings before it's light. "It's ${word}. We're all fine. We're calling ${him(g)} ${gn}."${named ? ` There's a pause. "${gn}'s middle name is yours."` : ""}`, result, d, [
    { label: "Be there within the hour", sublabel: `${near ? "Not far" : `Travel, ${money(trip)}`} · you don't remember getting dressed`, tone: "good", disabled: c.money < trip,
      run: (cc) => { pay(cc, trip); lv(g, 14); lv(p, 5); gr.time = (gr.time ?? 0) + 4; gr.seen = cc.age; changeStat(cc, "happiness", 8, `Holding ${gn}`); mem(cc, g, "first_held", `You held ${gn} when ${he(g)} was an hour old.`, 2); return `${pn} looked wrecked and radiant and handed ${gn} over without a word. ${gn} weighed nothing. You stood in the corner of the room holding ${him(g)}, and nobody asked you to give ${him(g)} back.`; } },
    { label: "Come at the weekend, once they've slept", sublabel: near ? "Flowers and a very small hat" : `Travel, ${money(trip)}`, disabled: c.money < trip,
      run: (cc) => { pay(cc, trip); lv(g, 8); lv(p, 4); gr.time = (gr.time ?? 0) + 2; gr.seen = cc.age; changeStat(cc, "happiness", 5, `Meeting ${gn}`); return `The house smelled of toast and tiredness. ${pn} said you'd got the timing right, and you didn't tell ${him(p)} it was the second thing you'd tried.`; } },
    { label: "Send flowers and wait to be asked", sublabel: "They have enough going on",
      run: (cc) => { lv(g, 2); lv(p, -1); changeStat(cc, "happiness", 2, "A new grandchild"); return `It was a week before ${pn} asked you over. It was nobody's fault, and it wasn't nothing.`; } },
  ]);
});

registerDecision("gkStay", (c, _w, d) => {
  const g = gkFor(c, d); const p = g ? liveParent(c, g) : undefined;
  if (!g || !p) return null;
  const gr = ensureGrand(g);
  const gn = first(g), pn = first(p);
  const result = { text: "" };
  return ask("gkstay", g, `${pn} has to go away for a few days, and asks if ${gn} can stay with you. "Only if it's not too much."`, result, d, [
    { label: "Spoil them rotten", sublabel: "Sweets for breakfast, bed when they like", tone: "good",
      run: (cc) => { gr.spoil = (gr.spoil ?? 0) + 1; gr.time = (gr.time ?? 0) + 4; lv(g, 10); lv(p, -2); stressUp(cc, 3); pay(cc, sum(cc, 120)); changeStat(cc, "happiness", 5, `${gn} stayed over`); return `${gn} had pancakes at four, fell asleep in front of the television, and was carried to bed in the dark. ${pn} came home to a child who talked about nothing but you.`; } },
    { label: "Keep to their routine", sublabel: "The usual bedtime, the usual vegetables",
      run: (cc) => { gr.time = (gr.time ?? 0) + 3; lv(g, 6); lv(p, 5); stressUp(cc, 2); changeStat(cc, "happiness", 3, `${gn} stayed over`); return `${gn} complained about the bedtime and then slept like a stone. ${pn} found the vegetables chart on your fridge and said nothing, in the nicest possible way.`; } },
    { label: "Say you can't, this time", sublabel: "You're not sure you've the energy",
      run: (cc) => { lv(p, -3); lv(g, -1); void cc; return `${pn} said of course, it was fine, and sorted something else out. You thought about it for longer than you'd have said.`; } },
  ]);
});

registerDecision("gkRules", (c, _w, d) => {
  const g = gkFor(c, d); const p = g ? liveParent(c, g) : undefined;
  if (!g || !p) return null;
  const gr = ensureGrand(g);
  const gn = first(g), pn = first(p);
  const result = { text: "" };
  return ask("gkrules", g, `${gn} told ${pn} what you let ${him(g)} have. ${pn} has rung. "I'm not cross. I just need the rules to be the same in both houses."`, result, d, [
    { label: "Back them up", sublabel: "Their house, their rules", tone: "good",
      run: () => { lv(p, 6); lv(g, -2); gr.spoil = 0; return `You told ${gn} the rules were the rules. ${gn} sulked for the length of a biscuit and then forgot. ${pn} sent you a message with a single heart in it.`; } },
    { label: "Say it's what grandparents are for",
      run: () => { lv(g, 5); lv(p, -6); gr.spoil = (gr.spoil ?? 0) + 1; return `"Everyone gets a grandparent who says yes," you said. ${pn} was quiet in a way you recognised from ${his(p)} teenage years.`; } },
    { label: "Meet in the middle", sublabel: "Treats at yours, rules at theirs",
      run: () => { lv(g, 2); lv(p, 3); gr.spoil = Math.max(0, (gr.spoil ?? 0) - 1); return `You agreed that the sweet tin lived at your house and nowhere else. ${gn} found this perfectly fair, and told ${his(g)} friends.`; } },
  ]);
});

registerDecision("gkLearn", (c, _w, d) => {
  const g = gkFor(c, d);
  if (!g) return null;
  const gr = ensureGrand(g);
  const gn = first(g);
  const thing = THINGS[Math.floor(draw(g.id, "learn") * THINGS.length)];
  const result = { text: "" };
  return ask("gklearn", g, `${gn} has been watching you. "Can you show me how to ${thing}? Nobody ever does."`, result, d, [
    { label: "Show them, properly", sublabel: "It'll take the whole afternoon", tone: "good",
      run: (cc) => { gr.skill = thing; gr.time = (gr.time ?? 0) + 4; lv(g, 10); stressUp(cc, 1); changeStat(cc, "happiness", 5, `Teaching ${gn}`); mem(cc, g, "taught", `You taught ${gn} to ${thing}.`, 2); return `You did it badly twice on purpose so ${gn} could correct you, and then ${gn} did it right. ${gn} held it up like a trophy and went to find a witness.`; } },
    { label: "Tell them how you learned it", sublabel: "A story instead of a lesson",
      run: (cc) => { gr.time = (gr.time ?? 0) + 2; lv(g, 6); changeStat(cc, "happiness", 3, `Time with ${gn}`); return `The story had a bit more drama than you remembered it having. ${gn} believed every word.`; } },
    { label: "Another time", sublabel: "You're tired",
      run: () => { lv(g, -3); return `"Another time" was the answer ${gn} had expected, and was a little bit sad about.`; } },
  ]);
});

registerDecision("gkSick", (c, _w, d) => {
  const g = gkFor(c, d); const p = g ? liveParent(c, g) : undefined;
  if (!g || !p) return null;
  const gr = ensureGrand(g);
  const gn = first(g), pn = first(p);
  const near = nearBy(c, g);
  const result = { text: "" };
  return ask("gksick", g, `${pn} rings late. ${gn}'s in the hospital overnight, a fever that wouldn't come down, and ${pn} can't be in two places. "Could you come? I don't want ${him(g)} to wake up with nobody."`, result, d, [
    { label: "Go now and sit with them", sublabel: near ? "It's a short drive in the dark" : "A long night, and a longer drive", tone: "good", disabled: frailNow(c) && !near,
      run: (cc) => { gr.time = (gr.time ?? 0) + 5; lv(g, 12); lv(p, 8); stressUp(cc, 4); cc.stats.health = clamp(cc.stats.health - 1); mem(cc, g, "sat_up", `You sat up with ${gn} in the hospital.`, 2); return `You read the same page of the same picture book eleven times. By morning the fever had broken and ${gn} woke up, saw you, and went back to sleep, satisfied. ${pn} cried when ${he(p)} arrived, a little.`; } },
    { label: "Come first thing in the morning", sublabel: "They'll be with their parents tonight",
      run: (cc) => { lv(g, 4); lv(p, 3); stressUp(cc, 2); return `You were there at seven with a flask and a bag of oranges. ${gn} was already getting better, and cross about the hospital food.`; } },
    { label: "Send money towards it", sublabel: money(sum(c, 800)), disabled: c.money < sum(c, 800),
      run: (cc) => { pay(cc, sum(cc, 800)); lv(p, 4); lv(g, 1); return `${pn} said you didn't have to. ${pn} also said thank you in a voice that meant it more than the words did.`; } },
  ]);
});

registerDecision("gkDay", (c, _w, d) => {
  const g = gkFor(c, d); const p = g ? liveParent(c, g) : undefined;
  if (!g) return null;
  const gr = ensureGrand(g);
  const gn = first(g);
  const a = ageOf(c, g);
  const what = a <= 8 ? "a school play, in which " + gn + " is the third tree" : a <= 11 ? "a football match, in the rain" : "a concert, where " + gn + " has a solo";
  const near = nearBy(c, g);
  const frail = frailNow(c);
  const result = { text: "" };
  return ask("gkday", g, `${gn} has ${what}. ${p ? first(p) + " says" : "They say"} it would mean the world if you were there.`, result, d, [
    { label: "Be there, front row", sublabel: frail ? "A long way for you these days" : near ? "Wouldn't miss it" : "You'll make a trip of it", tone: "good", disabled: !near && c.money < sum(c, 400),
      run: (cc) => { if (!near) pay(cc, sum(cc, 400)); gr.time = (gr.time ?? 0) + 3; gr.seen = cc.age; lv(g, 9); lv(p, 3); if (frail) cc.stats.health = clamp(cc.stats.health - 1); changeStat(cc, "happiness", 5, `Watching ${gn}`); mem(cc, g, "was_there", `You watched ${gn} from the front row.`, 1); return `${gn} looked for you in the first ten seconds, found you, and gave the smallest wave. You filmed the whole thing and watched it back that night, twice.`; } },
    { label: "Send a card and ring afterwards",
      run: (cc) => { lv(g, 2); changeStat(cc, "happiness", 1, "A card for " + gn); return `${gn} said it was fine. ${gn} also kept the card on the shelf for a year, which says something different.`; } },
    { label: "Let it go this time",
      run: () => { lv(g, -4); lv(p, -2); return `${gn} told you about it afterwards in great detail. That was the point at which you knew you should have been there.`; } },
  ]);
});

const CONFIDE: { text: (g: Relationship) => string; listen: (g: Relationship) => string }[] = [
  { text: (g) => `${first(g)} is good at ${his(g)} thing, and wants to quit. "Don't tell my parents. Please. They've put so much into it."`, listen: (g) => `You asked what ${first(g)} would do with the time instead, and ${he(g)} had an answer ready. It had clearly been waiting a long while.` },
  { text: (g) => `${first(g)} is dreading the exams. "Everyone says it's fine. It's not fine. I can't sleep."`, listen: (g) => `You didn't say it'd be fine. You said it would be hard and that ${he(g)} could do hard, and that for the next hour you'd just do the maths together.` },
  { text: (g) => `${first(g)} has fallen out with ${his(g)} best friend. "It's stupid. It's not stupid. I don't know."`, listen: (g) => `You told ${him(g)} about the friend you lost at that age and never got back, and how you'd write the first line differently. ${first(g)} went very quiet and then wrote it.` },
  { text: (g) => `${first(g)} doesn't want to go on to college. "Everyone's decided for me. Nobody asked me."`, listen: (g) => `Nobody had asked, you realised. You asked. It took ${first(g)} twenty minutes to say it and about one second for you to hear it.` },
];

registerDecision("gkConfide", (c, _w, d) => {
  const g = gkFor(c, d); const p = g ? liveParent(c, g) : undefined;
  if (!g || !p) return null;
  const gr = ensureGrand(g);
  const gn = first(g), pn = first(p);
  const t = CONFIDE[Math.floor(draw(g.id, "conf" + c.age) * CONFIDE.length)];
  const result = { text: "" };
  return ask("gkconfide", g, t.text(g), result, d, [
    { label: "Listen, and keep it between you", sublabel: "Say you won't tell, and mean it", tone: "good",
      run: (cc) => { gr.trust = (gr.trust ?? 0) + 1; gr.time = (gr.time ?? 0) + 3; lv(g, 11); changeStat(cc, "happiness", 4, `${gn} trusts you`); mem(cc, g, "confided", `${gn} told you something ${he(g)} couldn't tell ${his(g)} parents.`, 2); return t.listen(g); } },
    { label: `Tell them to talk to ${pn}`, sublabel: "Gently, and offer to be in the room",
      run: (cc) => { lv(g, 3); lv(p, 3); changeStat(cc, "happiness", 1, "Looking out for " + gn); return `${gn} looked at you like you'd moved to the other team, and then, a week later, did it anyway. ${pn} rang to say thanks, and not to ask what you'd said.`; } },
    { label: `Tell ${pn} yourself`, sublabel: "It's too big to sit on",
      run: () => { gr.trust = Math.max(0, (gr.trust ?? 0) - 1); lv(g, -10); lv(p, 4); return `${pn} handled it well. ${gn} stopped telling you things for a year, and you couldn't really say you hadn't earned it.`; } },
  ]);
});

registerDecision("gkFund", (c, _w, d) => {
  const g = gkFor(c, d); const p = g ? liveParent(c, g) : undefined;
  if (!g) return null;
  const gr = ensureGrand(g);
  const gn = first(g);
  gm(gr, "fund");
  const big = sum(c, 12000), half = sum(c, 6000), small = sum(c, 1500);
  const result = { text: "" };
  return ask("gkfund", g, `${gn}'s got a place to go to next year, a university course ${he(g)} has wanted for a long time. The money is the problem. ${p ? first(p) + " is" : "Their parents are"} doing sums at the kitchen table.`, result, d, [
    { label: "Pay for most of it", sublabel: money(big), tone: "good", disabled: c.money < big,
      run: (cc) => { pay(cc, big); gr.helped = true; lv(g, 14); lv(p, 8); changeStat(cc, "happiness", 6, `${gn}'s future`); mem(cc, g, "paid_fees", `You paid for ${gn}'s university.`, 2); return `${gn} didn't say anything for a long time. Then ${he(g)} said, "I'm going to be good at this. I promise." You said you'd never doubted it.`; } },
    { label: "Pay half", sublabel: money(half), disabled: c.money < half,
      run: (cc) => { pay(cc, half); gr.helped = true; lv(g, 9); lv(p, 5); changeStat(cc, "happiness", 4, `${gn}'s future`); return `Between you and ${p ? first(p) : "the family"} it nearly added up, and ${gn} found the rest in a weekend job. ${gn} worked harder for it than ${he(g)} might have otherwise.`; } },
    { label: "A gift towards it", sublabel: money(small), disabled: c.money < small,
      run: (cc) => { pay(cc, small); gr.helped = true; lv(g, 5); lv(p, 2); return `It wasn't the sum ${gn} had hoped, and ${gn} said it was perfect, and meant the second half of that.`; } },
    { label: "Be honest: you can't", sublabel: "Offer your time, and your spare room",
      run: (cc) => { lv(g, 1); lv(p, -1); changeStat(cc, "happiness", -1, "Not being able to help"); return `${gn} said not to worry about it. You worried about it for a month, and then drove ${gn} to the open day yourself.`; } },
  ]);
});

registerDecision("gkGrown", (c, _w, d) => {
  const g = gkFor(c, d);
  if (!g) return null;
  const gr = ensureGrand(g);
  const gn = first(g);
  const deposit = sum(c, 4000);
  const result = { text: "" };
  return ask("gkgrown", g, `${gn}'s grown, and has stopped asking for permission and started asking for opinions. "I've got a job offer in another city, and a flat I can almost afford. What would you do?"`, result, d, [
    { label: "Tell them straight what you'd do", sublabel: "Honestly, with the reasons",
      run: (cc) => { lv(g, 7); gr.time = (gr.time ?? 0) + 2; changeStat(cc, "happiness", 3, `Advising ${gn}`); return `${gn} wrote it down, which you found unnerving. A year later ${gn} told you it was the best advice ${he(g)} had ever ignored in part.`; } },
    { label: "Ask what they want, and keep asking", tone: "good",
      run: (cc) => { lv(g, 9); gr.time = (gr.time ?? 0) + 2; gr.trust = (gr.trust ?? 0) + 1; changeStat(cc, "happiness", 4, `${gn} trusts you`); return `By the end ${gn} had said out loud the thing ${he(g)} had been working up to. "Oh," ${he(g)} said. "So I know what I'm doing."`; } },
    { label: "Offer the deposit", sublabel: money(deposit), disabled: c.money < deposit,
      run: (cc) => { pay(cc, deposit); gr.helped = true; lv(g, 12); changeStat(cc, "happiness", 5, `Starting ${gn} off`); return `${gn} said ${he(g)} would pay you back. You said you'd take it in visits. There are, as of this year, two spare keys to the flat, and one of them is yours.`; } },
  ]);
});

registerDecision("gkKept", (c, _w, d) => {
  const g = gkFor(c, d); const p = g ? liveParent(c, g) : undefined;
  if (!g || !p) return null;
  const gr = ensureGrand(g);
  const gn = first(g), pn = first(p);
  const result = { text: "" };
  return ask("gkkept", g, `You haven't seen ${gn} in over a year. You see ${his(g)} photographs second-hand. ${pn} hasn't forbidden it. ${pn} just hasn't arranged anything.`, result, d, [
    { label: `Write to ${pn} and ask to see ${gn}`, sublabel: "Own what you can, and ask plainly", tone: "good",
      run: (cc) => { const ok = random() < 0.25 + p.level / 220; if (ok) { lv(p, 12); lv(g, 8); gr.time = (gr.time ?? 0) + 3; p.status = p.status === "estranged" ? undefined : p.status; changeStat(cc, "happiness", 5, `Seeing ${gn} again`); return `The reply was three lines, and the last one was, "Come on Saturday." ${gn} had grown a head. ${gn} asked if you were really the one on the card.`; } lv(p, 2); return `You wrote it four times, and sent the shortest. ${pn} wrote back, "I'll think about it." That's not nothing. It also isn't Saturday.`; } },
    { label: `Keep sending cards and letters to ${gn}`, sublabel: "Birthdays and the rest, whatever happens",
      run: (cc) => { lv(g, 5); changeStat(cc, "happiness", 1, `Writing to ${gn}`); return `You sent one every birthday, with a note a child could read and a stamp ${gn} could keep. Nobody replied. You kept going.`; } },
    { label: "Let it lie", sublabel: "You don't want to make it worse",
      run: (cc) => { lv(g, -6); changeStat(cc, "happiness", -3, `Not seeing ${gn}`); return `It's easier, for a while. Then ${gn} turns another year older in a house you don't visit, and it isn't easier.`; } },
  ]);
});

registerDecision("gkSplit", (c, _w, d) => {
  const p = rel(c, d.data?.id as string);
  if (!p) return null;
  const pn = first(p);
  const kids = grandkidsOf(c).filter((g) => g.coParent === p.id);
  const gn = kids[0] ? first(kids[0]) : "the children";
  const result = { text: "" };
  return ask("gksplit", p, `${pn} comes to see you in person. "It's over. We've told the children. I don't know what to do next." ${gn} is in the car, quiet, with a bag.`, result, d, [
    { label: "Have them stay with you for a while", sublabel: `About ${money(sum(c, 3000))} and a lot of noise`, tone: "good", disabled: c.money < sum(c, 3000),
      run: (cc) => { pay(cc, sum(cc, 3000)); lv(p, 12); for (const g of kids) { lv(g, 9); ensureGrand(g).time = (ensureGrand(g).time ?? 0) + 4; } if (p.kid) p.kid.home = "back"; stressUp(cc, 4); changeStat(cc, "happiness", 2, `Looking after ${pn}`); mem(cc, p, "took_in", `You took ${pn} and the children in when the marriage ended.`, 2); return `The spare room had four people in it by the end of the week, and one of them kept turning up in your bed at 3 a.m. ${pn} cried into the washing up. You said nothing wise at all. It was, ${pn} said later, exactly right.`; } },
    { label: "Help with a deposit on a place of their own", sublabel: money(sum(c, 5000)), disabled: c.money < sum(c, 5000),
      run: (cc) => { pay(cc, sum(cc, 5000)); lv(p, 10); for (const g of kids) lv(g, 4); return `It took ${pn} three weekends to find somewhere with a garden. You helped carry the sofa, which was the worst part of your year and also the best.`; } },
    { label: "Listen, and stay out of it", sublabel: "It's theirs to sort out",
      run: (cc) => { lv(p, 4); changeStat(cc, "happiness", -1, `${pn}'s marriage`); return `You said the right things and drove home in silence. You rang every night for a month. It's not much, and ${pn} noticed.`; } },
  ]);
});

registerDecision("gkStories", (c, _w, d) => {
  const g = gkFor(c, d);
  if (!g) return null;
  const gr = ensureGrand(g);
  const gn = first(g);
  const result = { text: "" };
  return ask("gkstories", g, `${gn} has a school project, a family tree, and a question. "Tell me where we come from. Not the version in the photographs. The real one."`, result, d, [
    { label: "Tell all of it, even the hard years", sublabel: "It's the only way it's worth telling", tone: "good",
      run: (cc) => { gr.heard = true; gr.time = (gr.time ?? 0) + 4; lv(g, 14); changeStat(cc, "happiness", 6, `Handing it down`); mem(cc, g, "told_story", `You told ${gn} the real story of the family.`, 3); return `It took a whole evening and a pot of tea. ${gn} didn't interrupt once, and at the end ${gn} said, quietly, "Thank you for telling me the bad bits." You realised you'd never said them out loud to anyone.`; } },
    { label: "Tell the good version", sublabel: "Some things can wait until they're older",
      run: (cc) => { gr.heard = true; lv(g, 5); changeStat(cc, "happiness", 3, `Time with ${gn}`); return `It was a lovely story, and mostly true. ${gn} got an A and a family tree with all the branches in order.`; } },
    { label: "Give them something of yours", sublabel: "A ring, a watch, a bundle of old letters",
      run: (cc) => { gr.heard = true; gr.helped = true; lv(g, 16); changeStat(cc, "happiness", 7, `Passing it on`); mem(cc, g, "heirloom", `You gave ${gn} something that had been in the family for years.`, 3); return `You went to the drawer you never open and came back with the thing wrapped in a handkerchief. ${gn} held it as though it might break, which it very nearly could. "Are you sure?" ${gn} asked. You were.`; } },
  ]);
});


// ------------------------------------------------------------------ their own lives

/** What a grandchild does with their life once they're grown. It happens whether or not you're watching; the news and the scenes are what reach you. */
function growUp(c: Character): void {
  const greats = c.relationships.filter((r) => r.type === "grandchild" && r.alive && ensureGrand(r).great).length;
  for (const r of grandkidsOf(c)) {
    const gr = ensureGrand(r);
    if (gr.great) continue;
    const a = ageOf(c, r);
    const n = first(r);
    const p = parentOfGrand(c, r);
    if (a === 18 && !gr.path) {
      const pull = clamp(0.28 + (gr.helped ? 0.22 : 0) + (p && p.job && p.job !== "Between jobs" ? 0.08 : 0) + (c.money > 150000 ? 0.1 : 0), 0.15, 0.75);
      const roll = random();
      if (roll < pull) { gr.path = "college"; r.job = "Student"; addNews(c, "milestone", r, `${n} started college.`); }
      else if (roll < pull + (1 - pull) * 0.45) { gr.path = "trade"; r.job = pick(["Apprentice electrician", "Apprentice plumber", "Carpenter's apprentice", "Trainee mechanic", "Trainee chef"]); addNews(c, "job", r, `${n} started as a ${r.job.toLowerCase()}.`); }
      else if (roll < pull + (1 - pull) * 0.85) { gr.path = "work"; r.job = pick(["Retail associate", "Barista", "Warehouse worker", "Delivery driver", "Line cook", "Receptionist"]); addNews(c, "job", r, `${n} started working as a ${r.job.toLowerCase()}.`); }
      else { gr.path = "gap"; r.job = "Between jobs"; addNews(c, "milestone", r, `${n} is taking some time to work out what comes next.`); }
    }
    if (gr.path === "college" && a === 22 && r.job === "Student") {
      r.job = pick(PERSON_JOBS);
      addNews(c, "job", r, `${n} graduated and started as a ${r.job.toLowerCase()}.`);
    }
    if (gr.path === "gap" && a >= 19 && a <= 26 && r.job === "Between jobs" && random() < 0.35) {
      r.job = pick(PERSON_JOBS);
      addNews(c, "job", r, `${n} found ${his(r)} feet, and a job as a ${r.job.toLowerCase()}.`);
    }
    // love and family, in their own time
    if (a >= 22 && a <= 36 && !gr.partnered && !r.married && random() < 0.08) {
      gr.partnered = true;
      addNews(c, "wedding", r, `${n} has started seeing someone.`);
    } else if (a >= 24 && a <= 40 && gr.partnered && !r.married && random() < 0.07) {
      r.married = true;
      gr.wed = true;
      addNews(c, "wedding", r, `${n} got engaged.`, true);
    } else if (a >= 24 && a <= 42 && r.married && !gr.wed && (gr.kids ?? 0) < 3 && greats < 8 && random() < 0.07) {
      gr.kids = (gr.kids ?? 0) + 1;
      const gc = addPerson(c, { type: "grandchild", age: 0, lastName: r.name.split(" ").slice(-1)[0], level: 60, fields: { coParent: r.id } });
      ensureGrand(gc).great = true;
      welcomeGrandchild(c, gc, r);
      c.stats.happiness = clamp(c.stats.happiness + 6);
      addNews(c, "baby", r, `${n} had a baby. You're a great-grandparent!`, true);
      c.yearLog.push(`${n} had a baby. You're a great-grandparent!`);
    }
    // a rough patch: the breakup, the layoff, the thing nobody mentioned
    if (a >= 20 && a <= 45 && (gr.rough ?? 0) === 0 && random() < 0.018) {
      gr.rough = 1;
      addNews(c, "breakup", r, `${n} is having a hard time lately.`);
    } else if ((gr.rough ?? 0) > 0 && random() < 0.25) {
      gr.rough = 0;
    }
  }
}

registerDecision("gkWedding", (c, _w, d) => {
  const g = gkFor(c, d);
  if (!g) return null;
  const gr = ensureGrand(g);
  gr.wed = false;
  gr.met = true;
  gm(gr, "wedding");
  const gn = first(g);
  const gift = sum(c, 2500);
  const result = { text: "" };
  return ask("gkwedding", g, `${gn}'s getting married, and has come to tell you in person. "It's in the spring. I'd like you there, and I'd like you to say something. Not a speech. Just something true."`, result, d, [
    { label: "Say yes, and write something true", sublabel: "It'll take you a week and three drafts", tone: "good", disabled: frailNow(c) && !nearBy(c, g),
      run: (cc) => { gr.time = (gr.time ?? 0) + 4; gr.seen = cc.age; lv(g, 14); stressUp(cc, 2); changeStat(cc, "happiness", 7, `${gn}'s wedding`); mem(cc, g, "toast", `You spoke at ${gn}'s wedding.`, 3); return `You stood up with the paper in your hand and then put it down. You said the thing about the first time ${gn} fell asleep on your shoulder, and the last thing you said was, "Look after each other." The room did what rooms do. ${gn} came across the floor to you before the music started.`; } },
    { label: "Be there, and give them a wedding gift", sublabel: money(gift), disabled: c.money < gift,
      run: (cc) => { pay(cc, gift); gr.helped = true; lv(g, 9); changeStat(cc, "happiness", 5, `${gn}'s wedding`); return `You danced one dance, badly, with the bride's grandmother, who was worse. ${gn} said the gift was too much, and spent it on a sofa, and sent a photograph.`; } },
    { label: "Come for the ceremony and leave early", sublabel: "Crowds aren't what they were",
      run: (cc) => { lv(g, 3); changeStat(cc, "happiness", 2, `${gn}'s wedding`); return `You saw the vows, which were the part you'd come for, and slipped out before the speeches. ${gn} understood. It left a small, quiet gap in the photographs, with your coat on a chair.`; } },
  ]);
});

registerDecision("gkMeet", (c, _w, d) => {
  const g = gkFor(c, d);
  if (!g) return null;
  const gr = ensureGrand(g);
  gr.met = true;
  const gn = first(g);
  const result = { text: "" };
  return ask("gkmeet", g, `${gn} wants you to meet someone. "It's serious. I wouldn't ask otherwise. Come for dinner? And be nice." The last part is the real request.`, result, d, [
    { label: "Be warm, and ask about them", tone: "good",
      run: (cc) => { lv(g, 10); gr.trust = (gr.trust ?? 0) + 1; changeStat(cc, "happiness", 4, `Meeting ${gn}'s partner`); return `You asked questions and then listened to the answers, which turned out to be the whole trick. By pudding ${gn}'s partner was laughing at your stories. ${gn} walked you to the car and said, "Thank you for that," with a lot of meaning.`; } },
    { label: "Tell them an embarrassing story about " + first(g), sublabel: "A grandparent's privilege",
      run: (cc) => { lv(g, 5); changeStat(cc, "happiness", 5, "A good dinner"); return `The one about the bath and the duck. ${gn} went the colour of the tablecloth. ${gn}'s partner was in tears. It broke every ice in the building and ${gn} has not forgiven you, fully.`; } },
    { label: "Size them up, and say what you think afterwards", sublabel: "You've got decades of practice at it",
      run: (cc) => { lv(g, -2); changeStat(cc, "happiness", 1, "Meeting someone new"); return `You had a view and you gave it, kindly and straight. ${gn} said it was noted. A year from now, ${gn} may even agree with parts of it.`; } },
  ]);
});

registerDecision("gkBroke", (c, _w, d) => {
  const g = gkFor(c, d);
  if (!g) return null;
  const gr = ensureGrand(g);
  const gn = first(g);
  const loan = sum(c, 2500);
  const result = { text: "" };
  return ask("gkbroke", g, `${gn} has been out of work for months, and it shows. ${gn} hasn't asked for anything. ${he(g)} doesn't need to. "I'm fine," ${he(g)} says, looking at the table. "Honestly."`, result, d, [
    { label: "Quietly cover their rent for a while", sublabel: money(loan), tone: "good", disabled: c.money < loan,
      run: (cc) => { pay(cc, loan); gr.helped = true; lv(g, 12); changeStat(cc, "happiness", 3, `Helping ${gn}`); if (random() < 0.6) { g.job = pick(PERSON_JOBS); addNews(cc, "job", g, `${gn} got a job as a ${g.job.toLowerCase()}.`); } return `You put it into the account without being asked and said nothing about it. ${gn} found out three days later and rang, and didn't say anything for a long time. "I'll pay you back." "I know," you said. You were both lying, kindly.`; } },
    { label: "Help them look: contacts, a reference, a decent suit", sublabel: "A hand up, not a handout",
      run: (cc) => { lv(g, 8); gr.time = (gr.time ?? 0) + 2; changeStat(cc, "happiness", 3, `Helping ${gn}`); if (random() < 0.5) { g.job = pick(PERSON_JOBS); addNews(cc, "job", g, `${gn} got a job as a ${g.job.toLowerCase()}.`); } return `You rang three people you hadn't spoken to in years and wrote a reference that was only slightly generous. One of the three said yes. ${gn} wore your suit to the interview, which fitted ${him(g)} better than it ever fitted you.`; } },
    { label: "Listen, and tell them it'll turn",
      run: (cc) => { lv(g, 4); changeStat(cc, "happiness", 1, `Listening to ${gn}`); return `You told them about the year you were out of work, and what it taught you, and that it ended. ${gn} nodded and ate the whole plate of food you put in front of ${him(g)}.`; } },
  ]);
});

registerDecision("gkTrouble", (c, _w, d) => {
  const g = gkFor(c, d);
  if (!g) return null;
  const gr = ensureGrand(g);
  const gn = first(g);
  const clinic = sum(c, 3500);
  const result = { text: "" };
  return ask("gktrouble", g, `${gn} has been drinking more than ${he(g)} should, and you're not the only one who's noticed. ${gn} turns up at your door at ten at night, not asking for anything, not saying why.`, result, d, [
    { label: "Let them in, and let them talk", sublabel: "No fixing, just there", tone: "good",
      run: (cc) => { gr.rough = 0; gr.trust = (gr.trust ?? 0) + 1; gr.time = (gr.time ?? 0) + 3; lv(g, 13); stressUp(cc, 3); changeStat(cc, "happiness", 2, `${gn} trusts you`); mem(cc, g, "was_there", `${gn} came to you when things were falling apart.`, 3); return `It took until two in the morning to get to the real thing, which wasn't the drink. You made tea nobody drank. When ${gn} finally slept on the sofa you sat up in the chair, in case. In the morning ${gn} said it was the first night in a long time that hadn't felt long.`; } },
    { label: "Offer to pay for proper help", sublabel: money(clinic), disabled: c.money < clinic,
      run: (cc) => { pay(cc, clinic); gr.helped = true; gr.rough = 0; lv(g, 9); stressUp(cc, 2); changeStat(cc, "happiness", 2, `Helping ${gn}`); return `${gn} bristled, then took the card with the number on it. It was months before you heard how it was going, and when you did, ${gn} said it in four words, and they were good ones.`; } },
    { label: `Say it to ${gn}'s parent`, sublabel: "You can't carry this alone",
      run: (cc) => { gr.trust = Math.max(0, (gr.trust ?? 0) - 1); lv(g, -8); const p = parentOfGrand(cc, g); if (p) lv(p, 4); return `The family dealt with it better than you'd feared. ${gn} was furious for about a year, and then, one day, wasn't.`; } },
  ]);
});

registerDecision("gkLaw", (c, _w, d) => {
  const g = gkFor(c, d);
  if (!g) return null;
  const gr = ensureGrand(g);
  const gn = first(g);
  const lawyer = sum(c, 4000);
  const result = { text: "" };
  return ask("gklaw", g, `The phone goes at four in the morning. It's ${gn}, in a voice you don't know. A fight outside a bar, a charge, a night in a cell. "I didn't know who else to call. Please don't tell Mum."`, result, d, [
    { label: "Get them a proper lawyer", sublabel: money(lawyer), tone: "good", disabled: c.money < lawyer,
      run: (cc) => { pay(cc, lawyer); gr.helped = true; lv(g, 11); stressUp(cc, 3); changeStat(cc, "happiness", -1, `${gn} in trouble`); return `It was knocked down to a caution and a fine, and a very long lecture in your car afterwards that you didn't have to give, because ${gn} gave it to ${himself(g)}. You never did tell ${gn}'s parent. You also never forgot being rung at four.`; } },
    { label: "Drive down, and sit with them", sublabel: "Be there, and no more",
      run: (cc) => { lv(g, 8); stressUp(cc, 3); gr.time = (gr.time ?? 0) + 2; return `You waited in a plastic chair for five hours and said nothing useful. When ${gn} came out you said, "Breakfast?" and ${gn} cried into a fried egg.`; } },
    { label: "Say they'll have to face it", sublabel: "They're an adult",
      run: (cc) => { lv(g, -6); changeStat(cc, "happiness", -2, `Not helping ${gn}`); return `You told ${gn} you loved ${him(g)} and that this one was ${his(g)} to carry. It was the right thing, probably. It didn't feel like it at four in the morning, or for a good while after.`; } },
  ]);
});
const himself = (r: Relationship) => (r.gender === "male" ? "himself" : r.gender === "female" ? "herself" : "themself");

registerDecision("gkBiz", (c, _w, d) => {
  const g = gkFor(c, d);
  if (!g) return null;
  const gr = ensureGrand(g);
  const gn = first(g);
  const stake = sum(c, 8000);
  const result = { text: "" };
  return ask("gkbiz", g, `${gn} has a plan, and a spreadsheet to go with it. A small business, ${his(g)} own, the thing ${he(g)}'s wanted since ${he(g)} was little. "I'm not asking you for the money. I'm asking what you think."`, result, d, [
    { label: "Back them with a stake", sublabel: money(stake) + " · you might not see it again", disabled: c.money < stake,
      run: (cc) => { pay(cc, stake); gr.helped = true; lv(g, 13); changeStat(cc, "happiness", 4, `Backing ${gn}`); const good = random() < 0.5; if (good) { cc.money += Math.round(stake * (1.3 + random() * 1.2)); cc.yearLog.push(`${gn}'s business paid your stake back, with interest.`); return `Two years later ${gn} slid an envelope across the table. It was the stake, plus some, and a card that said "Silent Partner" in a very small font. You kept the card.`; } return `It didn't take. ${gn} closed up with a spreadsheet of what went wrong, and called you before anyone else, to say sorry. You said it was the best money you'd ever spent, and found, to your surprise, that it was.`; } },
    { label: "Go through the plan with them, line by line", tone: "good", sublabel: "Tough questions, honestly asked",
      run: (cc) => { lv(g, 10); gr.trust = (gr.trust ?? 0) + 1; gr.time = (gr.time ?? 0) + 2; changeStat(cc, "happiness", 3, `Advising ${gn}`); return `You found three holes and one idea nobody had thought of. ${gn} took notes, as ever. A year on, the business is open, and your idea is on the sign.`; } },
    { label: "Tell them to wait, and save a bit longer",
      run: (cc) => { lv(g, 1); changeStat(cc, "happiness", -1, "Dampening a dream"); return `It was sensible. ${gn} said so. ${gn} also looked, for a second, like someone who'd been told to wait before, a lot, by a lot of people.`; } },
  ]);
});
