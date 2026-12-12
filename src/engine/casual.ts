import type { Character, EventChoice, LifeEvent, Relationship } from "../types";
import { clamp, randomInt } from "./util";
import { random } from "./rng";
import { changeStat } from "./stats";
import { personaOf } from "./persona";
import { attraction } from "./attraction";
import { isCourting, hasPartner, startCourtship, makeOfficial, baseSpark } from "./dating";
import { Protection, bothAdults, canConceive, conceptionChance, partnerParty, playerParty, startPregnancy } from "./intimacy";
import { romanceAllowed } from "./romanceRules";
import { fillTokens } from "./conversations";
import { livingIndex, inflation } from "./where";
import { moment } from "./arcs";
import { tell } from "./personMemory";
import { uid } from "./people";
import { mateOf, isBoss, isProfessor, markAffair, affairMorning, takenResistance, trustOf } from "./affair";

// Sleeping with someone you aren't together with: a friend, someone you've started seeing, someone at work.
// You try; whether it happens depends on how they see you (engine/attraction.ts) and who they are. Afterwards
// there's a morning after to deal with, and sometimes there's a pregnancy, which is its own set of choices.

const first = (r: Relationship) => r.name.split(" ")[0];
const rel = (c: Character, id: string) => c.relationships.find((x) => x.id === id);
const scale = (c: Character) => livingIndex(c.originRegion) * inflation(c);
const money = (n: number) => `$${Math.round(n).toLocaleString()}`;

// ------------------------------------------------------------------ can you, and how likely

export function canMakeMove(c: Character, r: Relationship): string | null {
  if (!r.alive || r.type === "partner" || r.type === "ex") return "n/a";
  const prof = isProfessor(c, r);
  if (r.type === "teacher" && !prof) return "n/a"; // only a university professor, and only between adults
  if (!["friend", "coworker", "classmate"].includes(r.type) && !isCourting(r) && !prof) return "n/a";
  if (!bothAdults(c, r) || !romanceAllowed(c, r)) return "n/a";
  const mate = mateOf(c);
  if (mate && !bothAdults(c, mate)) return "You're seeing someone";
  if (c.pregnancy) return "Not right now";
  if (isCourting(r) && r.courtship!.dates < 1) return "Go on a date first";
  if (!isCourting(r) && !r.casual && r.level < (prof ? 40 : 30)) return "Get to know them first";
  return null;
}

export type Approach = "straight" | "flirt" | "kiss";

export function moveChance(c: Character, r: Relationship, approach: Approach = "straight"): number {
  const p = personaOf(r);
  const a = attraction(c, r);
  let x = (a / 100) * 0.85;
  if (r.casual) x += 0.3;
  if (isCourting(r)) {
    x += 0.08 + (r.courtship!.spark - 50) / 250;
    if (r.courtship!.dates < 2 && r.courtship!.spark < 75) x -= 0.1; // a little soon
  } else if (r.type === "friend") x -= 0.1;
  else if (r.type === "coworker") x -= 0.15; // they have a job to think about too
  if (isBoss(r)) x -= 0.12; // they have the most to lose
  if (isProfessor(c, r)) x -= 0.2; // and so do they
  if (mateOf(c) && !isCourting(r)) x -= takenResistance(r) + 0.05; // you're with someone, and they know it
  if (p.temper === "guarded") x -= 0.08;
  if (p.values.includes("loyalty") || p.values.includes("faith")) x -= r.casual ? 0.02 : 0.1;
  if (p.values.includes("fun") || p.values.includes("freedom")) x += 0.08;
  if (approach === "flirt") x *= 0.85;
  if (approach === "kiss") x += (a >= 60 ? 0.1 : -0.1);
  return clamp(x, 0.03, 0.92);
}

// ------------------------------------------------------------------ the move

