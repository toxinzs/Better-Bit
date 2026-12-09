import { Character, CrewMember, CrewRole, EventChoice, LifeEvent, WorldState } from "../types";
import { CrimeDef } from "../data/crimes";
import { registerDecision, queueDecision, finishDecision } from "./decisionQueue";
import { changeStat } from "./stats";
import { clamp, randomInt } from "./util";
import { livingIndex } from "./where";
import { money } from "./personMemory";
import { remember } from "./memory";
import { randomFirstName, randomLastName } from "../data/names";
import { buildArrestEvent } from "./crime";
import { ug, addHeat, addRep, isLayingLow } from "./ugState";
import { SCORE_CRIME, legitIncome } from "./underworld";

// A crew, and the big jobs you pull with it (v2.23). People are the risk: every one of them
// has a cut they think they've earned, a limit, and a lawyer's number they'll call if it comes to it.

const li = (c: Character) => livingIndex(c.originRegion);
const eventFor = (id: string, text: string, choices: EventChoice[]): LifeEvent => ({ id, minAge: 0, maxAge: 999, who: "", logText: () => "", text: () => text, choices });
const first = (n: string) => n.split(" ")[0];
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
const uid = () => "cm" + Math.random().toString(36).slice(2, 9);

export const ROLE_LABEL: Record<CrewRole, string> = { driver: "Driver", lookout: "Lookout", muscle: "Muscle", hacker: "Hacker", fixer: "Fixer" };
export const ROLE_BLURB: Record<CrewRole, string> = {
  driver: "Gets you there and gets you out.",
  lookout: "Sees it coming. Helps with small jobs too.",
  muscle: "Makes the room do what you say.",
  hacker: "Opens the things that are meant to stay shut.",
  fixer: "Knows who to pay, and how much.",
};
const ROLES: CrewRole[] = ["driver", "lookout", "muscle", "hacker", "fixer"];

// ------------------------------------------------------------------ the crew itself

export const crewLimit = (c: Character) => 2 + Math.floor((c.under?.rep ?? 0) / 25);
export const activeCrew = (c: Character) => (c.under?.crew ?? []).filter((m) => !m.jailed);

function makeCandidate(c: Character): CrewMember {
  const u = ug(c);
  const gender = Math.random() < 0.7 ? "male" : "female";
  const skill = clamp(randomInt(25, 70) + Math.round(u.rep / 8), 20, 95);
  return { id: uid(), name: `${randomFirstName(gender, c.originRegion)} ${randomLastName(c.originRegion)}`, role: pick(ROLES), skill, loyalty: randomInt(40, 75), cut: randomInt(10, 24), since: c.age };
}

// Who's looking for work this year. Stays the same until the year changes.
export function recruitPool(c: Character): CrewMember[] {
  const u = ug(c);
  if (u.pool && u.pool.age === c.age) return u.pool.people;
  const people: CrewMember[] = [];
  const n = 3 + (u.rep >= 30 ? 1 : 0);
  for (let i = 0; i < n; i++) people.push(makeCandidate(c));
  const friends = c.relationships.filter((r) => r.alive && (r.type === "friend" || r.type === "sibling") && r.level >= 40 && c.age - (r.bornOffset ?? 0) >= 18 && !u.crew.some((m) => m.relId === r.id)).slice(0, 2);
  for (const f of friends) people.push({ id: uid(), name: f.name, role: pick(ROLES), skill: randomInt(25, 60), loyalty: clamp(f.level + 10), cut: randomInt(10, 18), since: c.age, relId: f.id, note: "Someone you already know" });
  u.pool = { age: c.age, people };
  return people;
}

export function recruit(c: Character, id: string): { ok: boolean; msg: string } {
  const u = ug(c);
  if (c.inJail) return { ok: false, msg: "Not from in here." };
  if (u.informant) return { ok: false, msg: "Nobody who's heard what you did will work with you." };
  if (u.crew.length >= crewLimit(c)) return { ok: false, msg: `Your name only carries a crew of ${crewLimit(c)} for now.` };
  const m = recruitPool(c).find((x) => x.id === id);
  if (!m) return { ok: false, msg: "They've moved on." };
  u.crew.push(m);
  u.pool = { age: c.age, people: (u.pool?.people ?? []).filter((x) => x.id !== id) };
  c.yearLog.push(`${m.name} is in. ${ROLE_LABEL[m.role]}, ${m.cut}% of whatever you pull together.`);
  return { ok: true, msg: `${first(m.name)} joined.` };
}

