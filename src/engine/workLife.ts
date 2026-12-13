import type { Character, EventChoice, LifeEvent, Relationship, WorldState } from "../types";
import { clamp, randomInt } from "./util";
import { random } from "./rng";
import { changeStat } from "./stats";
import { personaOf, type Value } from "./persona";
import { ageOf, uid, refreshCoworkers } from "./people";
import { registerDecision, finishDecision } from "./decisionQueue";
import { remember } from "./memory";
import { tell } from "./personMemory";
import { partnerNow, ensureUnion, addIssue, easeIssue } from "./union";
import { promote, loseJob, promoCheck, salaryNow, courseCost, takeCourse, yearsInRole, maxRung } from "./career";
import { quitWork } from "./jobs";
import { livingIndex, inflation, cityOf } from "./where";
import { CITIES } from "../data/cities";
import type { City } from "../data/cities";
import { companyFor } from "../data/companies";
import { moveTo, previewMove } from "./location";
import { WELFARE } from "../data/economy";
import {
  addWin, bossChange, bossOf, bossStyle, ensureWork, ensureWorkplace, fullTime, hasBenefit, rel, satWord, STYLE, styleOf, weeklyHours,
} from "./workplace";

// The decisions a working life puts in front of you, and what you can do about the job itself.
// The state they act on is in workplace.ts; the people (boss, mentor, rival, a laid-off friend) are in
// workPeople.ts. Every choice here costs something somewhere else: the pay is real, so are the hours
// and the person at home who sees them. Who your boss is decides how they take it.

export const first = (r: Relationship) => r.name.split(" ")[0];
export const money = (n: number) => `$${Math.round(n).toLocaleString()}`;
export const scale = (c: Character) => livingIndex(c.originRegion) * inflation(c);
export const pick = <T,>(xs: T[]): T => xs[Math.floor(random() * xs.length)];
export const hashOf = (s: string): number => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };

export const withResult = (result: { text: string }, cs: EventChoice[]): EventChoice[] => cs.map((ch) => ({ ...ch, resultText: () => result.text }));

export function scene(id: string, text: string, choices: EventChoice[], who?: string): LifeEvent {
  return { id: uid(id), minAge: 0, maxAge: 999, who, logText: () => "", text: () => text, choices };
}

// time off while you're on leave, by country (a fraction of your pay)
const LEAVE_PAY: Record<string, number> = { us: 0.3, uk: 0.5, canada: 0.55, australia: 0.5, germany: 0.7, france: 0.7, japan: 0.6, southkorea: 0.6, brazil: 0.5, mexico: 0.4, india: 0.3, nigeria: 0.3 };
export const leavePay = (c: Character): number => LEAVE_PAY[c.originRegion ?? "us"] ?? 0.4;

// ------------------------------------------------------------------ the person at home

type Change = "pay" | "hours" | "move" | "quit" | "home" | "leave";

/** How the person you live with takes a change at work. Their values decide it; the numbers are in the union. */
export function partnerReacts(c: Character, change: Change): string {
  const m = partnerNow(c);
  if (!m || ageOf(c, m) < 18) return "";
  const u = ensureUnion(c, m);
  if (!u || u.sep) return "";
  const p = personaOf(m);
  const has = (v: Value) => p.values.includes(v);
  const n = first(m);
  switch (change) {
    case "pay":
      if (has("money") || has("ambition")) { u.close = clamp(u.close + 2); return ` ${n} is proud, and doing the sums out loud.`; }
      return "";
    case "hours":
      if (has("family") || has("fun") || has("freedom")) { addIssue(m, "hours", c.age, 1); u.close = clamp(u.close - 2); return ` ${n} says "that's fine" in a way that means it isn't.`; }
      return "";
    case "move":
      if (has("family") || has("loyalty")) { addIssue(m, "uprooted", c.age, 2); u.close = clamp(u.close - 4); return ` ${n} will come, and has gone very quiet about it.`; }
      if (has("ambition") || has("freedom")) { u.close = clamp(u.close + 3); return ` ${n} was packing before you finished the sentence.`; }
      return "";
    case "quit":
      if (has("money") || p.temper === "anxious") { addIssue(m, "money", c.age, 2); u.close = clamp(u.close - 4); return ` ${n} did the sums and didn't like them.`; }
      if (has("freedom") || has("fun")) { u.close = clamp(u.close + 2); return ` ${n} looks relieved, and a little envious.`; }
      return "";
    case "home":
      u.close = clamp(u.close + 3);
      easeIssue(m, "hours", 1);
      return ` ${n} noticed that you were there.`;
    case "leave":
      u.close = clamp(u.close + 3);
      return ` ${n} will remember that you were home for it.`;
  }
}

// ------------------------------------------------------------------ the next step up

