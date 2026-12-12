import type { Character, EventChoice, LifeEvent, Relationship } from "../types";
import { clamp, randomInt } from "./util";
import { random } from "./rng";
import { changeStat } from "./stats";
import { personaOf } from "./persona";
import { ageOf, uid } from "./people";
import { fillTokens } from "./conversations";
import { livingIndex, inflation } from "./where";
import { tell } from "./personMemory";
import { moment } from "./arcs";
import { loseJob } from "./career";
import { queueDecision, finishDecision, registerDecision } from "./decisionQueue";
import { makeOfficial, startCourtship, baseSpark } from "./dating";
import { divorceFallout, restless } from "./union";

// Being unfaithful, and being cheated on. A night with someone while you're with someone else starts a
// secret (`affair` on the other person). Secrets come out, or you tell; the partner's reaction comes from
// who they are (persona.ts), not a coin flip. Bosses, coworkers and professors carry their own fallout.
// Adults only, always: nothing here applies unless both people are 18+ (casual.ts gates that).

const first = (r: Relationship) => r.name.split(" ")[0];
const rel = (c: Character, id: string) => c.relationships.find((x) => x.id === id);
const scale = (c: Character) => livingIndex(c.originRegion) * inflation(c);
const money = (n: number) => `$${Math.round(n).toLocaleString()}`;

export const mateOf = (c: Character): Relationship | undefined => c.relationships.find((r) => r.type === "partner" && r.alive);
export const isBoss = (r: Relationship): boolean => !!r.boss && r.type === "coworker";
export const isProfessor = (c: Character, r: Relationship): boolean => r.type === "teacher" && r.job === "Professor" && c.educationStage === "college";
export const trustOf = (r: Relationship): number => r.trust ?? 80;

export function secretsOf(c: Character): Relationship[] {
  return c.relationships.filter((r) => r.alive && r.affair && !r.affair.known);
}

// someone you slept with while you were with someone else
export function markAffair(c: Character, r: Relationship): void {
  const a = (r.affair ??= { since: c.age, last: c.age, times: 0 });
  a.times += 1;
  a.last = c.age;
  a.known = false;
}

export const trustWord = (t: number): string => (t >= 80 ? "Full" : t >= 60 ? "Mostly" : t >= 40 ? "Shaken" : t >= 20 ? "Hanging by a thread" : "Almost gone");

// ------------------------------------------------------------------ the affair as something you're living

// an affair you're in right now: still secret, still going
export const activeAffair = (c: Character, r: Relationship): boolean => !!r.alive && !!r.affair?.ongoing && !r.affair.known && !!mateOf(c);

export function startAffair(c: Character, r: Relationship): void {
  const a = (r.affair ??= { since: c.age, last: c.age, times: 1 });
  a.ongoing = true;
  a.paused = false;
  a.known = false;
  a.heat = Math.max(a.heat ?? 0, 55);
  a.risk = a.risk ?? 12;
  a.cover = a.cover ?? 0;
  r.casual = true;
}

export const heatOf = (r: Relationship): number => r.affair?.heat ?? 50;
export const riskOf = (r: Relationship): number => r.affair?.risk ?? 10;

export const heatWord = (h: number): string => (h >= 80 ? "Burning" : h >= 60 ? "Hot" : h >= 40 ? "Warm" : h >= 20 ? "Cooling" : "Nearly out");
export const riskWord = (k: number): string => (k < 20 ? "Nobody suspects" : k < 40 ? "Mostly hidden" : k < 60 ? "People are wondering" : k < 80 ? "Getting reckless" : "On the edge");

// how they feel about you, from how close you are, how hot it's been, and who they are
export function feelOf(r: Relationship): "casual" | "attached" | "in love" {
  const p = personaOf(r);
  const s = r.level * 0.5 + heatOf(r) * 0.3 + (r.affair?.times ?? 1) * 3 + (r.affair?.loved ? 12 : 0) + (p.values.includes("loyalty") || p.values.includes("family") ? 6 : 0) - (p.values.includes("freedom") ? 8 : 0);
  return s < 48 ? "casual" : s < 72 ? "attached" : "in love";
}
export const feelWord = (f: ReturnType<typeof feelOf>): string => (f === "casual" ? "Keeping it light" : f === "attached" ? "Getting attached" : "In love with you");

// ------------------------------------------------------------------ would they?