export function dismiss(c: Character, id: string): { ok: boolean; msg: string } {
  const u = ug(c);
  const m = u.crew.find((x) => x.id === id);
  if (!m) return { ok: false, msg: "Not in your crew." };
  u.crew = u.crew.filter((x) => x.id !== id);
  if (m.loyalty < 45 && Math.random() < 0.3) { addHeat(c, 6); c.yearLog.push(`You let ${first(m.name)} go. They didn't take it quietly, and the police are suddenly very interested in a tip.`); }
  else c.yearLog.push(`You let ${first(m.name)} go. They shook your hand, which means nothing and everything.`);
  return { ok: true, msg: "Let go." };
}

export function setCut(c: Character, id: string, delta: number): void {
  const m = ug(c).crew.find((x) => x.id === id);
  if (!m) return;
  const next = clamp(m.cut + delta, 5, 35);
  m.loyalty = clamp(m.loyalty + (delta > 0 ? 3 : -4));
  m.cut = next;
}

// ------------------------------------------------------------------ big scores

export type ScoreDef = {
  key: string; label: string; blurb: string; need: number; requires?: CrewRole;
  pay: [number, number]; heat: number; difficulty: number; rep: number;
  sentence: [number, number]; bail: number; arrest: string; scene: string;
};

export const SCORES: ScoreDef[] = [
  { key: "warehouse", label: "Warehouse hit", blurb: "A distribution yard with a thin night shift.", need: 1, pay: [6_000, 20_000], heat: 12, difficulty: 0.42, rep: 0, sentence: [1, 4], bail: 6_000, arrest: "burgle a warehouse", scene: "the back of the yard" },
  { key: "jewellery", label: "Jewellery store", blurb: "Display cases, a back office and a safe nobody changed.", need: 2, pay: [20_000, 60_000], heat: 18, difficulty: 0.5, rep: 15, sentence: [3, 8], bail: 15_000, arrest: "rob a jewellery store", scene: "the shop floor" },
  { key: "armored", label: "Armoured truck", blurb: "Three stops, one route, a driver who talks too much.", need: 3, requires: "muscle", pay: [70_000, 200_000], heat: 26, difficulty: 0.6, rep: 30, sentence: [8, 16], bail: 40_000, arrest: "rob an armoured truck", scene: "the loading bay" },
  { key: "vault", label: "The vault", blurb: "A casino cage after closing. Months of planning for ninety minutes.", need: 4, requires: "hacker", pay: [250_000, 900_000], heat: 38, difficulty: 0.72, rep: 50, sentence: [12, 25], bail: 100_000, arrest: "rob a casino vault", scene: "the cage" },
];
export const scoreDef = (k: string) => SCORES.find((s) => s.key === k);

export function scoreBlock(c: Character, def: ScoreDef): string | null {
  const u = c.under;
  if (!u) return "You need a name and a crew first.";
  if (c.inJail) return "Not from in here.";
  if (c.age < 18) return "You're too young for this.";
  if (u.fugitive) return "You're on the run. Nobody takes you on a job.";
  if (isLayingLow(c)) return "You're lying low.";
  if (u.jobAge === c.age) return "You've already done one this year.";
  if (u.rep < def.rep) return `Not enough name yet (street rep ${def.rep}+).`;
  const team = activeCrew(c);
  if (team.length < def.need) return `You need a crew of ${def.need}.`;
  if (def.requires && !team.some((m) => m.role === def.requires)) return `You need a ${ROLE_LABEL[def.requires].toLowerCase()}.`;
  return null;
}

export function teamFor(c: Character, def: ScoreDef): CrewMember[] {
  const sorted = [...activeCrew(c)].sort((a, b) => b.skill - a.skill);
  const team: CrewMember[] = [];
  if (def.requires) { const r = sorted.find((m) => m.role === def.requires); if (r) team.push(r); }
  for (const m of sorted) { if (team.length >= def.need) break; if (!team.includes(m)) team.push(m); }
  return team;
}