// A promotion is a deal, not a number: the title comes with hours, sometimes a move, and a person who
// would rather you said yes (or no). The rival, if there is one, is in this room too.
function promoOffer(c: Character, world: WorldState, d: { id: string }): LifeEvent | null {
  const j = c.job;
  const chk = promoCheck(c, world);
  if (!j || !fullTime(c) || !chk.canRise) return null;
  const wp = ensureWorkplace(c)!;
  const boss = bossOf(c);
  const style = bossStyle(c);
  const next = chk.next ?? "the next step";
  const done = (cc: Character) => finishDecision(cc, d.id);
  const rung = (j.rung ?? 0) + 1;
  const hrsUp = rung >= 3;
  const dests = CITIES.filter((x) => x.region === (c.originRegion ?? "us") && x.key !== cityOf(c).key && j.field && x.strengths.includes(j.field));
  const big = j.company?.size === "Large company" || j.company?.size === "Corporation";
  const dest: City | undefined = big && rung >= 3 && hashOf(`${j.title}|${c.age}|reloc`) % 100 < 28 ? dests[hashOf(`${c.age}|${j.title}`) % Math.max(1, dests.length)] : undefined;
  const result = { text: "" };
  const lines: string[] = [];
  const intro = boss
    ? style === "backer" ? `${first(boss)} calls you in and shuts the door, which is how you know it's good. "It's yours if you want it. I put your name forward in September and I'd do it again."`
      : style === "credit-taker" ? `${first(boss)} calls you in, beaming, as though ${first(boss)} had done it. "I've been telling them for months you were ready."`
      : style === "micromanager" ? `${first(boss)} slides a printed offer across the desk with the key terms highlighted. "Read all of it. Ask me anything."`
      : style === "volatile" ? `${first(boss)} is in a good mood today, which you've learned to take as a gift. "They've approved it. Don't make me regret it."`
      : style === "hands-off" ? `${first(boss)} sends an email with the subject line "Good news" and nothing else of note.`
      : `${first(boss)} tells you straight: "You've earned it. Here's what it comes with."`
    : "You've been called in. It's good news.";
  const rival = rel(c, wp.rival);
  const text = `${intro} It's ${next}, at about ${money(chk.nextSalary ?? 0)} a year.${hrsUp ? " It comes with more hours, more people and more to answer for." : ""}${dest ? ` The role is in ${dest.name}.` : ""}${rival && wp.contest ? ` ${first(rival)} wanted this too, and everyone knows it.` : ""}`;
  const finish = (cc: Character, extra = 0): string => {
    const old = cc.job?.title ?? "";
    promote(cc);
    const jj = cc.job!;
    if (extra) jj.salary = Math.round(jj.salary * (1 + extra));
    const w = ensureWorkplace(cc);
    if (w) { w.raised = cc.age; w.contest = undefined; w.passed = undefined; if ((jj.rung ?? 0) >= 3) w.stretch = cc.age; }
    addWin(cc, `Made ${jj.title}`);
    remember(cc, `promoted_${jj.rung}`, `Promoted to ${jj.title}.`, "Work", { unique: true });
    void old;
    return `You're ${jj.title} now.`;
  };
  const choices: EventChoice[] = [];
  if (dest) {
    const pre = previewMove(c, dest);
    const free = hasBenefit(j, "Relocation help");
    choices.push({
      label: `Take it and move to ${dest.name}`, sublabel: free ? "The company pays for the move" : money(pre.cost), tone: "good", disabled: !!pre.blocked && !free,
      effect: (cc) => {
        done(cc);
        if (free) cc.money += pre.cost;
        const ok = moveTo(cc, dest);
        const note = ok ? "" : " The move itself fell through, and so did the move.";
        result.text = (ok ? finish(cc, 0.04) : "You couldn't make the move work.") + note + partnerReacts(cc, "move") + partnerReacts(cc, "pay");
      },
    });
    choices.push({
      label: "Ask to do it from here", sublabel: "They'd have to bend",
      effect: (cc) => {
        done(cc);
        const p = style === "backer" ? 0.6 : style === "fair" ? 0.5 : style === "hands-off" ? 0.5 : style === "micromanager" ? 0.1 : 0.25;
        if (random() < p) { const w = ensureWorkplace(cc); result.text = finish(cc) + " They agreed to it from where you are."; if (w) w.flex = "remote"; result.text += partnerReacts(cc, "pay"); }
        else { const w = ensureWorkplace(cc); if (w) w.passed = cc.age; if (cc.job) cc.job.rapport = clamp((cc.job.rapport ?? 50) - 6); result.text = "They said the role needs to be where the team is. The offer went to someone who'd move."; }
      },
    });
  } else {
    choices.push({
      label: "Take it", sublabel: hrsUp ? "More hours come with it" : undefined, tone: "good",
      effect: (cc) => { done(cc); result.text = finish(cc) + (hrsUp ? partnerReacts(cc, "hours") : "") + partnerReacts(cc, "pay"); if (cc.job) cc.stress = clamp((cc.stress ?? 25) + (hrsUp ? 4 : 1)); },
    });
    choices.push({
      label: "Negotiate", sublabel: "Ask for more",
      effect: (cc) => {
        done(cc);
        const jj = cc.job!;
        const w = ensureWork(cc);
        const p = clamp(0.3 + (w.rep - 50) / 150 + ((jj.perf ?? 60) - 70) / 200 + (style === "backer" ? 0.15 : style === "fair" ? 0.08 : style === "credit-taker" || style === "volatile" ? -0.08 : 0), 0.12, 0.85);
        if (random() < p) { result.text = finish(cc, 0.07) + " You asked for more and got it. They respect that." + partnerReacts(cc, "pay"); jj.rapport = clamp((jj.rapport ?? 50) + 2); }
        else if (random() < 0.7) { jj.rapport = clamp((jj.rapport ?? 50) - 5); result.text = finish(cc) + " The mood cooled when you asked for more. You got the title and nothing extra."; }
        else { const wpp = ensureWorkplace(cc); if (wpp) wpp.passed = cc.age; jj.rapport = clamp((jj.rapport ?? 50) - 8); cc.yearLog.push("You pushed too hard in the negotiation. The offer went to someone more agreeable."); result.text = "You pushed, and they decided they'd rather not. The offer went to someone more agreeable."; changeStat(cc, "happiness", -5, "Overplaying it"); }
      },
    });
    if (hrsUp) {
      choices.push({
        label: "Take it, on your terms", sublabel: "A capped week",
        effect: (cc) => {
          done(cc);
          const p = style === "backer" || style === "fair" ? 0.7 : style === "hands-off" ? 0.55 : style === "micromanager" ? 0.2 : 0.3;
          const w = ensureWorkplace(cc);
          result.text = finish(cc);
          if (random() < p) { if (w) { w.flex = "hours"; w.stretch = undefined; } result.text += " And they agreed to a week you control." + partnerReacts(cc, "home"); }
          else { if (cc.job) cc.job.rapport = clamp((cc.job.rapport ?? 50) - 2); result.text += " They wouldn't put the hours in writing." + partnerReacts(cc, "hours"); }
        },
      });
    }
  }
  choices.push({
    label: "Not this one", sublabel: "Stay as you are",
    effect: (cc) => {
      done(cc);
      const jj = cc.job!;
      const w = ensureWork(cc);
      w.noThanks = cc.age;
      cc.promoAsked = cc.age;
      const wpp = ensureWorkplace(cc);
      if (wpp) wpp.contest = undefined;
      jj.rapport = clamp((jj.rapport ?? 50) - (style === "credit-taker" || style === "volatile" ? 6 : 2));
      jj.perf = clamp((jj.perf ?? 60) + 3);
      cc.stress = clamp((cc.stress ?? 25) - 4);
      w.burn = clamp(w.burn - 8);
      changeStat(cc, "happiness", 3, "Choosing your own pace");
      result.text = `You told them you were happy where you are.${style === "credit-taker" || style === "volatile" ? ` ${boss ? first(boss) : "They"} didn't take it well.` : ""}` + partnerReacts(cc, "home");
    },
  });
  for (const ch of choices) ch.resultText = () => result.text;
  return scene("wkpromo", text, choices, boss?.id);
}

