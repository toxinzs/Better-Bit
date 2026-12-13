import type { Character, EventChoice, LifeEvent, Relationship, WorldState } from "../types";
import type { CrimeDef } from "../data/crimes";
import { clamp } from "./util";
import { random } from "./rng";
import { changeStat } from "./stats";
import { ageOf, markDeceased, uid } from "./people";
import { registerDecision, finishDecision, queueDecision } from "./decisionQueue";
import { remember } from "./memory";
import { first, sum } from "./friends";
import { buildArrestEvent, goFugitive } from "./crime";
import type { ArrestCtx } from "./crime";
import { addHeat } from "./ugState";
import { traitMod } from "./character";

// Killing someone, as a game system with weight. It's adults only on both sides: you must be 18+ and so must the
// person, and it's never available against a child. It's a chain of choices, not a button: whether to go through with
// it, how, what to do afterwards, and then the long tail (a detective who comes back, a conscience that doesn't
// settle, a family that finds out). The text stays at the level of a novel's summary: what happened, how it felt, what
// followed. It never explains how to actually do anything.

export const MURDER_CRIME: CrimeDef = {
  id: "murder",
  label: "murder",
  tier: "serious",
  minAge: 18,
  successBase: 0,
  rewardMin: 0,
  rewardMax: 0,
  sentenceMinYears: 20,
  sentenceMaxYears: 45,
  bailAmount: 250000,
  heat: 40,
  harm: 3,
};

const ATTEMPT_CRIME: CrimeDef = { ...MURDER_CRIME, id: "attempted-murder", label: "attempted murder", sentenceMinYears: 6, sentenceMaxYears: 18, bailAmount: 80000 };

export type MurderCase = { name: string; age: number; evidence: number; method: string; rel: string; payout?: number };
const cases = (c: Character): MurderCase[] => (c.homicide ??= { kills: 0, cases: [] }).cases;

const li = (c: Character) => Math.max(0.5, sum(c, 1000) / 1000);
const clamp100 = (n: number) => clamp(Math.round(n));
const relWord = (r: Relationship) => (r.type === "partner" ? "partner" : r.type === "mother" || r.type === "father" ? "parent" : r.type === "sibling" ? "sibling" : r.type === "friend" ? "friend" : "acquaintance");

/** Who it can be done to. A young person (13+) can turn on an adult, and an adult can turn on an adult, but nobody
 *  can ever do it to a child or to anyone under 18. */
export function murderLock(c: Character, r: Relationship): string | null {
  if (r.type === "child" || ageOf(c, r) < 18) return "n/a";
  if (c.age < 13) return "n/a";
  if (c.inJail) return "Not from a cell";
  return null;
}

const MANSLAUGHTER: CrimeDef = { ...MURDER_CRIME, id: "manslaughter", label: "manslaughter", sentenceMinYears: 2, sentenceMaxYears: 10, bailAmount: 40000, heat: 25 };

/** One arrest path for everything here: a young person gets a juvenile sentence, but a long one. */
function arrest(c: Character, crime: CrimeDef, ctx: ArrestCtx = {}): LifeEvent {
  return buildArrestEvent(crime, c, { ...ctx, juvenileCap: crime.id === "murder" ? 12 : crime.id === "attempted-murder" ? 6 : 5 });
}

/** The rare tragedy in a fight between two young people: it isn't planned, it just goes wrong. */
export function tragicFight(c: Character, other?: Relationship): LifeEvent | undefined {
  if (!other || !other.alive || other.type === "child") return undefined;
  if (random() >= 0.012) return undefined;
  markDeceased(c, other, "killed in a fight");
  const h = (c.homicide ??= { kills: 0, cases: [] });
  h.kills += 1;
  c.stress = clamp((c.stress ?? 25) + 30);
  c.sanity = clamp((c.sanity ?? 75) - 10);
  changeStat(c, "happiness", -25, "What happened");
  remember(c, "killed", `A fight with ${other.name} went terribly wrong, and they didn't survive.`, "Trouble", { unique: false });
  const line = `The fight with ${other.name} went terribly wrong. It was one blow too many in a moment you can't take back, and ${other.name} didn't get up.`;
  c.yearLog.push(line);
  c.fullLog.push({ age: c.age, text: line });
  exposeKiller(c);
  return arrest(c, MANSLAUGHTER, { evidence: 0.2 });
}