export function scoreOdds(c: Character, def: ScoreDef, team: CrewMember[], mod = 0): number {
  const u = ug(c);
  const skill = team.length ? team.reduce((a, m) => a + m.skill, 0) / team.length / 100 : 0.4;
  return clamp(0.88 - def.difficulty + (skill - 0.5) * 0.5 + (c.stats.smarts - 50) / 300 - u.heat / 300 + mod, 0.1, 0.93);
}

type Approach = { key: string; label: string; sublabel: string; mod: number; pay: number; heat: number; harm: number };
const APPROACHES: Approach[] = [
  { key: "quiet", label: "Slow and quiet", sublabel: "Safer. Smaller payoff, less heat.", mod: 0.08, pay: 0.8, heat: 0.7, harm: 0 },
  { key: "clean", label: "Quick and clean", sublabel: "The plan as drawn.", mod: 0, pay: 1, heat: 1, harm: 1 },
  { key: "hard", label: "Hit it hard", sublabel: "Bigger payoff. Someone might get hurt.", mod: -0.12, pay: 1.35, heat: 1.5, harm: 3 },
];

type Complication = { text: (scene: string) => string; options: { label: string; sublabel: string; mod: number; pay?: number; harm?: number; needs?: CrewRole; abort?: boolean }[] };
const COMPLICATIONS: Complication[] = [
  { text: (s) => `Halfway through, an alarm nobody told you about starts to climb in ${s}.`, options: [
    { label: "Push through", sublabel: "Faster than the response time. Probably.", mod: -0.1 },
    { label: "Grab what you can and go", sublabel: "Half the haul, much better odds", mod: 0.12, pay: 0.5 },
    { label: "Have your tech kill it", sublabel: "Needs a hacker or fixer", mod: 0.12, needs: "hacker" },
  ] },
  { text: () => `The man who was supposed to be on the inside isn't where he said he'd be. The door isn't unlocked.`, options: [
    { label: "Improvise", sublabel: "Go in the other way", mod: -0.06 },
    { label: "Lean on a guard", sublabel: "Faster. Someone gets hurt.", mod: 0.05, harm: 2 },
    { label: "Pull out", sublabel: "Walk away with nothing", mod: 0, pay: 0, abort: true },
  ] },
  { text: () => `A guard comes back early, coffee in hand, and sees the door.`, options: [
    { label: "Take him down", sublabel: "Fast and loud", mod: 0.05, harm: 3 },
    { label: "Hide and wait", sublabel: "Hope he goes away", mod: -0.08 },
    { label: "Talk your way past", sublabel: "Needs a fixer", mod: 0.12, needs: "fixer" },
  ] },
  { text: () => `Another crew turns up with the same idea, the same night, and a worse attitude.`, options: [
    { label: "Split it with them", sublabel: "Smaller pay, better odds", mod: 0.1, pay: 0.6 },
    { label: "Bluff them out of it", sublabel: "Lean on your name", mod: 0.02 },
    { label: "Back off", sublabel: "Walk away, no pay, no heat", mod: 0, pay: 0, abort: true },
  ] },
];