registerDecision("wkPromo", (c, world, d) => {
  const wp = ensureWorkplace(c);
  if (!wp) return null;
  const riv = rel(c, wp.contest?.with);
  if (!wp.contest || !riv) return promoOffer(c, world, d);
  // two of you wanted this: it's decided in a room you aren't in
  const j = c.job!;
  const result = { text: "" };
  const yours = (j.perf ?? 55) * 0.5 + ensureWork(c).rep * 0.3 + (j.rapport ?? 50) * 0.2 + (wp.contest.play === "work" ? 6 : wp.contest.play === "team" ? 3 : wp.contest.play === "undercut" ? 8 : -30);
  const rp = personaOf(riv);
  const theirs = 58 + (rp.values.includes("ambition") ? 8 : 0) + (riv.level < 30 ? 0 : 0) + randomInt(-4, 4);
  const p = clamp(0.5 + (yours - theirs) / 100, 0.12, 0.88);
  const n = first(riv);
  const text = `The decision came down to two people: you and ${n}. You find out the way you find out everything here, in a corridor, a day after it was decided.`;
  return scene("wkcontest", text, [{
    label: "Go in and hear it", tone: "default",
    effect: (cc) => {
      const w = ensureWorkplace(cc)!;
      const play = w.contest?.play ?? "work";
      if (play !== "concede" && random() < p) {
        finishDecision(cc, d.id);
        riv.level = clamp(riv.level + (play === "team" ? 6 : play === "undercut" ? -6 : -2));
        result.text = `It was you. ${n} shook your hand and meant most of it.`;
        const next = promoOffer(cc, world, { id: "n/a" });
        return next ?? undefined;
      }
      finishDecision(cc, d.id);
      w.passed = cc.age;
      w.contest = undefined;
      if (cc.job) cc.job.rapport = clamp((cc.job.rapport ?? 50) - (play === "concede" ? 0 : 4));
      if (play === "concede") {
        riv.level = clamp(riv.level + 8);
        tell(riv, cc.age, "stood_aside", "You stood aside so they could have it.", 4);
        w.mentor = riv.id; w.rival = undefined; (w.beats ??= []).push("mentoring");
        result.text = `It was ${n}, as you'd planned. ${n} found you afterwards and said very little and meant all of it. You've got a friend in the building who'll remember.`;
      } else if (random() < 0.5) {
        riv.job = "Manager";
        cc.yearLog.push(`${n} got the step you wanted, and now sits above you.`);
        bossChange(cc, "rival");
        result.text = `It was ${n}. And with the new title ${n} is, from Monday, your boss.`;
        changeStat(cc, "happiness", -6, "Passed over by a rival");
      } else {
        riv.level = clamp(riv.level - 4);
        tell(riv, cc.age, "beat_me", "They won the step you both wanted.", -1);
        result.text = `It was ${n}. You were told you were close, which is a thing people say.`;
        changeStat(cc, "happiness", -5, "Passed over");
        cc.yearLog.push(`You were passed over for promotion. ${n} got it.`);
      }
      return undefined;
    },
    resultText: () => result.text,
  }], riv.id);
});