export function makeMoveEvent(c: Character, r: Relationship): LifeEvent {
  const n = first(r);
  let result = "";
  const go = (approach: Approach) => (cc: Character): LifeEvent | void => {
    const rr = rel(cc, r.id) ?? r;
    if (random() < moveChance(cc, rr, approach)) {
      result = approach === "kiss" ? `You kissed ${n}, and ${n} kissed you back, and neither of you was in any hurry to stop.` : approach === "flirt" ? `You kept it light, and it kept getting less light. Somewhere in there ${n} stopped pretending it was a joke.` : `You said it plainly. ${n} looked at you for a long moment, and then smiled the smile of someone who'd been wondering when you'd say something.`;
      return nightEvent(cc, rr);
    }
    result = turnedDown(cc, rr, approach);
  };
  return {
    id: uid("move"),
    minAge: 0,
    maxAge: 999,
    who: r.id,
    logText: () => "",
    text: () => `The evening with ${n} has gone on a while, and the conversation has changed shape. ${isCourting(r) ? `You've been seeing each other; this could be the next step.` : r.type === "coworker" ? `It's after work, and the office politics have fallen away. You work together, which is the complication.` : `You've been friends a long time, which is both the reason and the risk.`} ${mateOf(c) ? ` ${first(mateOf(c)!)} is at home, and you both know it.` : ""} ${isBoss(r) ? "This is your boss. That is its own kind of risk." : isProfessor(c, r) ? "This is your professor. People lose careers over this." : ""} You could make a move.`,
    choices: [
      { label: "Say it straight", sublabel: "Honest, and no way back", effect: go("straight"), resultText: () => result },
      { label: "Flirt and let it build", sublabel: "Safer, and slower", effect: go("flirt"), resultText: () => result },
      { label: "Just kiss them", sublabel: "Bold", tone: "danger", effect: go("kiss"), resultText: () => result },
      { label: "Never mind", effect: () => {} },
    ],
  };
}

function turnedDown(c: Character, r: Relationship, approach: Approach): string {
  const n = first(r);
  const p = personaOf(r);
  const harsh = approach === "kiss" && attraction(c, r) < 40;
  const how = p.temper === "guarded" ? `${n} stepped back, polite and distant. "I don't think so." The evening didn't last long after that.` : p.temper === "proud" ? `${n} laughed once, not unkindly. "No. But thank you for asking."` : p.temper === "anxious" ? `${n} went red and stammered. "I, no. Sorry. I'm so sorry."` : p.temper === "volatile" ? `${n} stared at you. "Seriously?" It got loud, and then much too quiet.` : isCourting(r) ? `${n} smiled and shook ${fillTokens("{his}", r)} head. "I like you. I'm just not there yet."` : `${n} smiled kindly. "You're one of my favourite people. I just don't see it that way."`;
  if (isCourting(r) && r.courtship) {
    r.courtship.spark = clamp(r.courtship.spark - (harsh ? 12 : 5), 0, 100);
    r.level = clamp(r.level - 3);
  } else {
    r.level = clamp(r.level - (harsh ? 10 : 4));
    if (r.type === "coworker" && c.job) c.job.rapport = clamp((c.job.rapport ?? 50) - 5);
  }
  changeStat(c, "happiness", harsh ? -5 : -3, "A no");
  tell(r, c.age, "turned_down_move", `You made a move and they said no${harsh ? ", and it was awkward" : ""}.`, -1);
  return `${how}${harsh ? " You misread it, badly." : ""}`;
}

// ------------------------------------------------------------------ the night

const NIGHT = [
  "It went the way these things go when both people want it to: a little clumsy, a lot of laughing, and then not much laughing at all.",
  "It was easy and unhurried, and somewhere in the middle you stopped thinking about anything else.",
  "You lost track of the time, and neither of you minded.",
  "Afterwards you lay there talking in the dark, the way people do when something has just changed.",
];