export function startScore(c: Character, _w: WorldState, key: string): LifeEvent | null {
  const def = scoreDef(key);
  if (!def) return null;
  const block = scoreBlock(c, def);
  if (block) { c.yearLog.push(block); return null; }
  const u = ug(c);
  const team = teamFor(c, def);
  u.jobAge = c.age;
  const crimeDef: CrimeDef = { ...SCORE_CRIME, label: def.arrest, sentenceMinYears: def.sentence[0], sentenceMaxYears: def.sentence[1], bailAmount: def.bail };
  const names = team.map((m) => first(m.name)).join(", ");

  const resolve = (cc: Character, ap: Approach, mod: number, payMult: number, extraHarm: number, abort: boolean): LifeEvent | void => {
    const uu = ug(cc);
    if (abort) {
      addHeat(cc, Math.round(def.heat * 0.3));
      cc.yearLog.push(`You called it off. ${names} weren't happy, but nobody was in handcuffs.`);
      for (const m of team) { const x = uu.crew.find((y) => y.id === m.id); if (x) x.loyalty = clamp(x.loyalty - 5); }
      return;
    }
    const p = scoreOdds(cc, def, team, ap.mod + mod);
    const roll = Math.random();
    const harm = Math.max(ap.harm, extraHarm);
    if (roll < p) {
      const gross = Math.round(randomInt(def.pay[0], def.pay[1]) * li(cc) * ap.pay * payMult);
      const cuts = team.reduce((a, m) => a + m.cut, 0) / 100;
      const share = Math.round(gross * Math.max(0.3, 1 - cuts));
      cc.money += share;
      uu.dirty += share; uu.haul += share; uu.scores += 1;
      addHeat(cc, Math.round(def.heat * ap.heat));
      addRep(cc, 8);
      uu.lastCrime = "score"; uu.lastCrimeAge = cc.age; uu.cleanSince = undefined;
      for (const m of team) { const x = uu.crew.find((y) => y.id === m.id); if (x) x.loyalty = clamp(x.loyalty + 4); }
      if (harm >= 2) uu.guilt = clamp(uu.guilt + harm * 5 + ((cc.personality?.a ?? 50) - 50) / 10, 0, 100);
      let line = `You pulled it off: ${def.label.toLowerCase()}. The take was ${money(gross)}; after the crew's cut you kept ${money(share)}.`;
      // a hard job can cost someone
      if (ap.key === "hard" && Math.random() < 0.1 && team.length > 0) {
        const lost = team[Math.floor(Math.random() * team.length)];
        uu.crew = uu.crew.filter((y) => y.id !== lost.id);
        for (const m of uu.crew) m.loyalty = clamp(m.loyalty - 12);
        uu.guilt = clamp(uu.guilt + 18, 0, 100);
        remember(cc, "crew_died", `${lost.name} didn't come back from the job.`, "Trouble");
        line += ` ${first(lost.name)} didn't make it out. Nobody talks about it in the car.`;
      }
      cc.yearLog.push(line);
      remember(cc, `score_${def.key}`, `Pulled off a ${def.label.toLowerCase()} and took ${money(share)}.`, "Money");
      return;
    }
    if (roll < p + 0.18) {
      const gross = Math.round(randomInt(def.pay[0], def.pay[1]) * li(cc) * ap.pay * 0.3);
      const share = Math.round(gross * 0.6);
      cc.money += share; uu.dirty += share; uu.haul += share;
      addHeat(cc, def.heat);
      uu.lastCrime = "score"; uu.lastCrimeAge = cc.age;
      cc.yearLog.push(`It went badly. You got out with ${money(share)} and a story you'll tell differently each time. The police have a description.`);
      return;
    }
    addHeat(cc, def.heat);
    uu.lastCrime = "score"; uu.lastCrimeAge = cc.age;
    cc.yearLog.push(`It all went wrong at ${def.scene}. They were waiting.`);
    return buildArrestEvent(crimeDef, cc, { accomplices: team, evidence: 0.08 + (harm >= 3 ? 0.1 : 0) });
  };

  const comp = Math.random() < 0.6 ? pick(COMPLICATIONS) : null;
  const planChoices: EventChoice[] = APPROACHES.map((ap) => ({
    label: ap.label, sublabel: `${ap.sublabel} (about ${Math.round(scoreOdds(c, def, team, ap.mod) * 100)}%)`,
    tone: ap.key === "hard" ? ("danger" as const) : undefined,
    effect: (cc: Character) => {
      if (!comp) return resolve(cc, ap, 0, 1, 0, false);
      const opts = comp.options.map((o) => ({
        label: o.label, sublabel: o.needs ? `${o.sublabel}${team.some((m) => m.role === o.needs || (o.needs === "hacker" && m.role === "fixer")) ? "" : " (nobody on the team can)"}` : o.sublabel,
        disabled: !!o.needs && !team.some((m) => m.role === o.needs || (o.needs === "hacker" && m.role === "fixer")),
        effect: (c2: Character) => resolve(c2, ap, o.mod, o.pay ?? 1, o.harm ?? 0, !!o.abort),
        resultText: () => (o.abort ? "You walked away." : "It's done, one way or another."),
      }));
      return eventFor(`scorecomp-${def.key}-${Date.now()}`, comp.text(def.scene), opts);
    },
    resultText: () => (comp ? "You went in." : "It's over, one way or another."),
  }));
  return eventFor(`scoreplan-${def.key}-${Date.now()}`, `The ${def.label.toLowerCase()}. ${def.blurb} ${names ? `With you: ${names}.` : ""} How do you want to do it?`, planChoices);
}

