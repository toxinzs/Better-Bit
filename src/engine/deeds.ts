import type { Character, EventChoice, LifeEvent, Relationship } from "../types";
import { ageOf, uid } from "./people";
import { clamp } from "./util";
import { random } from "./rng";
import { fillTokens } from "./conversations";
import { personaOf } from "./persona";
import { fitOf, reaction, type Style } from "./styles";
import { learn, unknownFacts, type Fact, maybeLearn } from "./knowing";
import { grudgeOf, settle, noteHistory } from "./personMemory";
import { moment } from "./arcs";
import { changeStat } from "./stats";
import { situationOf } from "./situation";

// The interactions that are about knowing a person and mending things with them (interactions
// overhaul): ask about their life, confide in them, look back together, say sorry. Each one is a
// small scene with real choices; how it goes depends on who they are (persona) and where you stand
// (bond, history, what they're holding against you).

const first = (r: Relationship) => r.name.split(" ")[0];
const money = (n: number) => `$${Math.round(n).toLocaleString()}`;
const rel = (c: Character, id: string) => c.relationships.find((x) => x.id === id);

export type Opt = { label: string; sublabel?: string; tone?: EventChoice["tone"]; disabled?: boolean; run: (c: Character, r: Relationship) => string };
export function scene(r: Relationship, kind: string, text: string, opts: Opt[]): LifeEvent {
  let result = "";
  return {
    id: uid(kind),
    minAge: 0,
    maxAge: 999,
    who: r.id,
    logText: () => "",
    text: () => fillTokens(text, r),
    choices: opts.map((o): EventChoice => ({
      label: fillTokens(o.label, r),
      sublabel: o.sublabel,
      tone: o.tone,
      disabled: o.disabled,
      effect: (cc) => { const rr = rel(cc, r.id) ?? r; result = fillTokens(o.run(cc, rr), rr); },
      resultText: () => result,
    })),
  };
}

const bump = (r: Relationship, n: number) => { r.level = clamp(r.level + Math.round(n)); };

// ------------------------------------------------------------------ ask about their life

const QUESTIONS: { fact: Fact; label: string; sublabel: string; style: Style; need: number }[] = [
  { fact: "past", label: "\"Tell me about where you grew up\"", sublabel: "Their past", style: "listen", need: 20 },
  { fact: "want", label: "\"What do you actually want out of all this?\"", sublabel: "What they want", style: "honest", need: 40 },
  { fact: "fear", label: "\"What scares you?\"", sublabel: "What they're afraid of", style: "comfort", need: 55 },
  { fact: "quirk", label: "\"What's the thing you do that you think nobody notices?\"", sublabel: "Something about them", style: "joke", need: 15 },
];

export function canAskLife(c: Character, r: Relationship): boolean {
  return unknownFacts(c, r).length > 0 && c.age >= 10;
}

export function askLife(c: Character, r: Relationship, bumpCap: () => void): LifeEvent | null {
  const left = QUESTIONS.filter((q) => unknownFacts(c, r).includes(q.fact));
  if (!left.length) return null;
  bumpCap();
  const p = personaOf(r);
  const n = first(r);
  return scene(r, "asklife", `You've got ${n} to yourself for a while. What do you ask?`,
    left.map((q) => ({
      label: q.label,
      sublabel: q.sublabel,
      run: (cc, rr) => {
        // the more guarded they are, the closer you need to be, and the wrong question at the wrong time shuts them up
        const guard = p.temper === "guarded" ? 15 : p.temper === "proud" ? 8 : p.temper === "generous" ? -10 : 0;
        const ok = rr.level + fitOf(rr, q.style) * 8 >= q.need + guard && random() < 0.88;
        if (ok) {
          const line = learn(cc, rr, q.fact);
          bump(rr, 4);
          noteHistory(rr, cc.age, line, "book");
          moment(cc, rr, `asked_${q.fact}`, line, 1);
          return `${line} It was good to be told rather than to guess.`;
        }
        bump(rr, -1);
        return `${n} smiled, shook their head, and said, \"Ask me that again when we've had more time.\" You could tell it wasn't a no, just a not yet.`;
      },
    })),
  );
}

// ------------------------------------------------------------------ confide

