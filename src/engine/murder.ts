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

export type MurderCase = { name: string; age: number; evidence: number; method: string; rel: string };
const cases = (c: Character): MurderCase[] => (c.homicide ??= { kills: 0, cases: [] }).cases;

const li = (c: Character) => Math.max(0.5, sum(c, 1000) / 1000);
const clamp100 = (n: number) => clamp(Math.round(n));
const relWord = (r: Relationship) => (r.type === "partner" ? "partner" : r.type === "mother" || r.type === "father" ? "parent" : r.type === "sibling" ? "sibling" : r.type === "friend" ? "friend" : "acquaintance");

/** Who it can be done to: an adult you know. Never a child, never anyone under 18. */
export function murderLock(c: Character, r: Relationship): string | null {
  if (r.type === "child" || ageOf(c, r) < 18) return "n/a";
  if (c.age < 18) return "n/a";
  if (c.inJail) return "Not from a cell";
  return null;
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
    text: () => `You have been turning it over for a long time. ${close ? `${name} is someone you know well, and that only makes it harder to look at.` : `${name} is a name you can't stop coming back to.`} Once it's done, nobody can undo it, and almost everything in your life will be measured from that day.`,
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
  { id: "hands", label: "Attack them in a rage", sub: "Fast and loud. Leaves a mess.", p: (c, r) => 0.3 + ((c.stats.health ?? 60) - (r.health ?? 70)) / 200, evidence: 40, noisy: 0.45,
    win: (n) => `It was over in a few awful minutes. Afterwards the room was very quiet, and ${n} didn't move.`, lose: (n) => `${n} fought back harder than you expected and got away, bruised, with a very clear idea of who did it.` },
  { id: "blade", label: "Use a knife", sub: "Quiet. Very hard to explain away.", p: (c) => 0.55 + (c.stats.health - 50) / 300, evidence: 50, noisy: 0.3,
    win: (n) => `It was quicker than you'd feared and far worse than you'd imagined. ${n} slid down the wall without a sound.`, lose: (n) => `It didn't go the way you'd pictured. ${n} got out of the door alive and bleeding, and you were left with what you'd done.` },
  { id: "gun", label: "Use a gun", sub: "Reliable. Costs money. Loud.", need: (c) => (c.money < sum(c, 400) ? `Needs ${"$" + sum(c, 400).toLocaleString()} to get one` : null), pay: (c) => sum(c, 400), p: () => 0.82, evidence: 55, noisy: 0.6,
    win: (n) => `One sound, and then a silence that went on and on. ${n} was gone before you'd finished understanding it.`, lose: (n) => `Your hands shook and it went wide. ${n} was out of the door before you could try again, and the whole street heard.` },
  { id: "poison", label: "Poison them slowly", sub: "Needs patience and a clear head.", need: (c) => (c.stats.smarts < 40 ? "You'd get it wrong (needs Smarts 40)" : null), p: (c) => 0.45 + c.stats.smarts / 250, evidence: 22, noisy: 0.05,
    win: (n) => `It took days, and the doctors called it natural causes for as long as they could. ${n} died in a hospital bed, and you held their hand.`, lose: (n) => `${n} fell ill and recovered. A doctor ran a test you hadn't thought of, and the questions started.` },
  { id: "accident", label: "Stage an accident", sub: "Plan it carefully. Needs brains.", need: (c) => (c.stats.smarts < 55 ? "Too complicated for you (needs Smarts 55)" : null), p: (c) => 0.4 + c.stats.smarts / 250, evidence: 14, noisy: 0.05,
    win: (n) => `It looked exactly like bad luck. The police wrote it up as an accident. ${n}'s funeral was well attended.`, lose: (n) => `${n} walked away from it with a story about a near miss, and a look in their eye that didn't go away.` },
  { id: "hitman", label: "Hire a professional", sub: "Expensive. Leaves a trail with your name on it.", need: (c) => (c.money < sum(c, 20000) ? `Needs ${"$" + sum(c, 20000).toLocaleString()}` : null), pay: (c) => sum(c, 20000), p: () => 0.86, evidence: 24, noisy: 0.1,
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

function carryOut(c: Character, r: Relationship, m: Method, world: WorldState): LifeEvent | void {
  const name = first(r);
  if (m.pay) c.money -= Math.min(c.money, m.pay(c));
  const killed = random() < clamp(m.p(c, r), 0.1, 0.95);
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
    if (reported) return buildArrestEvent(ATTEMPT_CRIME, c, { evidence: 0.1 });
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
      effect: (cc) => buildArrestEvent(MURDER_CRIME, cc, { evidence: 0.15 }),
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
  const ev = clamp100(evidence);
  const caughtNow = random() < clamp((ev - 24) / 160, 0, 0.7);
  c.yearLog.push(narration);
  addHeat(c, 20);
  if (caughtNow) {
    c.yearLog.push(`It didn't hold. Within days the police were at your door.`);
    exposeKiller(c);
    return buildArrestEvent(MURDER_CRIME, c, { evidence: ev / 200 });
  }
  cases(c).push({ name: r.name, age: c.age, evidence: ev, method: m.id, rel: relWord(r) });
  c.yearLog.push(`Nobody came for you. Not that day, not that week. It doesn't feel like escape. It feels like waiting.`);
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
  const arrest = (cc: Character, e: number): LifeEvent => { exposeKiller(cc); cases(cc).splice(idx, 1); return buildArrestEvent(MURDER_CRIME, cc, { evidence: e / 200 }); };
  const choices: EventChoice[] = [
    { label: "Lawyer up and say nothing", sublabel: `$${fee.toLocaleString()}`, disabled: c.money < fee, effect: (cc) => { done(cc); cc.money -= fee; if (random() < clamp(0.12 + ev / 400, 0.05, 0.4)) return arrest(cc, ev); if (cs) cs.evidence = clamp100(cs.evidence - 8); }, resultText: () => `You said four words, over and over: "I'd like my lawyer." They left, and the folder stayed open on someone's desk.` },
    { label: "Answer calmly and stick to your story", effect: (cc) => { done(cc); if (random() < clamp(0.2 + ev / 300 - cc.stats.smarts / 400, 0.08, 0.6)) return arrest(cc, ev); if (cs) cs.evidence = clamp100(cs.evidence - 3); }, resultText: () => `They asked the same question six different ways. You gave the same answer six times.` },
    { label: "Run", tone: "danger", effect: (cc) => { done(cc); cases(cc).splice(idx, 1); goFugitive(cc, MURDER_CRIME); }, resultText: () => `You were gone before they'd finished their coffee.` },
    { label: "Confess", tone: "good", effect: (cc) => { done(cc); cases(cc).splice(idx, 1); exposeKiller(cc); return buildArrestEvent(MURDER_CRIME, cc, { evidence: 0.05 }); }, resultText: () => `It came out in one breath, and you felt, absurdly, lighter.` },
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
      { label: "Confess", tone: "good", effect: (cc) => { done(cc); cases(cc).splice(idx, 1); exposeKiller(cc); return buildArrestEvent(MURDER_CRIME, cc, { evidence: 0.05 }); }, resultText: () => `You told them everything.` },
      { label: "Drown it out", effect: (cc) => { done(cc); cc.stress = clamp((cc.stress ?? 25) + 6); changeStat(cc, "happiness", -5, "Carrying it alone"); changeStat(cc, "health", -2, "Not sleeping"); }, resultText: () => `It worked until it didn't. Each year it gets a little louder.` },
    ],
  };
});

/** An unsolved killing stays on your mind, and in a file. */
export function murderYear(c: Character, _w: WorldState): void {
  const list = c.homicide?.cases;
  if (!list?.length || c.inJail) return;
  for (let i = list.length - 1; i >= 0; i--) {
    const k = list[i];
    const years = c.age - k.age;
    if (years > 14) { list.splice(i, 1); c.yearLog.push(`The case on ${k.name} has gone cold, but you'll never forget it.`); continue; }
    if (years >= 1 && years <= 5) { c.stress = clamp((c.stress ?? 25) + 3); changeStat(c, "happiness", -2, "Guilt"); }
    const pending = (c.decisions ?? []).some((q) => q.kind === "mdDetective");
    if (years >= 1 && !pending && random() < clamp(0.05 + k.evidence / 450, 0.04, 0.25)) { queueDecision(c, { kind: "mdDetective", data: { idx: i } }); return; }
    if (years >= 2 && years <= 8 && !(c.decisions ?? []).some((q) => q.kind === "mdHaunted") && random() < 0.16) { queueDecision(c, { kind: "mdHaunted", data: { idx: i } }); return; }
  }
}