// ------------------------------------------------------------------ the yearly tick

export function tickCrew(c: Character, _world: WorldState): void {
  const u = c.under;
  if (!u) return;
  for (const m of u.crew) {
    if (m.jailed) { m.jailed -= 1; if (m.jailed <= 0) { m.jailed = undefined; m.loyalty = clamp(m.loyalty + (m.loyalty >= 50 ? 6 : -12)); c.yearLog.push(`${first(m.name)} is out. They're asking if you looked after their family.`); } continue; }
    m.loyalty = clamp(m.loyalty + (m.cut >= 18 ? 2 : -1) - (u.heat >= 60 ? 2 : 0));
  }
  if (u.syndicate) {
    const tribute = Math.round(Math.max(1500, u.rep * 80) * li(c));
    c.money -= tribute;
    u.syndicate.standing = clamp(u.syndicate.standing + 3, -50, 100);
    c.yearLog.push(`${u.syndicate.name} took ${money(tribute)} in dues.`);
  }
  if (c.inJail || (c.decisions ?? []).length > 0 || u.eventAge === c.age) return;

  // someone owes you a conversation
  const unhappy = u.crew.find((m) => !m.jailed && m.loyalty < 45);
  if (unhappy && Math.random() < 0.3) { u.eventAge = c.age; queueDecision(c, { kind: "ugCut", data: { id: unhappy.id } }); return; }
  const shaky = u.crew.find((m) => !m.jailed && m.loyalty < 30 && u.heat >= 35);
  if (shaky && Math.random() < 0.4) { u.eventAge = c.age; queueDecision(c, { kind: "ugBetray", data: { id: shaky.id } }); return; }
  const caught = u.crew.find((m) => !m.jailed && Math.random() < (u.heat >= 40 ? 0.05 : 0.015));
  if (caught && !u.fugitive) { u.eventAge = c.age; queueDecision(c, { kind: "ugTrouble", data: { id: caught.id } }); return; }
  if (u.syndicate && Math.random() < 0.28) { u.eventAge = c.age; queueDecision(c, { kind: "ugOrder" }); return; }
  if (!u.syndicate && !u.informant && u.rep >= 40 && c.age >= 21 && Math.random() < 0.12) { u.eventAge = c.age; queueDecision(c, { kind: "ugOffer" }); return; }
  if (u.informant && u.snitchedAge != null && c.age - u.snitchedAge >= 1 && c.age - u.snitchedAge <= 6 && Math.random() < 0.15) { u.eventAge = c.age; queueDecision(c, { kind: "ugRetaliate" }); }
}

// ------------------------------------------------------------------ decisions

const memberOf = (c: Character, d: { data?: Record<string, unknown> }) => ug(c).crew.find((m) => m.id === (d.data?.id as string));

registerDecision("ugCut", (c, _w, d) => {
  const m = memberOf(c, d);
  if (!m) return null;
  const n = first(m.name);
  let result = "";
  const done = (cc: Character) => finishDecision(cc, d.id);
  const x = (cc: Character) => ug(cc).crew.find((y) => y.id === m.id);
  return eventFor(`ugcut-${d.id}`, `${n} catches you after a job and doesn't make small talk. "I'm taking more risk than you think. The split doesn't match the risk."`, [
    {
      label: `Raise their cut to ${m.cut + 5}%`, sublabel: "Cost: your share, forever",
      effect: (cc) => { const y = x(cc); if (y) { y.cut = clamp(y.cut + 5, 5, 35); y.loyalty = clamp(y.loyalty + 20); } result = `${n} nodded once. They did the next job like it was their own.`; done(cc); },
      resultText: () => result, tone: "good",
    },
    {
      label: "Give them a bonus", sublabel: `${money(1500 * li(c))} now`, disabled: c.money < 1500 * li(c),
      effect: (cc) => { cc.money -= Math.round(1500 * li(cc)); const y = x(cc); if (y) y.loyalty = clamp(y.loyalty + 12); result = `${n} counted it twice, which was the apology you were hoping for.`; done(cc); },
      resultText: () => result,
    },
    {
      label: "Say no", sublabel: "You built this. They can leave.", tone: "danger",
      effect: (cc) => { const y = x(cc); if (y) y.loyalty = clamp(y.loyalty - 18); result = `"Okay," ${n} said, in the voice of someone writing something down.`; done(cc); },
      resultText: () => result,
    },
  ]);
});