// ------------------------------------------------------------------ somebody else wants you

type Offer = { company: ReturnType<typeof companyFor>; mult: number; hrs: number; via?: string; city?: string };

function offerFor(c: Character, d: { id: string; data?: Record<string, unknown> }): Offer | null {
  const j = c.job;
  if (!j) return null;
  const w = ensureWork(c);
  const seed = `${c.avatarSeed ?? 0}|${c.age}|offer|${j.title}`;
  const h = hashOf(seed);
  const company = companyFor(j.field ?? "Office & Admin", c.originRegion, seed, j.baseTitle ?? j.title);
  const mult = 1.06 + Math.max(0, w.rep - 50) / 220 + ((h % 100) / 100) * 0.1;
  const hrs = (j.hours ?? 40) + ([-4, 0, 0, 4, 8][h % 5]);
  const via = typeof d.data?.via === "string" ? d.data.via : undefined;
  return { company, mult, hrs, via };
}

registerDecision("wkOffer", (c, world, d) => {
  const j = c.job;
  const offer = offerFor(c, d);
  if (!j || !offer || !fullTime(c)) return null;
  const wp = ensureWorkplace(c)!;
  const w = ensureWork(c);
  const result = { text: "" };
  const done = (cc: Character) => finishDecision(cc, d.id);
  const boss = bossOf(c);
  const style = bossStyle(c);
  const co = offer.company;
  const via = rel(c, offer.via);
  const pay = salaryNow(c, world, { ...j, salary: Math.round(j.salary * offer.mult) });
  const they = via ? `${first(via)}, who left last spring, calls: "We're hiring, and I want somebody I trust."` : `A recruiter calls, then messages, then calls again. Your name came up, and what's said about you is better than you'd have guessed.`;
  const text = `${they} ${co.name} (${co.size.toLowerCase()}) would pay about ${money(pay)} a year${offer.hrs !== (j.hours ?? 40) ? `, ${offer.hrs > (j.hours ?? 40) ? "for a longer week" : "for a shorter week"} (${offer.hrs} hours)` : ""}. ${co.culture} ${co.commute}.`;
  return scene("wkoffer", text, withResult(result, [
    {
      label: "Take the job", sublabel: `${money(pay)} a year`, tone: "good",
      effect: (cc) => {
        done(cc);
        const old = cc.job!;
        const hist = (cc.jobHistory ??= []);
        const open = hist.slice().reverse().find((x) => x.to === -1);
        if (open) open.to = cc.age;
        const from = old.company?.name ?? "your old employer";
        cc.job = { ...old, salary: Math.round(old.salary * offer.mult), company: co, hours: offer.hrs, perf: 60, rapport: 50, since: cc.age, pip: false, wp: undefined };
        hist.push({ title: cc.job.title, company: co.name, from: cc.age, to: -1 });
        refreshCoworkers(cc);
        ensureWorkplace(cc);
        ensureWork(cc).rep = clamp(ensureWork(cc).rep + 2);
        cc.stress = clamp((cc.stress ?? 25) + 3);
        addWin(cc, `Left ${from} for ${co.name}`);
        remember(cc, "switched_job", `Left ${from} for ${co.name}.`, "Work", { unique: false, who: undefined });
        cc.yearLog.push(`You moved to ${co.name} on ${money(salaryNow(cc, world))} a year.`);
        result.text = `New badge, new desk, new people. You start Monday.${offer.hrs > (old.hours ?? 40) ? partnerReacts(cc, "hours") : ""}${partnerReacts(cc, "pay")}`;
        if (via) { via.level = clamp(via.level + 10); tell(via, cc.age, "brought_you_in", "You came when they asked.", 3); }
      },
    },
    {
      label: "Use it to negotiate", sublabel: "Make them name a number",
      effect: (cc) => {
        done(cc);
        const jj = cc.job!;
        const p = clamp(0.32 + (w.rep - 50) / 120 + (style === "backer" ? 0.18 : style === "fair" ? 0.1 : style === "micromanager" ? -0.05 : style === "volatile" || style === "credit-taker" ? -0.12 : 0), 0.08, 0.85);
        if (random() < p) {
          const up = 1.07 + random() * 0.07;
          jj.salary = Math.round(jj.salary * up);
          if (ensureWorkplace(cc)) ensureWorkplace(cc)!.raised = cc.age;
          cc.yearLog.push("Your employer matched enough to keep you.");
          result.text = `${boss ? first(boss) : "Your boss"} went quiet, made a call, and came back with a number. You stayed, and they know what it took.`;
        } else {
          jj.rapport = clamp((jj.rapport ?? 50) - 6);
          wp.looking = cc.age;
          result.text = `${boss ? first(boss) : "Your boss"} heard "I have an offer" and stopped hearing anything after it. They'll be watching for your next move now.`;
        }
      },
    },
    {
      label: "Not interested", sublabel: "You're where you want to be",
      effect: (cc) => { done(cc); const jj = cc.job; if (jj) jj.rapport = clamp((jj.rapport ?? 50) + 2); wp.looking = undefined; result.text = "You said thanks, and meant no. Loyalty is a quiet kind of capital."; },
    },
  ]), via?.id ?? boss?.id);
});