// how much a person's own character stands in the way of sleeping with someone who's taken (0..0.3)
export function takenResistance(r: Relationship): number {
  const p = personaOf(r);
  let x = 0.08;
  if (p.values.includes("loyalty")) x += 0.14;
  if (p.values.includes("faith")) x += 0.1;
  if (p.values.includes("honesty")) x += 0.06;
  if (p.values.includes("fun") || p.values.includes("freedom")) x -= 0.1;
  if (p.temper === "proud") x += 0.03;
  return clamp(x, 0, 0.3);
}

// ------------------------------------------------------------------ the night after, when you're taken

function secondsOf(c: Character, mate: Relationship): boolean {
  return mate.married === true || c.relationships.some((k) => k.type === "child" && k.alive && k.coParent === mate.id);
}

export function affairMorning(c: Character, r: Relationship, mate: Relationship): LifeEvent {
  const n = first(r);
  const m = first(mate);
  let result = "";
  return {
    id: uid("afmorn"),
    minAge: 0,
    maxAge: 999,
    who: r.id,
    logText: () => "",
    text: () => `Morning. ${n} is quiet, and so are you. Your phone has a message from ${m} on it, something small and ordinary: "Pick up milk?" You read it three times. ${secondsOf(c, mate) ? `${m} trusts you completely, which is the worst part.` : ""}`,
    choices: [
      { label: `Tell ${m} yourself`, sublabel: "Honest, and it will cost you", tone: "good", effect: (cc) => confessTo(cc, rel(cc, mate.id) ?? mate, rel(cc, r.id) ?? r), resultText: () => "" },
      { label: "Keep it secret, and end it here", sublabel: "One night, never again", effect: (cc) => {
        const rr = rel(cc, r.id) ?? r;
        if (rr.affair) rr.affair.ongoing = false;
        rr.level = clamp(rr.level - 4);
        changeStat(cc, "happiness", -4, "Guilt");
        result = `You told ${n} it couldn't happen again, and ${n} said "I know," too quickly. You went home and were very nice to ${m}, and hated yourself a little.`;
      }, resultText: () => result },
      { label: "Keep seeing them", sublabel: "Dangerous", tone: "danger", effect: (cc) => {
        const rr = rel(cc, r.id) ?? r;
        startAffair(cc, rr);
        rr.level = clamp(rr.level + 6);
        result = `You didn't say it was over. ${n} noticed that you didn't. You have a secret now, and it has a schedule. (Open ${n}'s page: there's a whole other set of things you can do now.)`;
      }, resultText: () => result },
    ],
  };
}

// ------------------------------------------------------------------ they find out (or you tell them)

type Response = "owns" | "begs" | "nothing" | "blames" | "denies";

export function forgiveScore(c: Character, mate: Relationship, other: Relationship, how: "caught" | "confessed", response: Response): number {
  const p = personaOf(mate);
  let s = 0;
  if (p.values.includes("loyalty")) s -= 2;
  if (p.values.includes("honesty")) s -= 1;
  if (p.values.includes("faith")) s -= 1;
  if (p.values.includes("family") && secondsOf(c, mate)) s += 1;
  if (p.temper === "generous") s += 2;
  else if (p.temper === "steady") s += 1;
  else if (p.temper === "volatile") s -= 2;
  else if (p.temper === "proud" || p.temper === "guarded") s -= 1;
  else if (p.temper === "anxious") s += 1;
  if (how === "confessed") s += 2;
  if (mate.level >= 70) s += 1;
  if (mate.level < 40) s -= 1;
  if (mate.married) s += 1;
  if (mate.union) { if (mate.union.close >= 65) s += 1; else if (mate.union.close < 35) s -= 1; if (mate.union.sep) s += 1; }
  if (trustOf(mate) < 50) s -= 3; // it isn't the first time
  const a = other.affair;
  if (a && a.times > 2) s -= 1;
  if (a?.ongoing) s -= 1;
  if (response === "owns") s += 1;
  else if (response === "nothing") s += a && a.times > 1 ? -1 : 0;
  else if (response === "blames") s -= 2;
  else if (response === "denies") s += random() < 0.22 ? 5 : -3;
  s += randomInt(-1, 1);
  return s;
}