registerDecision("ugBetray", (c, _w, d) => {
  const m = memberOf(c, d);
  if (!m) return null;
  const n = first(m.name);
  let result = "";
  const done = (cc: Character) => finishDecision(cc, d.id);
  return eventFor(`ugbetray-${d.id}`, `A friend on the inside tells you ${n} has been seen going into a police station, twice, and coming out smiling. With the heat on you, it isn't hard to guess what that means.`, [
    {
      label: "Pay them to stay quiet", sublabel: `${money(5000 * li(c))}. And hope.`, disabled: c.money < 5000 * li(c),
      effect: (cc) => { cc.money -= Math.round(5000 * li(cc)); const y = ug(cc).crew.find((z) => z.id === m.id); if (y) y.loyalty = clamp(y.loyalty + 20); result = `${n} took the envelope and said it was a misunderstanding. You didn't ask whose.`; done(cc); },
      resultText: () => result,
    },
    {
      label: "Cut them loose before they act", sublabel: "Lose a person, maybe keep your freedom",
      effect: (cc) => { ug(cc).crew = ug(cc).crew.filter((z) => z.id !== m.id); addHeat(cc, Math.random() < 0.5 ? 10 : 0); result = `You changed every number you owned and told the others ${n} was gone. They asked why. You told them part of it.`; done(cc); },
      resultText: () => result,
    },
    {
      label: "Confront them", sublabel: "Look them in the eye", tone: "danger",
      effect: (cc) => {
        if (Math.random() < 0.5) { ug(cc).crew = ug(cc).crew.filter((z) => z.id !== m.id); addRep(cc, 5); result = `${n} didn't deny it. You weren't proud of what happened next, or what it said about you.`; }
        else { addHeat(cc, 18); ug(cc).crew = ug(cc).crew.filter((z) => z.id !== m.id); result = `${n} was already gone. By evening there was a van across the road, and no sign of anyone in it.`; }
        done(cc);
      },
      resultText: () => result,
    },
  ]);
});

registerDecision("ugTrouble", (c, _w, d) => {
  const m = memberOf(c, d);
  if (!m) return null;
  const n = first(m.name);
  const bail = Math.round(4000 * li(c));
  let result = "";
  const done = (cc: Character) => finishDecision(cc, d.id);
  return eventFor(`ugtrouble-${d.id}`, `${n} was picked up on something small. They phone you from the station, voice low. "I haven't said a word. I need a lawyer and I need to get out."`, [
    {
      label: `Post their bail (${money(bail)})`, sublabel: "You look after your own", disabled: c.money < bail,
      effect: (cc) => { cc.money -= bail; const y = ug(cc).crew.find((z) => z.id === m.id); if (y) y.loyalty = clamp(y.loyalty + 25); result = `${n} walked out and hugged you, which they'd never done before.`; done(cc); },
      resultText: () => result, tone: "good",
    },
    {
      label: "Leave them to it", sublabel: "They'll keep their mouth shut. Probably.",
      effect: (cc) => { const y = ug(cc).crew.find((z) => z.id === m.id); if (y) { y.jailed = randomInt(1, 2); y.loyalty = clamp(y.loyalty - 15); } if (Math.random() < 0.2) { addHeat(cc, 14); result = `${n} took the time. Then somebody mentioned a name in an interview room, and it wasn't theirs.`; } else result = `${n} took a year inside without a word. They'll remember who didn't call.`; done(cc); },
      resultText: () => result,
    },
  ]);
});