// ------------------------------------------------------------------ restless

registerDecision("wkRestless", (c, _world, d) => {
  const j = c.job;
  if (!j || !fullTime(c)) return null;
  const wp = ensureWorkplace(c)!;
  const boss = bossOf(c);
  const style = bossStyle(c);
  const result = { text: "" };
  const done = (cc: Character) => finishDecision(cc, d.id);
  const top = (wp.why ?? []).filter((x) => x.startsWith("-")).slice(0, 2).map((x) => x.slice(2).toLowerCase());
  const text = `You've stopped noticing the building and started noticing the clock. ${top.length ? `If you're honest it's ${top.join(" and ")}.` : "It's nothing you could name, which is worse."} The Sunday-evening feeling now starts on Saturday.`;
  const cost = Math.round(courseCost(c) * (hasBenefit(j, "Training budget") || hasBenefit(j, "Training programmes") || hasBenefit(j, "Learning stipend") ? 0.5 : 1));
  const talkP = style === "backer" || style === "fair" ? 0.7 : style === "hands-off" ? 0.55 : style === "credit-taker" ? 0.25 : style === "micromanager" ? 0.3 : 0.25;
  return scene("wkrestless", text, withResult(result, [
    {
      label: "Tell your boss what's wrong", sublabel: boss ? STYLE[styleOf(boss)].word : "Straight talk", tone: "good",
      effect: (cc) => {
        done(cc);
        const jj = cc.job!;
        const w2 = ensureWorkplace(cc)!;
        if (random() < talkP) {
          if (weeklyHours(cc) >= 48) { w2.flex = "hours"; result.text = `${boss ? first(boss) : "They"} listened, and a week later your hours were in writing. It isn't everything. It's something real.`; }
          else { jj.salary = Math.round(jj.salary * 1.05); w2.raised = cc.age; result.text = `${boss ? first(boss) : "They"} listened, said it was fair, and found you five percent. It's not the whole answer. It's an answer.`; }
          jj.rapport = clamp((jj.rapport ?? 50) + 4);
        } else {
          jj.rapport = clamp((jj.rapport ?? 50) - (style === "volatile" ? 8 : 3));
          result.text = style === "volatile" ? `${boss ? first(boss) : "They"} heard "unhappy" as "disloyal". You'll be walking carefully for a while.` : `${boss ? first(boss) : "They"} nodded all the way through, and nothing changed. You've said it now, so at least that's done.`;
        }
        w2.low = 0;
      },
    },
    {
      label: "Start looking, quietly", sublabel: "Update the CV, call people",
      effect: (cc) => {
        done(cc);
        const w2 = ensureWorkplace(cc)!;
        w2.looking = cc.age;
        cc.network = clamp((cc.network ?? 0) + 8);
        cc.stress = clamp((cc.stress ?? 25) + 2);
        w2.low = 0;
        result.text = "You started answering recruiters instead of ignoring them. Just knowing there's a door makes the room lighter.";
      },
    },
    {
      label: "Retrain for something else", sublabel: money(cost), disabled: c.money < cost || c.courseAge === c.age,
      effect: (cc) => {
        done(cc);
        if (cc.courseAge !== cc.age && cc.money >= cost) { cc.courseAge = cc.age; cc.money -= cost; cc.courseBoost = 8; changeStat(cc, "smarts", 1, "Retraining"); }
        const w2 = ensureWorkplace(cc)!;
        w2.looking = cc.age; w2.low = 0;
        cc.network = clamp((cc.network ?? 0) + 4);
        result.text = "Evenings turned into something with a point to them. You're not out of the building yet, but you're no longer only in it.";
      },
    },
    {
      label: "Walk out", sublabel: "No plan", tone: "danger",
      effect: (cc) => {
        done(cc);
        const jj = cc.job!;
        const title = jj.title;
        quitWork(cc, "fulltime");
        const w = ensureWork(cc);
        w.burn = clamp(w.burn - 25);
        cc.stress = clamp((cc.stress ?? 25) - 12);
        changeStat(cc, "happiness", 6, "Walking out");
        remember(cc, "walked_out", `Walked out of a ${title} job with no plan.`, "Work", { unique: false });
        result.text = "You took your things in a box that wasn't quite big enough, and the lift ride down was the lightest you'd felt in months." + partnerReacts(cc, "quit");
      },
    },
    {
      label: "Ride it out", sublabel: "It might pass",
      effect: (cc) => { done(cc); const w2 = ensureWorkplace(cc); if (w2) w2.low = 1; changeStat(cc, "happiness", -2, "Not dealing with it"); result.text = "You decided to wait. Waiting is a decision too, and it has a bill."; },
    },
  ]), boss?.id);
});