function nightEvent(c: Character, r: Relationship): LifeEvent | void {
  const me = playerParty(c);
  const them = partnerParty(c, r);
  if (!canConceive(c, me, them)) {
    const out = resolveNight(c, r, "none");
    c.yearLog.push(out.line);
    return out.next ?? undefined;
  }
  let result = "";
  const anyBC = me.onBC || them.onBC;
  const go = (p: Protection): EventChoice["effect"] => (cc) => {
    const rr = rel(cc, r.id) ?? r;
    const out = resolveNight(cc, rr, p);
    result = out.line;
    return out.next ?? undefined;
  };
  return {
    id: uid("night"),
    minAge: 0,
    maxAge: 999,
    who: r.id,
    logText: () => "",
    text: () => `It's happening, and there's a moment where one of you has to be the sensible one. Before it does...`,
    choices: [
      { label: "Use a condom", sublabel: "Very low chance of pregnancy", effect: go("condom"), resultText: () => result },
      { label: "Rely on birth control", sublabel: anyBC ? "Low chance" : "Neither of you is on it", disabled: !anyBC, effect: go("bc"), resultText: () => result },
      { label: "Condom and birth control", sublabel: anyBC ? "Almost no chance" : "Neither of you is on it", disabled: !anyBC, effect: go("both"), resultText: () => result },
      { label: "No protection", sublabel: "A real chance of pregnancy", tone: "danger", effect: go("none"), resultText: () => result },
      { label: "Stop", sublabel: "Change your mind", effect: () => {} },
    ],
  };
}

function resolveNight(c: Character, r: Relationship, protection: Protection): { line: string; next?: LifeEvent | null } {
  const n = first(r);
  r.intimate = (r.intimate ?? 0) + 1;
  r.favor = clamp((r.favor ?? 50) + 3);
  r.level = clamp(r.level + 4);
  changeStat(c, "happiness", 5, `A night with ${n}`);
  if (r.courtship) {
    r.courtship.spark = clamp(r.courtship.spark + (attraction(c, r) >= 55 ? 8 : 2), 0, 100);
    r.courtship.seen = c.age;
    if (r.courtship.dates >= 1) r.courtship.stage = "dating";
  }
  const mate = mateOf(c);
  if (mate) {
    markAffair(c, r);
    changeStat(c, "happiness", -4, `Guilt about ${first(mate)}`);
  }
  const line = `${NIGHT[randomInt(0, NIGHT.length - 1)]}  (+4 bond)`;
  const me = playerParty(c);
  const them = partnerParty(c, r);
  if (canConceive(c, me, them) && random() < conceptionChance(me, them, protection)) {
    const carrier: "player" | "partner" = me.bio === "female" ? "player" : "partner";
    return { line, next: buildCasualPregnancyEvent(c, r, carrier) };
  }
  // someone you're with has a morning after to deal with; anyone who is not a couple has one too
  if (mate) return { line, next: affairMorning(c, r, mate) };
  return { line, next: !r.courtship && !r.casual ? morningAfter(c, r) : null };
}

// ------------------------------------------------------------------ the morning after