const FOUND: Record<string, string[]> = {
  friend: ["A mutual friend couldn't keep it in any longer.", "Someone saw the two of you together, and it was obvious to everybody but you.", "A message lit up your phone on the table, and it was not a subtle one."],
  coworker: ["It got round the office, and then it got round to {m}.", "A colleague of yours let it slip at a party, thinking {m} knew.", "{m} walked in on the two of you, and the conversation stopped."],
  classmate: ["Someone in your year posted something, and {m} saw it before you did.", "A mutual friend couldn't keep it in any longer."],
  teacher: ["A classmate mentioned it, assuming {m} knew.", "{m} found the messages."],
  baby: ["The baby, when it came, settled it. {m} did the arithmetic."],
  other: ["{m} found the messages.", "A mutual friend couldn't keep it in any longer."],
};

function howFound(c: Character, mate: Relationship, other: Relationship): string {
  const hasKid = c.relationships.some((k) => k.type === "child" && k.alive && k.coParent === other.id) || c.pregnancy?.otherParentId === other.id;
  const pool = hasKid ? FOUND.baby : FOUND[isBoss(other) ? "coworker" : other.type] ?? FOUND.other;
  return pool[randomInt(0, pool.length - 1)].replace(/\{m\}/g, first(mate));
}

export function endPartnership(c: Character, r: Relationship, angry: boolean): string {
  const m = first(r);
  const married = !!r.married;
  const kids = c.relationships.filter((k) => k.type === "child" && k.alive && k.coParent === r.id && ageOf(c, k) < 18);
  r.type = "ex";
  r.married = false;
  r.engaged = false;
  r.dates = 0;
  r.level = clamp(r.level - (angry ? 40 : 28));
  r.trust = undefined;
  let cost = 0;
  if (married) {
    cost = Math.min(Math.round(c.money * 0.3), Math.round(30000 * scale(c)));
    c.money -= cost;
  }
  if (kids.length > 0) {
    const gentle = ["generous", "steady"].includes(personaOf(r).temper);
    r.coParenting = { mode: gentle || !angry ? "shared" : "money", since: c.age };
  }
  changeStat(c, "happiness", angry ? -14 : -9, married ? "A divorce" : "A breakup");
  const after = divorceFallout(c, r, married);
  if (married) c.yearLog.push(`You and ${m} divorced. It cost you ${money(cost)} and a lot of sleepless nights.`);
  return (married
    ? `You and ${m} divorced. It cost you ${money(cost)}${kids.length ? `, and there are ${kids.length === 1 ? "a child" : "children"} to work out between you` : ""}.`
    : `You and ${m} are over.`) + (after ? ` ${after}` : "");
}

// the knock-on effects of it being known
function fallout(c: Character, other: Relationship): string {
  const n = first(other);
  const parts: string[] = [];
  if (other.affair) { other.affair.known = true; other.affair.ongoing = false; }
  other.level = clamp(other.level - (other.type === "friend" ? 12 : 8));
  if (isBoss(other)) {
    if (c.job) {
      c.job.rapport = clamp((c.job.rapport ?? 50) - 14);
      c.job.perf = clamp((c.job.perf ?? 55) - 6);
    }
    if (random() < 0.15 && c.job) { loseJob(c, "fired"); parts.push(`HR got involved, and you were let go. ${n} kept ${fillTokens("{his}", other)} job, quietly moved to another floor.`); }
    else parts.push(`It went round the whole office. People look at you differently in the lift now, and your boss is "reviewing the team structure."`);
  } else if (other.type === "coworker") {
    if (c.job) c.job.rapport = clamp((c.job.rapport ?? 50) - 9);
    parts.push("Work is awkward. Everybody knows.");
  } else if (other.type === "teacher") {
    c.gpa = Math.max(0, (c.gpa ?? 3) - 0.25);
    c.relationships = c.relationships.filter((x) => x.id !== other.id);
    parts.push(`The university opened an inquiry. ${n} was removed from teaching, and your marks for the course are under review. It's on both of you.`);
  } else if (other.type === "friend" || other.type === "classmate") {
    for (const x of c.relationships.filter((k) => k.alive && (k.type === "friend" || k.type === "classmate") && k.id !== other.id).slice(0, 3)) x.level = clamp(x.level - 3);
    parts.push("Word got round your friends. Some of them are quiet with you now.");
  }
  tell(other, c.age, "affair_out", "It came out that you were seeing each other behind someone's back.", -1);
  return parts.join(" ");
}