// ------------------------------------------------------------------ step 1: are you sure

export function buildMurderEvent(c: Character, r: Relationship, world: WorldState): LifeEvent {
  const name = first(r);
  const close = r.level >= 60;
  return {
    id: uid("murder-sure"),
    minAge: 0,
    maxAge: 999,
    banner: { title: "Think about this", subtitle: r.name, icon: "skull" },
    text: () => `${c.age < 18 ? "You're young, and you've never felt so alone with a thought. " : ""}You have been turning it over for a long time. ${close ? `${name} is someone you know well, and that only makes it harder to look at.` : `${name} is a name you can't stop coming back to.`} Once it's done, nobody can undo it, and almost everything in your life will be measured from that day.`,
    choices: [
      { label: "Go through with it", tone: "danger", effect: (cc) => chooseMethod(cc, r, world), resultText: () => "You made up your mind." },
      {
        label: "Walk away from it",
        tone: "good",
        effect: (cc) => { changeStat(cc, "happiness", 3, "Stepping back"); cc.stress = clamp((cc.stress ?? 25) - 6); },
        resultText: () => `You put it down and made yourself breathe. In the morning it looked like what it was: a thought you didn't have to act on.`,
      },
      {
        label: "Talk to someone first",
        sublabel: "A therapist, $120",
        effect: (cc) => { if (cc.money >= 120) cc.money -= 120; cc.stress = clamp((cc.stress ?? 25) - 14); changeStat(cc, "happiness", 5, "Being listened to"); },
        resultText: () => `It wasn't a conversation you'd planned to have. The person across from you didn't flinch, and by the end the thing in your chest had changed shape.`,
      },
    ],
  };
}

// ------------------------------------------------------------------ step 2: how

type Method = { id: string; label: string; sub: string; need?: (c: Character) => string | null; p: (c: Character, r: Relationship) => number; evidence: number; noisy: number; pay?: (c: Character) => number; win: (n: string) => string; lose: (n: string) => string };

const METHODS: Method[] = [
  { id: "hands", label: "Attack them in a rage", sub: "Fast and loud. Leaves a mess.", p: (c, r) => 0.3 + ((c.stats.health ?? 60) - (r.health ?? 70)) / 200 - (c.age < 18 ? 0.18 : 0), evidence: 40, noisy: 0.45,
    win: (n) => `It was over in a few awful minutes. Afterwards the room was very quiet, and ${n} didn't move.`, lose: (n) => `${n} fought back harder than you expected and got away, bruised, with a very clear idea of who did it.` },
  { id: "blade", label: "Use a knife", sub: "Quiet. Very hard to explain away.", p: (c) => 0.55 + (c.stats.health - 50) / 300 - (c.age < 18 ? 0.1 : 0), evidence: 50, noisy: 0.3,
    win: (n) => `It was quicker than you'd feared and far worse than you'd imagined. ${n} slid down the wall without a sound.`, lose: (n) => `It didn't go the way you'd pictured. ${n} got out of the door alive and bleeding, and you were left with what you'd done.` },
  { id: "gun", label: "Use a gun", sub: "Reliable. Costs money. Loud.", need: (c) => (c.age < 18 ? "Adults only" : c.money < sum(c, 400) ? `Needs ${"$" + sum(c, 400).toLocaleString()} to get one` : null), pay: (c) => sum(c, 400), p: () => 0.82, evidence: 55, noisy: 0.6,
    win: (n) => `One sound, and then a silence that went on and on. ${n} was gone before you'd finished understanding it.`, lose: (n) => `Your hands shook and it went wide. ${n} was out of the door before you could try again, and the whole street heard.` },
  { id: "poison", label: "Poison them slowly", sub: "Needs patience and a clear head.", need: (c) => (c.stats.smarts < 40 ? "You'd get it wrong (needs Smarts 40)" : null), p: (c) => 0.45 + c.stats.smarts / 250, evidence: 22, noisy: 0.05,
    win: (n) => `It took days, and the doctors called it natural causes for as long as they could. ${n} died in a hospital bed, and you held their hand.`, lose: (n) => `${n} fell ill and recovered. A doctor ran a test you hadn't thought of, and the questions started.` },
  { id: "accident", label: "Stage an accident", sub: "Plan it carefully. Needs brains.", need: (c) => (c.stats.smarts < 55 ? "Too complicated for you (needs Smarts 55)" : null), p: (c) => 0.4 + c.stats.smarts / 250, evidence: 14, noisy: 0.05,
    win: (n) => `It looked exactly like bad luck. The police wrote it up as an accident. ${n}'s funeral was well attended.`, lose: (n) => `${n} walked away from it with a story about a near miss, and a look in their eye that didn't go away.` },
  { id: "hitman", label: "Hire a professional", sub: "Expensive. And they never forget who hired them.", need: (c) => (c.age < 18 ? "Adults only" : c.money < sum(c, 12000) ? `Needs ${"$" + sum(c, 12000).toLocaleString()} or more` : null), p: () => 0.86, evidence: 24, noisy: 0.1,
    win: (n) => `A short message arrived, with no details and a polite goodbye. By morning, ${n} was gone and you were out of money.`, lose: (n) => `The money went, and nothing happened. ${n} is still out there, and someone else now has something on you.` },
];