// ------------------------------------------------------------------ the edge

registerDecision("wkBurnout", (c, _world, d) => {
  const j = c.job;
  const w = ensureWork(c);
  if (!j || !fullTime(c)) return null;
  const boss = bossOf(c);
  const style = bossStyle(c);
  const result = { text: "" };
  const done = (cc: Character) => finishDecision(cc, d.id);
  const text = `It isn't one thing. It's the alarm, and the lift, and the screen, and a flat grey feeling where the job used to be. This morning you got as far as the car park and could not make your hand open the door. Your body has decided the grind is over, whether you have or not.`;
  const pay = leavePay(c);
  return scene("wkburnout", text, withResult(result, [
    {
      label: "Take medical leave", sublabel: `About ${Math.round(pay * 100)}% pay for the year`, tone: "good",
      effect: (cc) => {
        done(cc);
        const w2 = ensureWork(cc);
        w2.leave = { kind: "medical", since: cc.age, pay };
        w2.burn = 30;
        cc.stress = clamp((cc.stress ?? 25) - 20);
        changeStat(cc, "health", 6, "Rest");
        changeStat(cc, "happiness", 4, "Rest");
        cc.workMode = "steady";
        const jj = cc.job!;
        const s = style;
        jj.rapport = clamp((jj.rapport ?? 50) + (s === "backer" || s === "fair" ? 3 : s === "volatile" ? -8 : s === "micromanager" || s === "credit-taker" ? -3 : 0));
        remember(cc, "burnout", "Burned out and had to stop.", "Work", { unique: false });
        result.text = `A doctor wrote the word you couldn't say. ${boss ? `${first(boss)} ${s === "volatile" ? "took it as a personal insult" : s === "backer" || s === "fair" ? "told you to take as long as you needed and meant it" : "said all the right things in a flat voice"}.` : ""} You slept until noon for a week.${partnerReacts(cc, "home")}`;
      },
    },
    {
      label: "Cut right back", sublabel: "A shorter week, ten percent less pay",
      effect: (cc) => {
        done(cc);
        const jj = cc.job!;
        jj.salary = Math.round(jj.salary * 0.9);
        const wp = ensureWorkplace(cc); if (wp) wp.flex = "hours";
        cc.workMode = "coast";
        ensureWork(cc).burn = 45;
        cc.stress = clamp((cc.stress ?? 25) - 10);
        result.text = "You asked for a normal week and took the pay cut that came with it. Thursday nights have light in them again." + partnerReacts(cc, "home");
      },
    },
    {
      label: "Push through", sublabel: "Something has to give", tone: "danger",
      effect: (cc) => {
        done(cc);
        changeStat(cc, "health", -8, "Burnout");
        changeStat(cc, "happiness", -7, "Burnout");
        if (cc.job) cc.job.perf = clamp((cc.job.perf ?? 60) - 12);
        ensureWork(cc).burn = 80;
        const m = partnerNow(cc);
        if (m) { const u = ensureUnion(cc, m); if (u) { u.close = clamp(u.close - 3); addIssue(m, "illness", cc.age, 1); } }
        result.text = "You ran on coffee and spite. People noticed, and so did your body.";
      },
    },
    {
      label: "Walk away from it", sublabel: "Resign", tone: "danger",
      effect: (cc) => {
        done(cc);
        const title = cc.job?.title ?? "job";
        quitWork(cc, "fulltime");
        ensureWork(cc).burn = 35;
        cc.stress = clamp((cc.stress ?? 25) - 15);
        changeStat(cc, "health", 4, "Rest");
        remember(cc, "burnout", `Burned out and left a ${title} job.`, "Work", { unique: false });
        result.text = "You resigned by email at 3 a.m. and slept through the reply." + partnerReacts(cc, "quit");
      },
    },
  ]), boss?.id);
  void w;
});