export function discoveryEvent(c: Character, mate: Relationship, other: Relationship, how: "caught" | "confessed", onDone?: (cc: Character) => void, clueOverride?: string): LifeEvent {
  const m = first(mate);
  const n = first(other);
  const p = personaOf(mate);
  let result = "";
  const clue = how === "caught" ? clueOverride ?? howFound(c, mate, other) : "";
  const open =
    how === "confessed"
      ? `You sit ${m} down and tell ${fillTokens("{him}", mate)}. All of it. ${m} listens without interrupting, which is somehow worse.`
      : `${clue} ${m} is waiting for you when you get in. ${p.temper === "volatile" ? "There is a plate on the floor." : p.temper === "proud" ? `${m} is perfectly calm, and cold.` : p.temper === "anxious" ? `${m} has been crying, and is trying to stop.` : p.temper === "generous" ? `${m} looks more hurt than angry, which is hard to look at.` : `${m} has put the phone face down on the table.`} "Is it true?"`;
  const resolve = (response: Response, say: string) => (cc: Character): void => {
    const mm = rel(cc, mate.id) ?? mate;
    const oo = rel(cc, other.id) ?? other;
    const score = forgiveScore(cc, mm, oo, how, response);
    const times = oo.affair?.times ?? 1;
    mm.trust = clamp(Math.min(trustOf(mm), 80) - 30 - (how === "caught" ? 8 : 0) - times * 3);
    tell(mm, cc.age, "cheated", `You were unfaithful.${how === "confessed" ? " You told them yourself." : ""}`, -3);
    moment(cc, mm, "cheated", `${first(mm)} found out about ${first(oo)}.`, -3, "Love");
    cc.stress = clamp((cc.stress ?? 25) + 6);
    const tail = fallout(cc, oo);
    if (score >= 3) {
      mm.level = clamp(mm.level - 8);
      mm.trust = Math.max(mm.trust, 55);
      changeStat(cc, "happiness", -4, "Hurting someone you love");
      result = `${say} ${m} was silent for a long time. "${how === "confessed" ? "Thank you for telling me. I don't know yet. But thank you." : "I'm not ready to stop being angry. But I'm not leaving."}" You're still together, and it's a different kind of together now.${tail ? " " + tail : ""}`;
    } else if (score >= 1) {
      mm.level = clamp(mm.level - 16);
      mm.trust = Math.min(mm.trust, 32);
      changeStat(cc, "happiness", -8, "On probation");
      result = `${say} ${m} looked at you like a stranger. "I'm not leaving. Not today. But if there's ever another ${n}, that's it." It's a second chance with a clock on it.${tail ? " " + tail : ""}`;
    } else {
      const end = endPartnership(cc, mm, p.temper === "volatile" || response === "blames");
      result = `${say} ${p.temper === "volatile" ? `${m} stood up so fast the chair went over. "Get out." You got out.` : p.temper === "proud" ? `${m} nodded slowly. "I deserve better than this. And I'm going to go and get it."` : p.temper === "anxious" ? `${m} said "I can't," and then "I can't," and then packed a bag.` : `${m} said "Okay," very quietly, and that was how it ended.`} ${end}${tail ? " " + tail : ""}`;
    }
    onDone?.(cc);
  };
  const choices: EventChoice[] = [
    { label: "Take full responsibility", sublabel: "No excuses", tone: "good", effect: resolve("owns", `"It's true. It was my fault, and nobody else's. I'm so sorry."`), resultText: () => result },
    { label: "Beg them to stay", effect: resolve("begs", `You said you'd do anything, and you meant it.`), resultText: () => result },
    { label: `"It meant nothing"`, sublabel: times1(other), effect: resolve("nothing", `"It meant nothing. It was a mistake, and it's over."`), resultText: () => result },
    { label: `Blame them, and the relationship`, tone: "danger", effect: resolve("blames", `"You haven't been around. You haven't looked at me in months. What did you think would happen?"`), resultText: () => result },
  ];
  if (how === "caught") choices.push({ label: "Deny it", sublabel: "They might believe you", tone: "danger", effect: resolve("denies", `"It's not true. Whoever told you that is lying."`), resultText: () => result });
  return { id: uid("afcaught"), minAge: 0, maxAge: 999, who: mate.id, logText: () => "", text: () => open, choices };
}

const times1 = (r: Relationship): string => ((r.affair?.times ?? 1) > 1 ? "It's more than once, and they know" : "It was only once");