function chooseMethod(c: Character, r: Relationship, world: WorldState): LifeEvent {
  const name = first(r);
  return {
    id: uid("murder-how"),
    minAge: 0,
    maxAge: 999,
    banner: { title: `How?`, subtitle: r.name, icon: "skull" },
    text: () => `${name} has no idea. Every route you consider has a cost, a risk, and a trail. You're not choosing a method so much as choosing what you'll have to live with.`,
    choices: [
      ...METHODS.map((m): EventChoice => {
        const why = m.need?.(c) ?? null;
        return {
          label: m.label,
          sublabel: why ?? m.sub,
          disabled: !!why,
          tone: "danger",
          effect: (cc) => carryOut(cc, r, m, world),
          resultText: () => "You made your choice.",
        };
      }),
      { label: "Stop", tone: "good", effect: (cc) => { changeStat(cc, "happiness", 2, "Stopping"); }, resultText: () => `You stopped. Nothing had happened yet, and everything still could.` },
    ],
  };
}

// ------------------------------------------------------------------ step 3: it happens (or doesn't)

function carryOut(c: Character, r: Relationship, m: Method, world: WorldState, deal?: { p: number }): LifeEvent | void {
  const name = first(r);
  if (m.id === "hitman" && !deal) return hitmanDeal(c, r, m, world);
  if (m.pay) c.money -= Math.min(c.money, m.pay(c));
  const killed = random() < clamp(deal ? deal.p : m.p(c, r), 0.1, 0.95);
  if (deal && c.homicide?.hitman) { const hm = c.homicide.hitman; hm.jobs += killed ? 1 : 0; hm.leverage += killed ? 26 : 12; } // he knows who hired him either way
  addHeat(c, 6);
  if (!killed) {
    r.level = 0;
    r.status = "estranged";
    c.stress = clamp((c.stress ?? 25) + 20);
    changeStat(c, "happiness", -12, "A failed attempt");
    const line = m.lose(name);
    c.yearLog.push(line);
    c.fullLog.push({ age: c.age, text: line });
    // they know who it was
    const reported = random() < 0.4 + m.noisy * 0.4;
    if (reported) return arrest(c, ATTEMPT_CRIME, { evidence: 0.1 });
    return { id: uid("murder-fail"), minAge: 0, maxAge: 999, banner: { title: "It failed", subtitle: r.name, icon: "skull" }, text: () => `${line}\n\n${name} hasn't gone to the police, yet. They've stopped answering anything you send, and every unfamiliar car outside makes your stomach drop.`, choices: [{ label: "Carry that with you", effect: () => {}, resultText: () => "You got through the night, and the next one." }] };
  }

  markDeceased(c, r, "murdered");
  const h = (c.homicide ??= { kills: 0, cases: [] });
  h.kills += 1;
  changeStat(c, "happiness", -10 - Math.round(Math.max(0, 1 - Math.max(0, -traitMod(c, "a"))) * 8), "What you did");
  c.stress = clamp((c.stress ?? 25) + 22);
  c.sanity = clamp((c.sanity ?? 75) - 8);
  c.criminalRecord = c.criminalRecord || false;
  remember(c, "killed", `You took ${r.name}'s life.`, "Trouble", { unique: false });
  const line = m.win(name);
  c.yearLog.push(line);
  c.fullLog.push({ age: c.age, text: line });
  return coverUp(c, r, m, world, line);
}