// ------------------------------------------------------------------ the whispers

registerDecision("wkWarning", (c, world, d) => {
  const j = c.job;
  if (!j || !fullTime(c)) return null;
  const wp = ensureWorkplace(c)!;
  const mentor = rel(c, wp.mentor);
  const boss = bossOf(c);
  const style = bossStyle(c);
  const result = { text: "" };
  const done = (cc: Character) => finishDecision(cc, d.id);
  const sev = Math.round((salaryNow(c, world, j) * Math.min(52, (WELFARE[c.originRegion ?? "us"].severanceWeeks) * Math.max(1, c.age - (j.since ?? c.age)))) / 52);
  const text = `There are whispers of redundancies at ${j.company?.name ?? "work"}. Nobody will say anything official, and everyone is watching everyone else.${mentor ? ` ${first(mentor)} catches your eye by the printer and says only: "Keep your head up. I'll listen for you."` : ""}`;
  const safe = (cc: Character, p: number) => { if (random() < p + (mentor ? 0.12 : 0) + (style === "backer" ? 0.12 : 0)) { const w2 = ensureWorkplace(cc); if (w2) w2.protect = cc.age; } };
  return scene("wkwarning", text, withResult(result, [
    {
      label: "Quietly look around", sublabel: "Be ready either way",
      effect: (cc) => { done(cc); const w2 = ensureWorkplace(cc)!; w2.looking = cc.age; cc.network = clamp((cc.network ?? 0) + 8); cc.stress = clamp((cc.stress ?? 25) + 3); result.text = "You updated the CV on your lunch break and answered a recruiter you'd been ignoring."; },
    },
    {
      label: "Make yourself indispensable", sublabel: "Hours and visibility",
      effect: (cc) => { done(cc); const jj = cc.job!; jj.perf = clamp((jj.perf ?? 60) + 6); const w2 = ensureWork(cc); w2.burn = clamp(w2.burn + 6); cc.stress = clamp((cc.stress ?? 25) + 6); safe(cc, 0.3); result.text = "You volunteered for everything. You stopped taking lunch."; },
    },
    {
      label: "Ask what a package would look like", sublabel: `About ${money(Math.round(sev * 1.4))}`, tone: "danger",
      effect: (cc) => {
        done(cc);
        const extra = Math.round(sev * 0.4);
        cc.yearLog.push(`${j.company?.name ?? "Your employer"} announced redundancies and your role was one of them.`);
        loseJob(cc, "laidoff", world);
        cc.money += extra;
        result.text = `You took the package and the open road. They were happy to see the line item gone.${partnerReacts(cc, "quit")}`;
      },
    },
    {
      label: "Ask the union rep", sublabel: "Get it in writing", disabled: !c.inUnion,
      effect: (cc) => { done(cc); const w2 = ensureWorkplace(cc); if (w2) w2.protect = cc.age; result.text = "The rep got a promise in writing. Paper is its own kind of safety."; },
    },
    {
      label: "Carry on",
      effect: (cc) => { done(cc); safe(cc, 0.0); result.text = "There's nothing to do but wait."; },
    },
  ]), mentor?.id ?? boss?.id);
});

// ------------------------------------------------------------------ the baby