export function confessTo(c: Character, mate: Relationship, other: Relationship): LifeEvent {
  return discoveryEvent(c, mate, other, "confessed");
}

// the "confess" action: the secret you've carried that longest
export function confession(c: Character): LifeEvent | null {
  const mate = mateOf(c);
  const secrets = secretsOf(c);
  if (!mate || secrets.length === 0) return null;
  return discoveryEvent(c, mate, secrets.sort((a, b) => (b.affair!.times) - (a.affair!.times))[0], "confessed");
}

// ------------------------------------------------------------------ the other person won't stay quiet forever

registerDecision("afCaught", (c, _w, d) => {
  const mate = mateOf(c);
  const other = rel(c, String(d.data?.otherId ?? ""));
  if (!mate || !other || !other.affair || other.affair.known) return null;
  const by = d.data?.by === "them" ? `${first(other)} told ${first(mate)}. Not by accident.` : undefined;
  return discoveryEvent(c, mate, other, "caught", (cc) => finishDecision(cc, d.id), by);
});

registerDecision("afPressure", (c, _w, d) => {
  const mate = mateOf(c);
  const other = rel(c, d.relId ?? "");
  if (!mate || !other || !other.affair || !other.affair.ongoing || other.affair.known) return null;
  const n = first(other);
  const m = first(mate);
  const p = personaOf(other);
  let result = "";
  const done = (cc: Character) => finishDecision(cc, d.id);
  const body = isBoss(other)
    ? `${n} stays behind after the meeting. "I can't keep doing this halfway. Either this is something, or it isn't." You can feel what the office is going to look like if it goes wrong.`
    : other.type === "teacher"
      ? `${n} says it carefully, as someone with a lot to lose: "I'm taking a risk every time. I need to know what this is."`
      : p.temper === "volatile" ? `${n} is angry in a quiet, tired way. "I'm done being your secret. Choose."` : `${n} says, gently, "I don't want to be the thing you do on the side. I'd like to be the thing you choose."`;
  return {
    id: uid("afpress"), minAge: 0, maxAge: 999, who: other.id, logText: () => "", text: () => body,
    choices: [
      { label: `Leave ${m} for ${n}`, sublabel: "Everything changes", tone: "danger", effect: (cc) => {
        const mm = rel(cc, mate.id) ?? mate; const oo = rel(cc, other.id) ?? other;
        const end = endPartnership(cc, mm, true);
        if (oo.affair) { oo.affair.known = true; oo.affair.ongoing = false; }
        oo.casual = false;
        startCourtship(cc, oo, oo.type === "coworker" ? "work" : "friend");
        oo.courtship!.spark = clamp(baseSpark(cc, oo) + 14, 8, 95);
        oo.courtship!.dates = 2;
        oo.courtship!.stage = "dating";
        oo.level = clamp(oo.level + 8);
        tell(mm, cc.age, "cheated", "You left them for someone else.", -4);
        result = `You told ${m}. It was the ugliest conversation of your life. ${end} You and ${n} are seeing each other now, in the open, with a lot to answer for.`;
        done(cc);
      }, resultText: () => result },
      { label: `End it with ${n}`, sublabel: "Stay with " + m, effect: (cc) => {
        const oo = rel(cc, other.id) ?? other;
        if (oo.affair) oo.affair.ongoing = false;
        oo.level = clamp(oo.level - 14);
        changeStat(cc, "happiness", -3, "Ending it");
        if (random() < 0.3) { queueDecision(cc, { kind: "afCaught", relId: mate.id, data: { otherId: oo.id } }); result = `${n} took it badly. "Fine." You have a feeling this isn't the last you'll hear of it.`; }
        else result = `${n} nodded, and didn't make a scene. "I knew you'd say that." It's over, and it hurts more than it should.`;
        done(cc);
      }, resultText: () => result },
      { label: "Stall", sublabel: "Say you need time", effect: (cc) => {
        const oo = rel(cc, other.id) ?? other;
        if (random() < 0.35) { queueDecision(cc, { kind: "afCaught", relId: mate.id, data: { otherId: oo.id } }); result = `${n} stopped waiting. Something was said to someone, and you can feel it travelling.`; }
        else { oo.level = clamp(oo.level - 3); result = `"Time," ${n} repeated, flatly. It bought you a few months, and cost you something you can't see yet.`; }
        done(cc);
      }, resultText: () => result },
    ],
  };
});