registerDecision("ugOffer", (c, _w, d) => {
  const names = ["The Ferrante family", "The Harbour Collective", "The Cold Street Crew", "The Dos Rios outfit"];
  const name = pick(names);
  let result = "";
  const done = (cc: Character) => finishDecision(cc, d.id);
  return eventFor(`ugoffer-${d.id}`, `A man in a good coat has been drinking at the same bar as you for three weeks. Tonight he sits down. "${name} have been watching how you work. We think you could do better under a bigger roof."`, [
    {
      label: "Join them", sublabel: "Protection and steady work. Dues, and no real way out.", tone: "danger",
      effect: (cc) => { ug(cc).syndicate = { name, since: cc.age, standing: 20 }; addRep(cc, 12); result = `You shook hands. The door at the back of the bar opened onto a room you'll know better than you want to.`; remember(cc, "joined_syndicate", `You joined ${name}.`, "Trouble", { unique: true }); done(cc); },
      resultText: () => result,
    },
    {
      label: "Decline politely", sublabel: "Stay independent",
      effect: (cc) => { addRep(cc, -3); result = "He smiled like it didn't matter either way. You'll notice that smile the next time something goes wrong."; done(cc); },
      resultText: () => result, tone: "good",
    },
  ]);
});

registerDecision("ugOrder", (c, _w, d) => {
  const u = ug(c);
  if (!u.syndicate) return null;
  const org = u.syndicate.name;
  const pay = Math.round(randomInt(4000, 14000) * li(c));
  let result = "";
  const done = (cc: Character) => finishDecision(cc, d.id);
  return eventFor(`ugorder-${d.id}`, `A message from ${org}. A job, a time and an address, and a line at the end: "This is the sort of thing we remember you for."`, [
    {
      label: "Do it", sublabel: `${money(pay)}, more heat, and it keeps the peace`, tone: "danger",
      effect: (cc) => {
        const uu = ug(cc);
        cc.money += pay; uu.dirty += pay; uu.haul += pay; addHeat(cc, 12); addRep(cc, 4); uu.guilt = clamp(uu.guilt + 8, 0, 100);
        if (uu.syndicate) uu.syndicate.standing = clamp(uu.syndicate.standing + 12, -50, 100);
        if (Math.random() < 0.15) { result = "It went wrong at the last minute."; done(cc); return buildArrestEvent(SCORE_CRIME, cc, { evidence: 0.1 }); }
        result = `You were in and out in eleven minutes. ${money(pay)} was in an envelope the next morning, with a note that just said "good."`; done(cc);
      },
      resultText: () => result,
    },
    {
      label: "Refuse", sublabel: "They won't forget it", tone: "danger",
      effect: (cc) => {
        const uu = ug(cc);
        if (uu.syndicate) uu.syndicate.standing = clamp(uu.syndicate.standing - 25, -50, 100);
        if ((uu.syndicate?.standing ?? 0) < -10) { changeStat(cc, "health", -25, "Beaten up"); uu.syndicate = undefined; addRep(cc, -15); result = `You were out of the organisation by morning, and the way you left it will be a while healing.`; }
        else result = `Nobody said anything. The next invitation was colder.`;
        done(cc);
      },
      resultText: () => result,
    },
  ]);
});

registerDecision("ugRetaliate", (c, _w, d) => {
  const u = ug(c);
  const pay = Math.round(8000 * li(c));
  let result = "";
  const done = (cc: Character) => finishDecision(cc, d.id);
  return eventFor(`ugretal-${d.id}`, `A car you don't recognise has been outside your home for two nights. Tonight a man gets out, leans on the gate, and says the names of the people you gave up, slowly, one by one.`, [
    {
      label: `Pay for peace (${money(pay)})`, sublabel: "It won't be the last time", disabled: c.money < pay,
      effect: (cc) => { cc.money -= pay; result = "He took the envelope and left. It felt like a down payment on something that never ends."; done(cc); },
      resultText: () => result,
    },
    {
      label: "Run: lie low far away", sublabel: "Leave the life behind",
      effect: (cc) => { ug(cc).lowUntil = cc.age + 3; ug(cc).crew = []; addRep(cc, -10); result = "You moved at night, with two bags. Nobody has your new address, which is both the point and the problem."; done(cc); },
      resultText: () => result,
    },
    {
      label: "Face them", sublabel: "End it one way or the other", tone: "danger",
      effect: (cc) => { if (Math.random() < 0.4) { addRep(cc, 8); result = "You told him exactly what he'd be doing, and where he'd be doing it. He left. For a while."; } else { changeStat(cc, "health", -30, "Beaten badly"); result = "He had friends. It took months to get your face back, and they left a message."; } done(cc); },
      resultText: () => result,
    },
  ]);
});

void legitIncome;