// ------------------------------------------------------------------ step 4: afterwards

function coverUp(c: Character, r: Relationship, m: Method, world: WorldState, line: string): LifeEvent {
  const name = first(r);
  let ev = m.evidence + (r.type === "partner" ? 20 : r.type === "mother" || r.type === "father" || r.type === "sibling" ? 12 : r.level >= 50 ? 8 : 0);
  const rival = c.relationships.find((x) => x.alive && x.id !== r.id && x.type !== "child" && ageOf(c, x) >= 18 && x.level <= 30);
  let out = "";
  const set = (t: string) => { out = t; };
  const choices: EventChoice[] = [
    { label: "Leave and say nothing", tone: "danger", effect: (cc) => { set(`You walked out into ordinary daylight. The world went on exactly as before, which was the strangest part.`); return resolve(cc, r, m, ev, out, world); }, resultText: () => "You made your choice." },
    {
      label: "Make it look like an accident", sublabel: c.stats.smarts >= 45 ? undefined : "Needs Smarts 45", tone: "danger", disabled: c.stats.smarts < 45,
      effect: (cc) => { const ok = random() < 0.4 + cc.stats.smarts / 200; ev += ok ? -20 : 12; set(ok ? `You rearranged the scene with a steady hand you didn't know you had.` : `You tried to arrange it, and the more you did, the less it made sense.`); return resolve(cc, r, m, ev, out, world); }, resultText: () => "You made your choice.",
    },
    {
      label: "Clean up and get rid of what you can", tone: "danger",
      effect: (cc) => { const ok = random() < 0.55 + cc.stats.smarts / 300; ev += ok ? -15 : 10; set(ok ? `It took hours. When you'd finished, you hardly recognised the room.` : `You missed something, and you knew it as you left.`); return resolve(cc, r, m, ev, out, world); }, resultText: () => "You made your choice.",
    },
    { label: "Call it in and act shocked", tone: "danger", effect: (cc) => { const sus = r.type === "partner" || r.type === "mother" || r.type === "father" ? 14 : 4; ev += (random() < 0.5 ? -8 : 6) + sus; set(`Your voice shook on the phone, and it wasn't entirely an act.`); return resolve(cc, r, m, ev, out, world); }, resultText: () => "You made your choice." },
    ...(rival ? [{
      label: `Point the finger at ${first(rival)}`, sublabel: "Ruin someone else's life instead", tone: "danger" as const,
      effect: (cc: Character) => { const ok = random() < 0.5; ev += ok ? -25 : 25; rival.level = 0; rival.status = "estranged"; set(ok ? `The story fit, and it was easier to tell than you'd imagined. ${first(rival)} will pay for it.` : `The story had holes, and the police found them.`); changeStat(cc, "happiness", -4, "Letting someone else take the blame"); return resolve(cc, r, m, ev, out, world); }, resultText: () => "You made your choice.",
    }] : []),
    {
      label: "Turn yourself in", tone: "good",
      effect: (cc) => arrest(cc, MURDER_CRIME, { evidence: 0.15 }),
      resultText: () => "You walked into a police station and said it out loud.",
    },
  ];
  return {
    id: uid("murder-after"),
    minAge: 0,
    maxAge: 999,
    banner: { title: "Afterwards", subtitle: `${name} is gone`, icon: "skull" },
    text: () => `${line}\n\nNow you're standing in the aftermath of your own decision, and every second is a choice about who you're going to be.`,
    choices,
  };
}