function morningAfter(c: Character, r: Relationship): LifeEvent {
  const n = first(r);
  const p = personaOf(r);
  const wantsMore = p.values.includes("loyalty") || p.values.includes("family") || p.values.includes("faith");
  let result = "";
  return {
    id: uid("morning"),
    minAge: 0,
    maxAge: 999,
    who: r.id,
    logText: () => "",
    text: () => `Morning. ${n} ${p.temper === "anxious" ? "is very busy with the kettle, and not looking at you." : p.temper === "proud" ? "is already dressed, and composed, and unreadable." : p.temper === "generous" ? "has made you breakfast without being asked." : "looks at you across the room, and waits for you to say something."} ${r.type === "coworker" ? "You will have to see each other on Monday." : "You've been friends for a long time. That didn't stop mattering overnight."}`,
    choices: [
      { label: "Say you want more than this", sublabel: "Ask them properly", tone: "good", effect: (cc) => {
        const rr = rel(cc, r.id) ?? r;
        const chance = clamp(attraction(cc, rr) / 100 + (wantsMore ? 0.2 : -0.05) + 0.1, 0.1, 0.9);
        if (random() < chance) {
          startCourtship(cc, rr, rr.type === "coworker" ? "work" : "friend");
          rr.courtship!.spark = clamp(baseSpark(cc, rr) + 12, 8, 95);
          rr.courtship!.dates = 1;
          rr.courtship!.seen = cc.age;
          rr.courtship!.stage = "talking";
          rr.level = clamp(rr.level + 6);
          result = `"I was hoping you'd say that," ${n} said, quietly. It's a different thing now, new and a bit frightening. You're seeing each other.`;
          moment(cc, rr, "friends_to_more", `You slept together, and then you asked for more, and ${n} said yes.`, 3, "Love");
        } else {
          rr.level = clamp(rr.level - 4);
          result = `${n} was quiet for a long time. "I don't know if I can be that for you," ${n} said, gently. It was an honest answer, and a hard one. You're still friends, and it's going to be strange for a while.`;
        }
      }, resultText: () => result },
      { label: "Keep it casual, and say so", sublabel: "No labels", effect: (cc) => {
        const rr = rel(cc, r.id) ?? r;
        if (wantsMore && random() < 0.7) {
          rr.level = clamp(rr.level - 7);
          result = `"I can't do that," ${n} said, honestly. "I'd say yes, and then I'd get hurt, and you'd feel awful." It was kind, and a no. You're still friends, mostly.`;
          return;
        }
        rr.casual = true;
        rr.level = clamp(rr.level + 2);
        result = `${n} shrugged, and relaxed all at once. "Honestly? Yes. That suits me." So that's what it is now: friends, and also this. You both seem fine with it.`;
      }, resultText: () => result },
      { label: "Pretend it never happened", sublabel: "Safer, maybe", effect: (cc) => {
        const rr = rel(cc, r.id) ?? r;
        rr.level = clamp(rr.level - 6);
        result = `You said nothing about it, and so did ${n}, with some relief on one side and some hurt on the other. It's the elephant in every room you share, and you both walk around it.`;
        tell(rr, cc.age, "pretended", "You slept together and acted like it never happened.", -1);
      }, resultText: () => result },
    ],
  };
}

// ------------------------------------------------------------------ the pregnancy

type Plan = "keep" | "adopt" | "end";

function begin(c: Character, r: Relationship, carrier: "player" | "partner", plan: "keep" | "adopt"): void {
  startPregnancy(c, { carrier, carrierId: carrier === "partner" ? r.id : undefined, otherParentId: r.id, plan });
}

// what they make of it, from who they are and how close you are
function theirMood(c: Character, r: Relationship): "supportive" | "shaken" | "denies" {
  const p = personaOf(r);
  let s = 0;
  if (p.values.includes("family") || p.values.includes("loyalty") || p.values.includes("faith")) s += 2;
  if (p.values.includes("freedom") || p.values.includes("ambition")) s -= 1;
  if (p.temper === "generous" || p.temper === "steady") s += 1;
  if (p.temper === "volatile" || p.temper === "guarded") s -= 1;
  if (r.level >= 60) s += 1;
  if (r.level < 30) s -= 1;
  if (attraction(c, r) >= 60) s += 1;
  s += randomInt(-1, 1);
  return s >= 2 ? "supportive" : s >= 0 ? "shaken" : "denies";
}