// ------------------------------------------------------------------ the yearly tick

export function affairTick(c: Character): void {
  const mate = mateOf(c);
  for (const r of c.relationships) {
    const a = r.affair;
    if (!a || !r.alive || a.known) continue;
    if (!mate || !ageOkay(c, mate)) { r.affair = undefined; continue; } // nobody left to hide it from
    if (a.ongoing) {
      changeStat(c, "happiness", -2, "Guilt");
      const paused = !!a.paused;
      a.heat = clamp((a.heat ?? 50) - (paused ? 18 : 8));
      a.risk = clamp((a.risk ?? 10) - (paused ? 24 : 12) - Math.round((a.cover ?? 0) / 4));
      a.cover = clamp((a.cover ?? 0) - 10, 0, 40);
      if (a.paused && c.age - a.last >= 2) { a.ongoing = false; a.paused = false; r.casual = false; c.yearLog.push(`Things with ${first(r)} faded out. Neither of you said it was over; neither of you reached out either.`); continue; }
      r.level = clamp(r.level + (paused ? -2 : 2));
      if (isBoss(r) && c.job) c.job.rapport = clamp((c.job.rapport ?? 50) + 2);
      if (isProfessor(c, r)) c.gpa = Math.min(4, (c.gpa ?? 3) + 0.04);
      const f = feelOf(r);
      const queued = (k: string) => (c.decisions ?? []).some((d) => d.kind === k);
      if (!paused && random() < (f === "in love" ? 0.28 : f === "attached" ? 0.16 : 0.05) + (a.promised ? 0.1 : 0) && !queued("afPressure")) queueDecision(c, { kind: "afPressure", relId: r.id });
      if (!paused && random() < 0.07 + (a.risk ?? 0) / 350 && !queued("afClose")) queueDecision(c, { kind: "afClose", relId: r.id });
      if ((a.risk ?? 0) >= 25 && random() < 0.2 + Math.max(0, (50 - (mate.union?.close ?? 50)) / 250) && !queued("afAsk")) queueDecision(c, { kind: "afAsk", relId: r.id });
    }
    const child = c.relationships.some((k) => k.type === "child" && k.alive && k.coParent === r.id) || c.pregnancy?.otherParentId === r.id;
    const mp = personaOf(mate);
    let p = 0.04 + a.times * 0.02 + (a.ongoing ? 0.06 + (a.risk ?? 10) / 300 : 0) + (child ? 0.42 : 0);
    if (["coworker", "classmate", "teacher"].includes(r.type)) p += 0.04;
    if (mp.temper === "guarded" || mp.conflict === "keeps score") p += 0.03;
    if (!a.ongoing && !child) p *= Math.max(0.25, 1 - (c.age - a.last) * 0.25); // a closed chapter fades
    if (random() < clamp(p, 0, 0.6) && !(c.decisions ?? []).some((d) => d.kind === "afCaught" && d.data?.otherId === r.id)) {
      queueDecision(c, { kind: "afCaught", relId: mate.id, data: { otherId: r.id } });
    }
  }
  // trust mends slowly when nothing new happens
  if (mate && mate.trust !== undefined && mate.trust < 80) mate.trust = clamp(mate.trust + 2);
  if (mate && mate.trust !== undefined && mate.trust < 30) mate.level = clamp(mate.level - 2);
  strayTick(c, mate);
}

const ageOkay = (c: Character, mate: Relationship): boolean => c.age >= 18 && ageOf(c, mate) >= 18;

// ------------------------------------------------------------------ when it's them

function strayTick(c: Character, mate: Relationship | undefined): void {
  if (!mate || !ageOkay(c, mate)) return;
  if ((c.decisions ?? []).some((d) => d.kind === "afFound")) return;
  const p = personaOf(mate);
  let x = 0.012;
  if (p.values.includes("freedom") || p.values.includes("fun")) x += 0.018;
  if (p.values.includes("loyalty") || p.values.includes("faith")) x -= 0.012;
  if (p.temper === "steady" || p.temper === "generous") x -= 0.006;
  x += restless(c, mate) * 0.09; // a hollow partnership makes someone restless
  if (mate.level < 45) x += 0.02;
  if (mate.level < 30) x += 0.025;
  if (mate.strayed) x += 0.02 * mate.strayed.times; // it's a pattern
  if (random() < clamp(x, 0, 0.12)) queueDecision(c, { kind: "afFound", relId: mate.id });
}