function resolve(c: Character, r: Relationship, m: Method, evidence: number, narration: string, world: WorldState): LifeEvent | void {
  void world;
  let ev = evidence;
  c.yearLog.push(narration);
  // a loud method has a good chance of being seen or heard
  if (random() < m.noisy * 0.55) { ev += 22; c.yearLog.push("Someone saw or heard something, and they won't forget it."); }
  ev = clamp100(ev);
  addHeat(c, 20);
  const caughtNow = random() < clamp((ev - 18) / 140, 0, 0.75);
  if (caughtNow) {
    c.yearLog.push(`It didn't hold. Within days the police were at your door.`);
    exposeKiller(c);
    return arrest(c, MURDER_CRIME, { evidence: ev / 200 });
  }
  const rec: MurderCase = { name: r.name, age: c.age, evidence: ev, method: m.id, rel: relWord(r) };
  // a spouse or partner's life insurance pays out to the one left behind, which is also exactly what a detective looks at
  if (c.age >= 18 && r.type === "partner" && random() < 0.5) {
    const payout = sum(c, 150000);
    c.money += payout;
    rec.payout = payout;
    rec.evidence = clamp100(rec.evidence + 16);
    c.yearLog.push(`The life insurance paid out $${payout.toLocaleString()} to you as the surviving partner. It's a lot of money, and a lot of attention.`);
  }
  cases(c).push(rec);
  c.yearLog.push(`Nobody came for you. Not that day, not that week. It doesn't feel like escape. It feels like waiting.`);
}

/** An arrest out of an open case. Any insurance money is clawed back. */
function caseArrest(c: Character, idx: number, evidence: number): LifeEvent {
  const cs = cases(c)[idx];
  if (cs?.payout) {
    c.money -= Math.min(Math.max(0, c.money), cs.payout);
    c.yearLog.push(`The insurer wants every cent back, and the courts agree.`);
  }
  cases(c).splice(idx, 1);
  exposeKiller(c);
  return arrest(c, MURDER_CRIME, { evidence: evidence / 200 });
}

/** The family and friends of someone who's been exposed as a killer. */
export function exposeKiller(c: Character): void {
  for (const r of c.relationships) {
    if (!r.alive) continue;
    const kin = r.type === "mother" || r.type === "father" || r.type === "sibling" || r.type === "partner" || r.type === "child";
    r.level = clamp(r.level - (kin ? 35 : 25));
  }
  c.yearLog.push("Everyone you know found out. Some of them have stopped answering.");
}

// ------------------------------------------------------------------ the long tail

registerDecision("mdDetective", (c, _w, d) => {
  const idx = Number(d.data?.idx ?? 0);
  const cs = cases(c)[idx];
  const victim = cs?.name ?? "someone";
  const ev = cs?.evidence ?? 30;
  const fee = Math.round(5000 * li(c));
  const done = (cc: Character) => finishDecision(cc, d.id);
  const arrestMe = (cc: Character, e: number): LifeEvent => caseArrest(cc, idx, e);
  const choices: EventChoice[] = [
    { label: "Lawyer up and say nothing", sublabel: `$${fee.toLocaleString()}`, disabled: c.money < fee, effect: (cc) => { done(cc); cc.money -= fee; if (random() < clamp(0.12 + ev / 400, 0.05, 0.4)) return arrestMe(cc, ev); if (cs) cs.evidence = clamp100(cs.evidence - 8); }, resultText: () => `You said four words, over and over: "I'd like my lawyer." They left, and the folder stayed open on someone's desk.` },
    { label: "Answer calmly and stick to your story", effect: (cc) => { done(cc); if (random() < clamp(0.2 + ev / 300 - cc.stats.smarts / 400, 0.08, 0.6)) return arrestMe(cc, ev); if (cs) cs.evidence = clamp100(cs.evidence - 3); }, resultText: () => `They asked the same question six different ways. You gave the same answer six times.` },
    { label: "Run", tone: "danger", effect: (cc) => { done(cc); cases(cc).splice(idx, 1); goFugitive(cc, MURDER_CRIME); }, resultText: () => `You were gone before they'd finished their coffee.` },
    { label: "Confess", tone: "good", effect: (cc) => { done(cc); return caseArrest(cc, idx, 10); }, resultText: () => `It came out in one breath, and you felt, absurdly, lighter.` },
  ];
  return { id: uid("md-detective"), minAge: 0, maxAge: 999, banner: { title: "Two detectives", subtitle: `Asking about ${victim}`, icon: "search" }, text: () => `Two detectives are at the door, polite and unhurried. They're re-opening the case on ${victim}, and they say your name came up. "Just a few questions."`, choices };
});