export function buildCasualPregnancyEvent(c: Character, r: Relationship, carrier: "player" | "partner", _n?: string): LifeEvent {
  const n = first(r);
  let result = "";

  // ---- you're the one who's pregnant ----
  if (carrier === "player") {
    return {
      id: uid("cpreg"),
      minAge: 0,
      maxAge: 999,
      who: r.id,
      logText: () => "",
      text: () => `You took a test. It's positive. You're pregnant, and the other parent is ${n}, ${mateOf(c) ? `and you are with someone else` : `who you aren't in a relationship with`}. You sit on the edge of the bath for a long time.`,
      choices: [
        { label: `Keep the baby, and tell ${n}`, tone: "good", effect: (cc) => { const rr = rel(cc, r.id) ?? r; begin(cc, rr, "player", "keep"); changeStat(cc, "happiness", 4, "A baby on the way"); result = `You decided to keep the baby. You'll have to tell ${n}.`; return reaction(cc, rr, "keep"); }, resultText: () => result },
        { label: `Keep the baby, and tell ${n} later`, sublabel: "Keep it to yourself for now", effect: (cc) => { const rr = rel(cc, r.id) ?? r; begin(cc, rr, "player", "keep"); rr.unaware = true; changeStat(cc, "happiness", 4, "A baby on the way"); result = `You decided to keep the baby, and not tell ${n} yet. It's a secret that gets heavier the longer you carry it.`; }, resultText: () => result },
        { label: "Plan an adoption", effect: (cc) => { const rr = rel(cc, r.id) ?? r; begin(cc, rr, "player", "adopt"); result = `You decided to carry the baby and place them with a family who is ready. You'll have to tell ${n}.`; return reaction(cc, rr, "adopt"); }, resultText: () => result },
        { label: "Not right now", effect: (cc) => { changeStat(cc, "happiness", -8, "A hard decision"); result = "You decided this wasn't the right time. It was a hard decision and you made it for your own reasons. The pregnancy did not continue."; }, resultText: () => result },
      ],
    };
  }

  // ---- they're pregnant, and they've come to tell you ----
  const decide = (stance: "keep" | "support" | "adopt" | "notNow" | "doubt", said: string, tone: number) => (cc: Character): LifeEvent | void => {
    const rr = rel(cc, r.id) ?? r;
    const p = personaOf(rr);
    const closeness = rr.level >= 55;
    const table: Record<typeof stance, [number, number]> = { keep: [0.88, 0.05], support: [closeness ? 0.7 : 0.5, 0.15], adopt: [0.3, 0.55], notNow: [0.28, 0.2], doubt: [0.45, 0.15] };
    let [keep, adopt] = table[stance];
    if (p.values.includes("family") || p.values.includes("faith") || p.values.includes("loyalty")) keep += 0.15;
    if (p.values.includes("freedom") || p.values.includes("ambition")) keep -= 0.1;
    const roll = random();
    const plan: Plan = roll < keep ? "keep" : roll < keep + adopt ? "adopt" : "end";
    rr.level = clamp(rr.level + tone);
    if (plan === "end") {
      changeStat(cc, "happiness", -6, "A hard decision");
      result = `${said} ${n} thought about it for a long time, and decided this wasn't the right time. It was ${fillTokens("{his}", rr)} decision to make, and you respected it.`;
      return;
    }
    begin(cc, rr, "partner", plan);
    if (plan === "keep") {
      changeStat(cc, "happiness", 8, "A baby on the way");
      result = `${said} ${n} decided to keep the baby. You're going to be a parent. The baby arrives next year.`;
      return whatNow(cc, rr);
    }
    changeStat(cc, "happiness", 1, "A hard decision");
    result = `${said} ${n} decided to carry the baby and place them for adoption. You'll talk through what contact you want after the birth.`;
  };
  return {
    id: uid("cpreg"),
    minAge: 0,
    maxAge: 999,
    who: r.id,
    logText: () => "",
    text: () => `${n} asks to meet. It's not a text conversation, ${fillTokens("{he}", r)} says. When you sit down, ${n} takes a breath and says it in one go: "I'm pregnant. It's yours." ${mateOf(c) ? `You're with someone else, and now there's this.` : `Neither of you is in a relationship with the other, and now there's this.`}`,
    choices: [
      { label: `"I'm all in. Let's have the baby."`, tone: "good", effect: decide("keep", "You said you're all in.", 8), resultText: () => result },
      { label: `"I'm scared, but I'll support whatever you decide."`, effect: decide("support", "You said you'd support whatever was decided.", 3), resultText: () => result },
      { label: `"Maybe adoption is the right answer."`, effect: decide("adopt", "You raised adoption.", -2), resultText: () => result },
      { label: `"I don't think now is the right time."`, tone: "danger", effect: decide("notNow", "You said now didn't feel like the right time.", -6), resultText: () => result },
      { label: `"...Are you sure it's mine?"`, sublabel: "It's a fair question, badly timed", tone: "danger", effect: decide("doubt", "You asked if it was really yours. It was the wrong thing to say, and you knew it as it left your mouth.", -14), resultText: () => result },
    ],
  };
}