export function confide(c: Character, r: Relationship): LifeEvent {
  const n = first(r);
  const options: { label: string; sublabel: string; style: Style; text: string; moment: string; good: number }[] = [
    { label: "Tell them something you're ashamed of", sublabel: "The hardest one", style: "honest", text: `You told ${n} the thing you've never told anyone. It took a few false starts.`, moment: "You told them something you were ashamed of.", good: 9 },
    { label: "Tell them what you're really afraid of", sublabel: "Say it out loud", style: "comfort", text: `You told ${n} what's actually been keeping you up.`, moment: "You told them what you were afraid of.", good: 8 },
    { label: "Tell them a secret good thing", sublabel: "Something you haven't told anyone", style: "joke", text: `You told ${n} a piece of good news you've been carrying around like a coin.`, moment: "You told them a piece of good news before anyone else.", good: 6 },
  ];
  return scene(r, "confide", `You and ${n} are alone, and something has been waiting to come out. What do you tell ${fillTokens("{him}", r)}?`,
    options.map((o) => ({
      label: o.label,
      sublabel: o.sublabel,
      run: (cc, rr) => {
        const rx = reaction(rr, o.style, random());
        const trusting = rr.level >= 45;
        let gain = trusting ? o.good * rx.mult : o.good * 0.4;
        if (!trusting) gain = Math.min(gain, 3);
        if (rx.m <= -2) gain = 0 - 2;
        bump(rr, gain);
        let out = `${o.text} `;
        if (!trusting) out += `${n} listened politely, the way you do with someone you don't know well yet. It was a bit early.`;
        else if (rx.line) out += fillTokens(rx.line, rr);
        else out += `${n} took it in quietly, and didn't make it into anything.`;
        if (trusting && rx.m >= 0) {
          moment(cc, rr, "confided", o.moment, 3);
          // trust is a trade: they tell you something back
          if (rr.level >= 60 && random() < 0.55) {
            const back = unknownFacts(cc, rr, true);
            if (back.length) out += ` Then ${n} told you something back. ${learn(cc, rr, back[back.length - 1])}`;
          }
          changeStat(cc, "happiness", 2, `Confiding in ${n}`);
        }
        return out;
      },
    })),
  );
}

export function canConfide(c: Character, r: Relationship): boolean {
  return c.age >= 12 && ageOf(c, r) >= 12;
}

// ------------------------------------------------------------------ reminisce

export function canReminisce(r: Relationship): boolean {
  return (r.history ?? []).length >= 2;
}

export function reminisce(c: Character, r: Relationship): LifeEvent | null {
  const h = (r.history ?? []).filter((x) => x.text.length > 12);
  if (h.length < 2) return null;
  const pick = h[Math.floor(random() * h.length)];
  const n = first(r);
  const grim = /fail|cheat|fight|argu|told on|ended|dodg|swallow|forgot|broke|let .* (fade|slip|end)|didn't|never forgot|wouldn't|refused/i.test(pick.text);
  return scene(r, "reminisce", `You and ${n} end up looking back. Somehow the conversation lands on this: "${pick.text}" (age ${pick.age}).`, [
    { label: "Laugh about it", sublabel: grim ? "Risky, it was no joke" : "Light", run: (cc, rr) => { const rx = reaction(rr, "joke", random()); const g = (grim ? 2 : 6) * (rx.mult || 1); bump(rr, rx.m <= -1 ? -1 : g); return `You laughed about it. ${rx.line || (grim ? `It was a bit soon, maybe.` : `It was good to find it funny.`)}`; } },
    { label: "Say what it meant to you", sublabel: "Be honest", run: (cc, rr) => { const rx = reaction(rr, "honest", random()); bump(rr, 7 * rx.mult); moment(cc, rr, "looked_back", `You told them what that time meant to you.`, 2); return `You told ${n} what that time had meant. ${rx.line || `${n} hadn't known. It changed how they'd remembered it.`}`; }, tone: "good" },
    { label: "Just sit with it", sublabel: "No words", run: (cc, rr) => { bump(rr, 4); return `You didn't say much. You didn't need to. It was the quiet of two people who've been through the same weather.`; } },
  ]);
}

// ------------------------------------------------------------------ apologise

export function whatToMendWith(c: Character, r: Relationship): string | null {
  const g = grudgeOf(r);
  if (g) return g.text;
  if ((r.ledger ?? 0) < -100) return `the ${money(-(r.ledger ?? 0))} you owe`;
  if (situationOf(c, r).has("missed")) return "not being there";
  if (r.level < 25 && (r.history ?? []).some((h) => /ended|cut|told on|argu|fade/i.test(h.text))) return "how things were left";
  return null;
}