registerDecision("mdHaunted", (c, _w, d) => {
  const idx = Number(d.data?.idx ?? 0);
  const cs = cases(c)[idx];
  const done = (cc: Character) => finishDecision(cc, d.id);
  return {
    id: uid("md-haunted"), minAge: 0, maxAge: 999, banner: { title: "You can't sleep", icon: "moon" },
    text: () => `${cs?.name ?? "They"} keeps coming back: in the quiet, on the stairs, in a stranger's laugh. Time hasn't done what you hoped it would.`,
    choices: [
      { label: "See a therapist", sublabel: "$150. They can't know.", effect: (cc) => { done(cc); if (cc.money >= 150) cc.money -= 150; cc.stress = clamp((cc.stress ?? 25) - 12); cc.sanity = clamp((cc.sanity ?? 75) + 4); }, resultText: () => `You told the truth sideways, and it still helped to say any of it aloud.` },
      { label: "Confess", tone: "good", effect: (cc) => { done(cc); return caseArrest(cc, idx, 10); }, resultText: () => `You told them everything.` },
      { label: "Drown it out", effect: (cc) => { done(cc); cc.stress = clamp((cc.stress ?? 25) + 6); changeStat(cc, "happiness", -5, "Carrying it alone"); changeStat(cc, "health", -2, "Not sleeping"); }, resultText: () => `It worked until it didn't. Each year it gets a little louder.` },
    ],
  };
});

/** An unsolved killing stays on your mind, and in a file. */
export function murderYear(c: Character, _w: WorldState): void {
  if (hitmanYear(c)) return;
  const list = c.homicide?.cases;
  if (!list?.length || c.inJail) return;
  for (let i = list.length - 1; i >= 0; i--) {
    const k = list[i];
    const years = c.age - k.age;
    if (years > 14) { list.splice(i, 1); c.yearLog.push(`The case on ${k.name} has gone cold, but you'll never forget it.`); continue; }
    if (years >= 1 && years <= 8) { c.stress = clamp((c.stress ?? 25) + 4); changeStat(c, "happiness", -3, "Guilt"); }
    const pending = (c.decisions ?? []).some((q) => q.kind === "mdDetective");
    if (years >= 1 && !pending && random() < clamp(0.05 + k.evidence / 450, 0.04, 0.25)) { queueDecision(c, { kind: "mdDetective", data: { idx: i } }); return; }
    if (years >= 2 && years <= 8 && !(c.decisions ?? []).some((q) => q.kind === "mdHaunted") && random() < 0.16) { queueDecision(c, { kind: "mdHaunted", data: { idx: i } }); return; }
  }
}


// ------------------------------------------------------------------ the hitman, as a person

const HIT_FIRST = ["Marcus", "Ivo", "Dell", "Ray", "Saul", "Tomas", "Wes", "Corin", "Abel", "Lenny"];
const HIT_LAST = ["Voss", "Crane", "Mercer", "Okafor", "Stroud", "Pell", "Rook", "Delacroix", "Hale", "Moreau"];