// you tell them: what they say depends on who they are
function reaction(c: Character, r: Relationship, plan: "keep" | "adopt"): LifeEvent {
  const n = first(r);
  const mood = theirMood(c, r);
  let result = "";
  const set = (cc: Character, rr: Relationship, mode: "shared" | "money" | "none") => { rr.coParenting = { mode, since: cc.age }; };
  const line = mood === "supportive" ? `${n} was quiet for a moment, and then reached for your hand. "Okay. Okay. I'm here. Whatever you need."` : mood === "shaken" ? `${n} went pale. "I... I need a minute. This isn't, I wasn't ready for this. I'm not saying no. I'm saying I need a minute."` : `${n} stared at you, and something closed in ${fillTokens("{his}", r)} face. "Is it even mine?" ${fillTokens("{He}", r)} didn't wait for the answer.`;
  const common: EventChoice[] = [];
  if (mood === "supportive") {
    common.push(
      { label: "Ask if you could try being a couple", sublabel: mateOf(c) ? "You're with someone" : "For the baby, and maybe for you", disabled: !!mateOf(c), tone: "good", effect: (cc) => {
        const rr = rel(cc, r.id) ?? r;
        const chance = clamp(0.3 + attraction(cc, rr) / 200 + rr.level / 250, 0.2, 0.85);
        if (random() < chance) { makeOfficial(cc, rr); set(cc, rr, "shared"); result = `${n} smiled, and a little tearfully said "I'd like to try." It's an unlikely way to start something, and here you are, starting it.`; }
        else { set(cc, rr, "shared"); rr.level = clamp(rr.level - 2); result = `${n} shook ${fillTokens("{his}", rr)} head, kindly. "I'll be there for the baby. I can't promise us. I don't want to start us out of fear." It was honest, and it hurt, and it was fair.`; }
      }, resultText: () => result },
      { label: "Co-parent, as friends", effect: (cc) => { const rr = rel(cc, r.id) ?? r; set(cc, rr, "shared"); rr.level = clamp(rr.level + 4); result = `You agreed to do this together without being together. It's an odd arrangement, and you both seem sure of it.`; }, resultText: () => result },
      { label: "Take it one day at a time", effect: (cc) => { const rr = rel(cc, r.id) ?? r; set(cc, rr, "shared"); result = `You agreed not to decide anything yet. ${n} squeezed your hand, and that was that.`; }, resultText: () => result },
    );
  } else if (mood === "shaken") {
    common.push(
      { label: "Give them space", effect: (cc) => { const rr = rel(cc, r.id) ?? r; const rose = random() < 0.6; set(cc, rr, rose ? "shared" : "money"); rr.level = clamp(rr.level + (rose ? 3 : -2)); result = rose ? `${n} called three days later. "I've been sitting with it. I'm in. I'm scared, but I'm in."` : `${n} came back after a week, quiet and certain. "I can't be what you need. I'll help however I can, with money, with whatever. But I can't be a parent." It wasn't what you'd hoped.`; }, resultText: () => result },
      { label: "Ask them to step up", effect: (cc) => { const rr = rel(cc, r.id) ?? r; const rose = random() < 0.45 + (rr.level - 40) / 200; set(cc, rr, rose ? "shared" : "none"); rr.level = clamp(rr.level + (rose ? 4 : -8)); result = rose ? `${n} swallowed, and nodded. "You're right. I will."` : `${n} said, "Don't tell me what I owe." And left. You haven't heard since.`; }, resultText: () => result },
      { label: "Tell them they don't have to be involved", sublabel: "Let them off the hook", effect: (cc) => { const rr = rel(cc, r.id) ?? r; set(cc, rr, "none"); rr.level = clamp(rr.level - 2); result = `${n} looked relieved, and then ashamed of being relieved. "Thank you," ${n} said, in a small voice. That's how it will be.`; }, resultText: () => result },
    );
  } else {
    common.push(
      { label: "Insist, calmly", effect: (cc) => { const rr = rel(cc, r.id) ?? r; const rose = random() < 0.3; set(cc, rr, rose ? "money" : "none"); rr.level = clamp(rr.level - 5); result = rose ? `${n} came round, eventually, grudgingly: money, and a distance. It's something.` : `${n} said ${fillTokens("{he}", rr)} wanted proof, and then wanted nothing. You're doing this alone.`; }, resultText: () => result },
      { label: "Walk away", effect: (cc) => { const rr = rel(cc, r.id) ?? r; set(cc, rr, "none"); rr.level = clamp(rr.level - 10); result = `You left without raising your voice. It was the strongest thing you've ever done, and it felt like nothing at all.`; changeStat(cc, "happiness", -3, "A hard conversation"); }, resultText: () => result },
      { label: "Demand they take responsibility", tone: "danger", effect: (cc) => { const rr = rel(cc, r.id) ?? r; const rose = random() < 0.35; set(cc, rr, rose ? "money" : "none"); rr.level = clamp(rr.level - 12); result = rose ? `It got loud, and then ${n} said "Fine. I'll pay. That's all I'm giving." It's ugly, and it's something.` : `It got loud, and then it got worse. ${n} blocked your number before you'd left the car park.`; }, resultText: () => result },
    );
  }
  return {
    id: uid("tell"),
    minAge: 0,
    maxAge: 999,
    who: r.id,
    logText: () => "",
    text: () => `You tell ${n}${plan === "adopt" ? ", including that you're planning an adoption" : ""}. ${line}`,
    choices: common,
  };
}