registerDecision("afFound", (c, _w, d) => {
  const mate = mateOf(c);
  if (!mate || mate.id !== d.relId) return null;
  const m = first(mate);
  const p = personaOf(mate);
  const times = mate.strayed?.times ?? 0;
  let result = "";
  const done = (cc: Character) => { const mm = rel(cc, mate.id) ?? mate; mm.strayed = { age: cc.age, times: (mm.strayed?.times ?? 0) + 1 }; finishDecision(cc, d.id); };
  const text = `${["There are messages on ${m}'s phone, and they are not messages to a friend.", "A friend of yours saw ${m} somewhere ${m} said ${m} wasn't, with someone ${m} didn't mention.", "You noticed the lie before you noticed what it was covering. Then you noticed that too."][randomInt(0, 2)].replace(/\$\{m\}/g, m)}${times > 0 ? " It isn't the first time." : ""}`;
  const respond = (cc: Character, mm: Relationship): LifeEvent => {
    const remorse = (p.temper === "generous" || p.temper === "steady" || p.temper === "anxious") && random() < 0.72 - times * 0.2;
    return {
      id: uid("afresp"), minAge: 0, maxAge: 999, who: mm.id, logText: () => "",
      text: () => remorse
        ? `${m} didn't try to deny it. ${p.temper === "anxious" ? `${m} started to cry.` : `${m} sat down, heavily.`} "I don't know why I did it. I've been sick about it. I'm so sorry."`
        : `${m} didn't apologise. "You want to talk about this? Let's talk about how long it's been since you really looked at me."${p.temper === "volatile" ? " It gets loud, fast." : ""}`,
      choices: remorse
        ? [
            { label: "Forgive them", sublabel: "It will take time", tone: "good", effect: (c2) => { const m2 = rel(c2, mm.id) ?? mm; m2.level = clamp(m2.level - 6); changeStat(c2, "happiness", -6, "Betrayal"); result = `You said you'd try, and you meant it, though it'll be a long time before you stop checking ${m}'s phone in your head.`; }, resultText: () => result },
            { label: "Only with counselling", sublabel: "Costs money", effect: (c2) => { const m2 = rel(c2, mm.id) ?? mm; const fee = Math.round(900 * scale(c2)); c2.money = Math.max(0, c2.money - fee); m2.level = clamp(m2.level + 4); changeStat(c2, "happiness", -3, "Betrayal"); result = `${m} agreed to counselling right away, which counted for something. It cost ${money(fee)}, and a lot of Tuesday evenings.`; }, resultText: () => result },
            { label: "End it", tone: "danger", effect: (c2) => { result = endPartnership(c2, rel(c2, mm.id) ?? mm, false) + ` ${m} didn't argue.`; }, resultText: () => result },
          ]
        : [
            { label: "Leave", tone: "danger", effect: (c2) => { result = endPartnership(c2, rel(c2, mm.id) ?? mm, true) + " You didn't look back."; }, resultText: () => result },
            { label: "Stay anyway", effect: (c2) => { const m2 = rel(c2, mm.id) ?? mm; m2.level = clamp(m2.level - 14); changeStat(c2, "happiness", -9, "Betrayal"); result = `You stayed. It's quieter in the house now, and neither of you says why.`; }, resultText: () => result },
          ],
    };
  };
  return {
    id: uid("affound"), minAge: 0, maxAge: 999, who: mate.id, logText: () => "", text: () => text,
    choices: [
      { label: "Confront them", tone: "danger", effect: (cc) => { done(cc); return respond(cc, rel(cc, mate.id) ?? mate); }, resultText: () => "" },
      { label: "Quietly end it", effect: (cc) => { done(cc); result = endPartnership(cc, rel(cc, mate.id) ?? mate, false) + ` You never said why. You didn't have to.`; }, resultText: () => result },
      { label: "Pretend you saw nothing", sublabel: "Avoid the fight", effect: (cc) => { done(cc); const mm = rel(cc, mate.id) ?? mate; mm.level = clamp(mm.level - 5); changeStat(cc, "happiness", -6, "Swallowing it"); result = `You put the phone back where it was. You said nothing, and it sits in your chest like a stone.`; }, resultText: () => result },
    ],
  };
});