function hitmanDeal(c: Character, r: Relationship, m: Method, world: WorldState): LifeEvent {
  const h = (c.homicide ??= { kills: 0, cases: [] });
  const existing = h.hitman && !h.hitman.gone ? h.hitman : undefined;
  const hit = existing ?? (h.hitman = { name: `${HIT_FIRST[Math.floor(random() * HIT_FIRST.length)]} ${HIT_LAST[Math.floor(random() * HIT_LAST.length)]}`, skill: 0.72 + random() * 0.2, leverage: 0, jobs: 0, scams: 0 });
  const fee = Math.round(sum(c, 20000) * (existing ? 0.85 : 1));
  const f = first(r);
  const lines = existing
    ? `${hit.name} answers on the second ring. "Same arrangement as last time. You know how this works."`
    : `It takes weeks of careful asking, a favour from a friend of a friend, and a meeting in the back of a parked car. A man who gives his name as ${hit.name} listens to a name, ${f}, and quotes a price without blinking: $${fee.toLocaleString()}. "Nobody gets hurt who isn't on the list," he says. "And nobody forgets who hired them."`;
  return {
    id: uid("hitman-deal"), minAge: 0, maxAge: 999,
    banner: { title: hit.name, subtitle: existing ? `Job number ${hit.jobs + 1}` : "A contact", icon: "call" },
    text: () => lines,
    choices: [
      {
        label: "Pay it all up front", sublabel: `$${fee.toLocaleString()}. The most reliable, if he's honest.`, disabled: c.money < fee, tone: "danger",
        effect: (cc) => {
          cc.money -= fee;
          const scam = random() < (hit.jobs > 0 ? 0.03 : 0.14);
          if (scam) { hit.scams += 1; hit.gone = true; cc.stress = clamp((cc.stress ?? 25) + 10); const l = `The money went, and ${hit.name} stopped answering the number. Nothing happened, and you can hardly go to the police.`; cc.yearLog.push(l); return { id: uid("hitman-scam"), minAge: 0, maxAge: 999, banner: { title: "Gone", icon: "alert" }, text: () => l, choices: [{ label: "Swallow it", effect: () => {}, resultText: () => "You'll know better next time. Or you won't try again." }] }; }
          return carryOut(cc, r, m, world, { p: hit.skill + (hit.jobs > 0 ? 0.04 : 0) });
        },
        resultText: () => "The money changed hands in a paper bag.",
      },
      {
        label: "Half now, half after", sublabel: `$${fee.toLocaleString()} in total. Safer for you.`, disabled: c.money < fee, tone: "danger",
        effect: (cc) => { cc.money -= Math.round(fee / 2); const res = carryOut(cc, r, m, world, { p: hit.skill - 0.03 }); if (!r.alive) cc.money -= Math.min(Math.max(0, cc.money), Math.round(fee / 2)); return res; },
        resultText: () => "He took the envelope and counted it in front of you.",
      },
      { label: "Back out", tone: "good", effect: (cc) => { changeStat(cc, "happiness", 1, "Backing out"); if (!existing) { cc.homicide!.hitman = undefined; } }, resultText: () => `You told him you'd changed your mind. He shrugged. "Most do," he said, but you got the feeling he'd remember you anyway.` },
    ],
  };
}

/** What a hired killer does with what he knows about you. */
function hitmanYear(c: Character): boolean {
  const h = c.homicide?.hitman;
  if (!h || h.gone || h.jobs < 1 || c.inJail) return false;
  const q = c.decisions ?? [];
  if (q.some((d) => d.kind === "mdBlackmail" || d.kind === "mdHitmanFlips")) return false;
  if (random() < 0.035) { queueDecision(c, { kind: "mdHitmanFlips" }); return true; }
  if (h.leverage >= 20 && random() < 0.1 + h.leverage / 450) { queueDecision(c, { kind: "mdBlackmail" }); return true; }
  return false;
}