// when they're pregnant and keeping it: what happens between the two of you
function whatNow(c: Character, r: Relationship): LifeEvent {
  const n = first(r);
  let result = "";
  const set = (cc: Character, rr: Relationship, mode: "shared" | "money" | "none") => { rr.coParenting = { mode, since: cc.age }; };
  return {
    id: uid("whatnow"),
    minAge: 0,
    maxAge: 999,
    who: r.id,
    logText: () => "",
    text: () => `The baby is coming, and the two of you aren't a couple. It's the first calm moment you've had since the news, and ${n} says what you're both thinking: "So what are we, now?"`,
    choices: [
      { label: "Try being a couple", sublabel: mateOf(c) ? "You're with someone" : "For the baby, and maybe for you", disabled: !!mateOf(c), tone: "good", effect: (cc) => {
        const rr = rel(cc, r.id) ?? r;
        const chance = clamp(0.25 + attraction(cc, rr) / 200 + rr.level / 250, 0.15, 0.85);
        if (random() < chance) { makeOfficial(cc, rr); set(cc, rr, "shared"); result = `${n} smiled. "Let's try." It's not how you'd have planned it, and you're willing to find out.`; }
        else { set(cc, rr, "shared"); rr.level = clamp(rr.level - 2); result = `${n} shook ${fillTokens("{his}", rr)} head. "I'll be here. But I don't want to be a couple because of a baby." It was fair, and it stung.`; }
      }, resultText: () => result },
      { label: "Co-parent, as friends", effect: (cc) => { const rr = rel(cc, r.id) ?? r; set(cc, rr, "shared"); rr.level = clamp(rr.level + 4); result = `You agreed to raise the baby together without being together. It's not a conventional arrangement, and it suits you both.`; }, resultText: () => result },
      { label: "Keep your distance, and send money", effect: (cc) => { const rr = rel(cc, r.id) ?? r; set(cc, rr, "money"); rr.level = clamp(rr.level - 8); result = `You said you'd pay, and that you couldn't promise more. ${n} nodded, tight-lipped. "That's honest, at least."`; }, resultText: () => result },
    ],
  };
}

// ------------------------------------------------------------------ the years after