registerDecision("wkLeave", (c, _world, d) => {
  const j = c.job;
  if (!j || !fullTime(c)) return null;
  const baby = rel(c, typeof d.data?.babyId === "string" ? d.data.babyId : c.pendingBabyId);
  const boss = bossOf(c);
  const style = bossStyle(c);
  const m = partnerNow(c);
  const pay = leavePay(c);
  const w = ensureWork(c);
  const result = { text: "" };
  const done = (cc: Character) => finishDecision(cc, d.id);
  const text = `The baby is here, and the work email didn't get the memo. ${boss ? `${first(boss)} ${style === "backer" || style === "fair" ? "has already said to take what you need" : style === "volatile" || style === "credit-taker" ? "sent congratulations with the next quarter's targets attached" : "has asked, carefully, how long you'll be"}.` : ""} What do you do about work?`;
  const bond = (cc: Character, n: number) => { const b = rel(cc, baby?.id); if (b) b.level = clamp(b.level + n); };
  const rapport = (cc: Character, good: number, bad: number) => { const jj = cc.job; if (jj) jj.rapport = clamp((jj.rapport ?? 50) + (style === "backer" || style === "fair" ? good : style === "volatile" || style === "credit-taker" ? bad : 0)); };
  return scene("wkleave", text, withResult(result, [
    {
      label: "Take the full leave", sublabel: `About ${Math.round(pay * 100)}% pay for the year`, tone: "good",
      effect: (cc) => { done(cc); ensureWork(cc).leave = { kind: "parental", since: cc.age, pay }; bond(cc, 10); rapport(cc, 2, -5); cc.stress = clamp((cc.stress ?? 25) - 6); result.text = `You were home for the first year, with all of it that means.${partnerReacts(cc, "leave")}`; },
    },
    {
      label: "A few weeks, then back", sublabel: "Most of your pay",
      effect: (cc) => { done(cc); ensureWork(cc).leave = { kind: "parental", since: cc.age, pay: Math.min(1, 0.5 + pay * 0.5) }; bond(cc, 4); rapport(cc, 1, -2); result.text = `Six weeks, a sling, and a laptop you swore you wouldn't open.${partnerReacts(cc, "leave")}`; },
    },
    {
      label: "Straight back to work", sublabel: "Your full pay",
      effect: (cc) => {
        done(cc);
        bond(cc, -3);
        const jj = cc.job!; jj.perf = clamp((jj.perf ?? 60) + 3);
        if (m) { const u = ensureUnion(cc, m); if (u) { u.close = clamp(u.close - 3); addIssue(m, "kids", cc.age, 1); } }
        result.text = "You were back on the Monday. Everyone said they admired it. Nobody who loves you said it was a good idea.";
      },
    },
  ]), boss?.id);
  void w;
});

// ------------------------------------------------------------------ what you can do about the job

/** A real week off: rests you, costs a little, and the person at home gets some of you back. */
export function takeTimeOff(c: Character, world: WorldState): boolean {
  const w = ensureWork(c);
  if (!fullTime(c) || w.restAge === c.age) return false;
  const paid = hasBenefit(c.job, "Paid holidays");
  const cost = paid ? 0 : Math.round(salaryNow(c, world) * 0.03);
  w.restAge = c.age;
  c.money -= cost;
  w.burn = clamp(w.burn - (paid ? 26 : 16));
  c.stress = clamp((c.stress ?? 25) - 8);
  changeStat(c, "happiness", 3, "A proper break");
  const m = partnerNow(c);
  if (m) { const u = ensureUnion(c, m); if (u && !u.sep) { u.close = clamp(u.close + 2); } }
  c.yearLog.push(`You took a proper week off${cost ? ` (-${money(cost)} in lost pay)` : ", paid"}. Your phone stayed in a drawer.`);
  return true;
}

/** Ask for a week you control: work from home, or a capped number of hours. */
export function flexEvent(c: Character): LifeEvent | null {
  const j = c.job;
  const wp = ensureWorkplace(c);
  if (!j || !wp || !fullTime(c)) return null;
  if (c.work?.restAge === -1) return null;
  const boss = bossOf(c);
  const style = bossStyle(c);
  const result = { text: "" };
  const easy = hasBenefit(j, "Flexible shifts") ? 0.25 : 0;
  const p0 = (style === "backer" ? 0.55 : style === "fair" ? 0.45 : style === "hands-off" ? 0.5 : style === "micromanager" ? 0.1 : style === "volatile" ? 0.2 : 0.25) + easy + (ensureWork(c).rep - 50) / 300;
  const remoteField = ["Tech", "Finance & Business", "Office & Admin", "Creative & Media"].includes(j.field ?? "");
  const ask = (kind: "remote" | "hours") => (cc: Character): void => {
    const w = ensureWorkplace(cc)!;
    if (random() < clamp(p0 - (kind === "remote" && !remoteField ? 0.3 : 0), 0.05, 0.85)) {
      w.flex = kind;
      cc.stress = clamp((cc.stress ?? 25) - 4);
      result.text = kind === "remote" ? "They agreed to remote days. The commute is now eleven steps from the bed." : "They agreed to a week you control. It's in writing, which is the part that matters.";
    } else {
      if (cc.job) cc.job.rapport = clamp((cc.job.rapport ?? 50) - 4);
      result.text = `${boss ? first(boss) : "They"} said it "isn't how things work here". You've asked now, and they'll remember that you did.`;
    }
  };
  return scene("wkflex", `You ask ${boss ? first(boss) : "your boss"} for a different kind of week.`, withResult(result, [
    { label: "Work from home", sublabel: remoteField ? "No commute" : "Unlikely in this line of work", disabled: wp.flex === "remote", effect: ask("remote") },
    { label: "Cap your hours", sublabel: "A week you control", disabled: wp.flex === "hours", effect: ask("hours") },
    { label: "Never mind", effect: () => { result.text = "You decided not to push it."; } },
  ]), boss?.id);
}

export function retrain(c: Character): boolean { return takeCourse(c); }
void [yearsInRole, maxRung, satWord, pick];