export function apologise(c: Character, r: Relationship): LifeEvent | null {
  const what = whatToMendWith(c, r);
  if (!what) return null;
  const n = first(r);
  const p = personaOf(r);
  const mend = (cc: Character, rr: Relationship, style: Style, bonus: number, goodText: string, flatText: string): string => {
    const m = fitOf(rr, style);
    const g = grudgeOf(rr);
    const chance = 0.5 + m * 0.14 + bonus + (p.conflict === "smooths" ? 0.12 : p.conflict === "keeps score" ? -0.18 : p.conflict === "confronts" ? 0.05 : -0.04);
    if (random() < chance) {
      if (g) settle(rr, g.kind);
      settle(rr, "missed");
      bump(rr, 10 + Math.max(0, m) * 2);
      moment(cc, rr, "made_amends", `You made amends about ${what}.`, 3);
      changeStat(cc, "happiness", 3, `Making amends with ${n}`);
      return goodText;
    }
    bump(rr, -2);
    return flatText;
  };
  return scene(r, "apologise", `There's something between you and ${n}: ${what}. It's been sitting there. You decide to say something about it.`, [
    { label: "Say sorry, plainly", sublabel: "No excuses", tone: "good", run: (cc, rr) => mend(cc, rr, "honest", 0.1, `You said sorry, with no \"but\". ${n} was quiet, and then said, \"Thank you for saying it.\" It wasn't everything, and it was enough to put down.`, `You said sorry. ${n} nodded, but the words didn't reach where they needed to. Not yet.`) },
    { label: "Explain what happened", sublabel: "Your side", run: (cc, rr) => mend(cc, rr, "practical", -0.1, `You explained, and for once the explanation helped. ${n} hadn't seen it from where you stood.`, `You explained. It sounded like an excuse, and {n} heard it as one.`.replace("{n}", n)) },
    { label: "Make it up to them", sublabel: "$150", disabled: c.money < 150, run: (cc, rr) => { cc.money -= 150; return mend(cc, rr, "money", 0.05, `You turned up with something and an apology that mattered more than the something. ${n} saw which was which.`, `${n} accepted it politely. The gift was a poor translation of what was needed.`); } },
    { label: "Leave it", sublabel: "Not today", run: () => `You thought about it, and left it. The thing is still there.` },
  ]);
}

// ------------------------------------------------------------------ spend time, with context

const BY_VALUE: Record<string, string[]> = {
  fun: ["You and {n} did something just a little ridiculous, and laughed about it all the way home.", "{n} dragged you somewhere you'd never have chosen. It was the best part of the week."],
  money: ["You and {n} walked the market comparing prices, which for {n} is practically a romantic gesture.", "You sat over coffee while {n} explained, patiently, where all the money goes."],
  family: ["You and {n} cooked far too much, and ate it all, and talked about everyone who wasn't there.", "{n} wanted everyone round, and the house filled up, and you were glad of it."],
  ambition: ["You and {n} sat over a coffee and talked about where you each want to be in five years.", "{n} spent an hour telling you the plan. It was a good plan."],
  honesty: ["You and {n} sat on a bench and said a few true things you'd both been avoiding.", "{n} said what they actually thought. It was refreshing, if a bit exposed."],
  freedom: ["You and {n} wandered with no destination, and ended up somewhere that surprised you both.", "{n} suggested you just go, so you did, and the day felt longer and better for it."],
  loyalty: ["{n} needed someone to help with something that took two people, and you were that person.", "You and {n} spent the afternoon sorting out something that needed doing. It's the sort of thing that makes a friendship."],
  faith: ["You and {n} sat in the quiet for a while, and neither of you minded.", "{n} took you somewhere that means a lot to them. You were glad to be asked."],
};
const BY_SITUATION: Record<string, string> = {
  ill: "{n}'s been tired lately, so you kept it slow, and you saw how much they appreciated that.",
  jobless: "{n} is between jobs. You didn't mention it, and neither did they, and you both noticed.",
  retired: "{n} has time now, and you could feel how much they'd been hoping for company.",
  student: "{n} was full of exam talk, and you let them be.",
  old: "{n} told you about before you were born. They've been waiting to tell someone.",
};

export function spendTimeLine(c: Character, r: Relationship): string {
  const p = personaOf(r);
  const tags = situationOf(c, r);
  const sit = (["ill", "jobless", "retired", "student", "old"] as const).find((k) => tags.has(k as never));
  const base = BY_VALUE[p.values[0]] ?? BY_VALUE.fun;
  let line = base[Math.floor(random() * base.length)];
  if (sit && random() < 0.5) line = BY_SITUATION[sit];
  return fillTokens(line, r);
}

export function spendTimeExtras(c: Character, r: Relationship): string {
  const extra = maybeLearn(c, r, 0.2);
  if (extra) {
    noteHistory(r, c.age, extra, "book");
    return ` ${extra}`;
  }
  return "";
}