export function casualTick(c: Character): void {
  for (const r of c.relationships) {
    if (!r.alive) continue;
    const hasChild = c.relationships.some((k) => k.type === "child" && k.coParent === r.id) || c.pregnancy?.otherParentId === r.id;
    if (r.coParenting && r.type !== "partner" && hasChild) {
      const mode = r.coParenting.mode;
      if (mode === "shared") {
        const help = Math.round(900 * scale(c));
        c.money += help;
        r.level = clamp(r.level + 2);
      } else if (mode === "money") {
        const help = Math.round(2400 * scale(c));
        c.money += help;
        r.level = clamp(r.level - 1);
      }
    }
    // a secret doesn't keep
    if (r.unaware && random() < 0.16) {
      r.unaware = false;
      r.coParenting = { mode: "none", since: c.age };
      r.level = clamp(r.level - 20);
      tell(r, c.age, "found_out_child", "You didn't tell them about the baby, and they found out some other way.", -3);
      c.yearLog.push(`${first(r)} found out about the baby from somebody else. ${fillTokens("{He}", r)} was hurt, and angry, and asked you why you hadn't said.`);
    }
  }
}

// ------------------------------------------------------------------ someone makes a move on you

// who, among the people around you, might come on to you while you're with someone
export function tempter(c: Character): Relationship | null {
  if (!mateOf(c)) return null;
  const list = c.relationships
    .filter((r) => canMakeMove(c, r) === null && !isCourting(r) && attraction(c, r) >= 52)
    .map((r) => ({ r, w: attraction(c, r) - takenResistance(r) * 40 + (r.level >= 40 ? 6 : 0) }))
    .sort((a, b) => b.w - a.w);
  return list.length > 0 && list[0].w >= 38 ? list[0].r : null;
}

export function temptationEvent(c: Character): LifeEvent | null {
  const r = tempter(c);
  const mate = mateOf(c);
  if (!r || !mate) return null;
  const n = first(r);
  const m = first(mate);
  let result = "";
  const lead = isBoss(r)
    ? `${n}, your boss, has been finding reasons to stay late. Tonight ${fillTokens("{he}", r)} says what the reasons were: "I think about you more than I should."`
    : isProfessor(c, r)
      ? `${n} asked you to stay after the seminar. "You're the most interesting person in that room," ${fillTokens("{he}", r)} says, and doesn't pretend it's about the work.`
      : r.type === "coworker"
        ? `${n} from work has been closer to you than a colleague needs to be, and tonight, in the car park, ${fillTokens("{he}", r)} stops pretending.`
        : `${n} has been a good friend to you. Tonight, close and quiet, ${fillTokens("{he}", r)} says it isn't only friendship on ${fillTokens("{his}", r)} side.`;
  return {
    id: uid("tempt"),
    minAge: 0,
    maxAge: 999,
    who: r.id,
    logText: () => "",
    text: () => `${lead} ${m} is at home, and doesn't know about any of this.`,
    choices: [
      { label: "Give in", sublabel: "It's not nothing", tone: "danger", effect: (cc) => { const rr = rel(cc, r.id) ?? r; result = `You didn't say no. Neither of you was in any doubt about what that meant.`; return nightEvent(cc, rr); }, resultText: () => result },
      { label: "Say no, and leave it there", effect: (cc) => { const rr = rel(cc, r.id) ?? r; rr.level = clamp(rr.level - 6); changeStat(cc, "happiness", 2, "Doing the right thing"); result = `You said no, kindly and clearly. ${n} nodded. "I had to ask." It's going to be awkward for a while, and you're glad you went home to ${m}.`; }, resultText: () => result },
      { label: `Say no, and tell ${m}`, sublabel: "Honest, and it builds trust", tone: "good", effect: (cc) => { const mm = rel(cc, mate.id) ?? mate; const rr = rel(cc, r.id) ?? r; mm.level = clamp(mm.level + 6); mm.trust = clamp(trustOf(mm) + 8); rr.level = clamp(rr.level - 8); changeStat(cc, "happiness", 3, "Honesty"); result = `You said no, and then you told ${m} about it. ${m} was quiet, and then took your hand. "Thank you for telling me."`; }, resultText: () => result },
    ],
  };
}