registerDecision("mdBlackmail", (c, _w, d) => {
  const h = c.homicide?.hitman;
  const name = h?.name ?? "A man you hired";
  const demand = sum(c, 6000 * (1 + (h?.jobs ?? 1) * 0.5));
  const bump = sum(c, 15000);
  const done = (cc: Character) => finishDecision(cc, d.id);
  const talks = (cc: Character, ev: number): LifeEvent => { cc.homicide!.hitman!.gone = true; exposeKiller(cc); return arrest(cc, MURDER_CRIME, { evidence: ev }); };
  return {
    id: uid("md-blackmail"), minAge: 0, maxAge: 999, banner: { title: name, subtitle: "He knows what you did", icon: "call" },
    text: () => `${name} is on the phone, friendly in a way that frightens you. "Money's tight. I thought of you. I'd hate to have to remember some things out loud." He's asking for $${demand.toLocaleString()}, and you both know it won't be the last time.`,
    choices: [
      { label: "Pay him", sublabel: `$${demand.toLocaleString()}`, disabled: c.money < demand, effect: (cc) => { done(cc); cc.money -= demand; if (cc.homicide?.hitman) cc.homicide.hitman.leverage = Math.max(0, cc.homicide.hitman.leverage - 4); cc.stress = clamp((cc.stress ?? 25) + 6); }, resultText: () => `You paid. He thanked you, warmly. You can already feel the next call coming.` },
      { label: "Refuse", tone: "danger", effect: (cc) => { done(cc); const ev = (cc.homicide?.hitman?.leverage ?? 20) / 150; if (random() < clamp(0.1 + (cc.homicide?.hitman?.leverage ?? 20) / 250, 0.1, 0.6)) return talks(cc, 0.3 + ev); if (cc.homicide?.hitman) cc.homicide.hitman.leverage += 5; }, resultText: () => `You told him no and hung up, and then you sat in the dark for a long time.` },
      { label: "Threaten him back", tone: "danger", effect: (cc) => { done(cc); if (random() < 0.35 + (cc.stats.health - 50) / 200) { if (cc.homicide?.hitman) cc.homicide.hitman.leverage = Math.max(0, cc.homicide.hitman.leverage - 25); return; } return talks(cc, 0.4); }, resultText: () => `You said things you didn't know you could say, in a voice you didn't recognise.` },
      { label: "Have him dealt with", sublabel: `$${bump.toLocaleString()}. Through someone else.`, disabled: c.money < bump, tone: "danger", effect: (cc) => { done(cc); cc.money -= bump; if (random() < 0.7) { const hm = cc.homicide!; if (hm.hitman) hm.hitman.gone = true; hm.kills += 1; hm.cases.push({ name: name, age: cc.age, evidence: 30, method: "hitman", rel: "contact" }); cc.stress = clamp((cc.stress ?? 25) + 10); changeStat(cc, "happiness", -6, "Another one"); return; } return talks(cc, 0.45); }, resultText: () => `You made a call you swore you never would. The line went quiet, and then a voice said it would be taken care of.` },
    ],
  };
});

registerDecision("mdHitmanFlips", (c, _w, d) => {
  const h = c.homicide?.hitman;
  const name = h?.name ?? "A man you hired";
  const fee = Math.round(8000 * li(c));
  const done = (cc: Character) => finishDecision(cc, d.id);
  const caught = (cc: Character): LifeEvent => { exposeKiller(cc); return arrest(cc, MURDER_CRIME, { evidence: 0.55 }); };
  const out = (cc: Character) => { if (cc.homicide?.hitman) cc.homicide.hitman.gone = true; };
  return {
    id: uid("md-flips"), minAge: 0, maxAge: 999, banner: { title: "It's on the news", subtitle: name, icon: "newspaper" },
    text: () => `${name} has been arrested for something else entirely, and the news says he's "cooperating". You don't need it explained: he's offering them a name, and you know whose.`,
    choices: [
      { label: "Get the best lawyer you can", sublabel: `$${fee.toLocaleString()}`, disabled: c.money < fee, effect: (cc) => { done(cc); cc.money -= fee; out(cc); if (random() < 0.28) return caught(cc); }, resultText: () => `The lawyer said a lot of words about "uncorroborated testimony". You held on to them like a rail.` },
      { label: "Sit tight", effect: (cc) => { done(cc); out(cc); if (random() < 0.5) return caught(cc); }, resultText: () => `You did nothing, which took everything you had.` },
      { label: "Run", tone: "danger", effect: (cc) => { done(cc); out(cc); goFugitive(cc, MURDER_CRIME); }, resultText: () => `You left a lit stove and a full fridge, and didn't look back.` },
      { label: "Confess first", tone: "good", effect: (cc) => { done(cc); out(cc); exposeKiller(cc); return arrest(cc, MURDER_CRIME, { evidence: 0.2 }); }, resultText: () => `If it was going to come out, it would come out from you.` },
    ],
  };
});
