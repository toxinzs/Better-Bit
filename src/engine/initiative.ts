import { Character, EventChoice, LifeEvent, PersonGoal, Relationship } from "../types";
import { registerDecision, queueDecision, finishDecision } from "./decisionQueue";
import { addPerson } from "./people";
import { addNews } from "./relatives";
import { fillTokens } from "./conversations";
import { changeStat } from "./stats";
import { clamp, randomInt } from "./util";
import { first, grudgeOf, hasMem, memOf, money, recordToTimeline, settle, tell } from "./personMemory";

// People who start things (v2.14). Once a year, at most one person in your life comes to you
// with something of their own: they want what you owe them, they're sore about something you did,
// they're chasing a goal and need a hand, they're working against you, they have a scheme, or they
// want you to meet someone. All of it runs off what they remember about you (personMemory.ts), and
// every answer is remembered in turn. These are decisions (decisionQueue.ts): they outrank random
// events and are saved with the character.

const rel = (c: Character, id?: string) => c.relationships.find((x) => x.id === id);
const pick = <T,>(xs: T[]): T => xs[Math.floor(Math.random() * xs.length)];
const adultAge = (c: Character, r: Relationship) => c.age - (r.bornOffset ?? c.age - 30);
const stressUp = (c: Character, n: number) => {
  c.stress = clamp((c.stress ?? 25) + n);
};
const has = (r: Relationship, trait: string) => (r.traits ?? []).includes(trait);
const rounded = (n: number, step = 50) => Math.max(step, Math.round(n / step) * step);

// ---------------------------------------------------------------- goals

type GoalDef = { kind: string; texts: string[]; years: [number, number]; money: boolean; types: string[]; traits: string[]; minAge: number; maxAge: number };
export const GOALS: GoalDef[] = [
  { kind: "business", texts: ["open a café", "start a landscaping company", "launch a food truck", "open a barbershop", "start a small design studio", "open a bike repair shop"], years: [2, 4], money: true, types: ["friend", "sibling", "child"], traits: ["adventurous", "competitive", "stubborn"], minAge: 23, maxAge: 55 },
  { kind: "house", texts: ["buy a first home", "put down a deposit on a house"], years: [2, 5], money: true, types: ["friend", "sibling", "child"], traits: ["frugal", "patient", "private"], minAge: 24, maxAge: 52 },
  { kind: "degree", texts: ["go back to school", "finish their degree", "retrain as a nurse"], years: [2, 4], money: false, types: ["friend", "sibling", "child", "coworker"], traits: ["curious", "patient", "anxious"], minAge: 20, maxAge: 50 },
  { kind: "move", texts: ["move across the country", "move abroad for a fresh start"], years: [1, 2], money: false, types: ["friend", "sibling", "child"], traits: ["adventurous", "dramatic", "curious"], minAge: 20, maxAge: 50 },
  { kind: "career", texts: ["change careers", "go for a management job", "get out of their dead-end job"], years: [1, 3], money: false, types: ["friend", "sibling", "coworker", "child"], traits: ["competitive", "curious", "stubborn"], minAge: 22, maxAge: 55 },
];
const goalDef = (kind: string) => GOALS.find((g) => g.kind === kind);

function maybeSetGoal(c: Character, r: Relationship): void {
  if (r.goal || r.status === "estranged" || r.blocked) return;
  const age = adultAge(c, r);
  const options = GOALS.filter((g) => g.types.includes(r.type) && age >= g.minAge && age <= g.maxAge);
  if (options.length === 0 || Math.random() > 0.05) return;
  const weighted = options.flatMap((g) => Array(1 + (g.traits.some((t) => has(r, t)) ? 2 : 0)).fill(g) as GoalDef[]);
  const g = pick(weighted);
  const goal: PersonGoal = { kind: g.kind, since: c.age, years: randomInt(g.years[0], g.years[1]), text: pick(g.texts) };
  r.goal = goal;
  addNews(c, "milestone", r, `${first(r)} has been talking about wanting to ${goal.text}.`);
}

function tickGoal(c: Character, r: Relationship): void {
  const g = r.goal;
  if (!g || c.age - g.since < g.years) return;
  const def = goalDef(g.kind);
  const n = first(r);
  let p = 0.5 + ((r.wealth ?? 50) - 50) / 300 + (g.help === "backed" ? 0.2 : g.help === "refused" ? -0.05 : 0) + (g.stake ? 0.05 : 0);
  if (has(r, "stubborn") || has(r, "patient")) p += 0.05;
  if (has(r, "anxious")) p -= 0.05;
  r.goal = undefined;
  if (Math.random() < p) {
    r.wealth = clamp((r.wealth ?? 50) + 8);
    addNews(c, "milestone", r, `${n} did it: ${n} managed to ${g.text}.`, true);
    if (g.kind === "business") r.job = "Business owner";
    if (g.kind === "career") r.job = "Manager";
    if (g.stake) {
      const payout = Math.round((g.stake * (1.3 + Math.random() * 1.5)) / 10) * 10;
      c.money += payout;
      c.yearLog.push(`${n}'s plan worked out. Your ${money(g.stake)} stake paid ${money(payout)}.`);
      tell(r, c.age, "backed_paid", `You backed them and it paid off.`, 3);
      recordToTimeline(c, r, "backed_friend", `Backed ${n}'s plan with ${money(g.stake)} and it paid ${money(payout)}.`, "Money");
    } else if (g.help === "backed") {
      c.yearLog.push(`${n} said it wouldn't have happened without you.`);
      r.level = clamp(r.level + 8);
      tell(r, c.age, "backed_paid", `You were there when they went for it.`, 3);
    } else if (g.help === "refused") {
      tell(r, c.age, "snubbed", `They did it without you, and they remember you didn't believe in them.`, -2);
    }
  } else {
    r.wealth = clamp((r.wealth ?? 50) - 6);
    addNews(c, "milestone", r, `${n}'s plan to ${g.text} fell through.`);
    if (g.stake) {
      c.yearLog.push(`${n}'s plan to ${g.text} collapsed. Your ${money(g.stake)} stake is gone.`);
      tell(r, c.age, "backed_lost", `Your stake in their plan was lost, and they feel awful about it.`, 1);
    }
  }
  void def;
}

// ---------------------------------------------------------------- the yearly tick

function activityLastYear(c: Character, r: Relationship): number {
  if (!r.yr || r.yr.age !== c.age - 1) return 0;
  return Object.values(r.yr.n).reduce((a, b) => a + b, 0);
}

const INIT_KINDS = ["pCollect", "pDeadbeat", "pGrudge", "pGoalAsk", "pRival", "pScheme", "pIntro"];
const pendingInitiative = (c: Character) => (c.decisions ?? []).some((d) => INIT_KINDS.includes(d.kind));
const queued = (c: Character, kind: string, relId: string) => (c.decisions ?? []).some((d) => d.kind === kind && d.relId === relId);

export function tickMinds(c: Character): void {
  const people = c.relationships.filter((r) => r.alive && !r.hidden && r.type !== "teacher" && r.type !== "classmate");

  for (const r of people) {
    const n = first(r);
    const news = (c.yearNews ?? []).filter((x) => x.relId === r.id);
    const act = activityLastYear(c, r);

    // what they noticed about whether you showed up
    if (r.level >= 50 && ["partner", "mother", "father", "sibling", "child", "friend"].includes(r.type)) {
      for (const item of news) {
        if (item.kind === "wedding" || item.kind === "baby") {
          if (act === 0) { if (!hasMem(r, "missed")) tell(r, c.age, "missed", `You weren't there for the big news (${item.kind === "wedding" ? "their wedding" : "their baby"}).`, -2); }
          else tell(r, c.age, "there", `You were around when they had good news.`, 1);
        } else if (item.kind === "health" && r.type !== "coworker") {
          if (act === 0) { if (!hasMem(r, "missed")) tell(r, c.age, "missed", `You weren't there when they were ill.`, -2); }
          else tell(r, c.age, "there", `You were there when they were ill.`, 2);
        }
      }
    }

    // money between you
    const ledger = r.ledger ?? 0;
    if (ledger < -50 && !hasMem(r, "owing")) tell(r, c.age, "owing", `You borrowed ${money(-ledger)} from them.`, -0.5);
    if (ledger >= 0 && hasMem(r, "owing")) {
      settle(r, "owing", "stiffed");
      r.owedStrikes = 0;
    }

    // rivals keep it up, then it fades
    if (r.rival) {
      if (c.age - r.rival.since >= 5 && Math.random() < 0.3) {
        r.rival = undefined;
        c.yearLog.push(`Whatever it was between you and ${n} has quietly burned out.`);
      } else if (Math.random() < 0.45) {
        r.level = clamp(r.level - 2);
        if (r.type === "coworker" && c.job) c.job.rapport = clamp((c.job.rapport ?? 50) - 2);
        c.yearLog.push(`${n} is still working against you. ${r.rival.why}`);
        stressUp(c, 2);
      }
    }

    // their own plans
    if (adultAge(c, r) >= 18) {
      tickGoal(c, r);
      maybeSetGoal(c, r);
    }
  }

  // ---- one thing a year ----
  if (c.age < 16 || c.initiativeAge === c.age || pendingInitiative(c)) return;
  const live = people.filter((r) => !r.blocked && r.status !== "estranged" && r.status !== "placed" && !r.order);
  const start = (kind: string, r: Relationship, data?: Record<string, unknown>) => {
    queueDecision(c, { kind, relId: r.id, data });
    c.initiativeAge = c.age;
  };

  // they want what they're owed
  for (const r of live) {
    const owing = memOf(r, "owing");
    if ((r.ledger ?? 0) < -100 && owing && c.age - owing.age >= 1 && Math.random() < 0.45 && !queued(c, "pCollect", r.id)) return start("pCollect", r);
  }
  // you're still waiting on theirs
  for (const r of live) {
    const lent = memOf(r, "lent");
    if ((r.ledger ?? 0) > 150 && lent && c.age - lent.age >= 3 && Math.random() < 0.3) return start("pDeadbeat", r);
  }
  // they haven't let something go
  for (const r of live) {
    const g = grudgeOf(r, c.age);
    if (g && g.kind !== "owing" && g.kind !== "stiffed" && r.level >= 25 && c.age - g.age >= 1 && Math.random() < 0.2 && !queued(c, "pGrudge", r.id)) {
      g.raised = c.age;
      return start("pGrudge", r, { kind: g.kind });
    }
  }
  // a goal they want help with
  for (const r of live) {
    if (r.goal && !r.goal.asked && r.level >= 35 && adultAge(c, r) >= 18 && Math.random() < 0.7) return start("pGoalAsk", r);
  }
  // the unprompted ones
  const adults = live.filter((r) => adultAge(c, r) >= 18 && c.age >= 18);
  const rivalPool = adults.filter((r) => !r.rival && ["coworker", "friend"].includes(r.type) && (r.level < 40 || ["competitive", "dramatic", "grumpy"].some((t) => has(r, t))) && r.level < 60);
  if (rivalPool.length && !people.some((r) => r.rival) && Math.random() < 0.03) {
    const r = pick(rivalPool);
    r.rival = { since: c.age, why: pick(RIVAL_WHY[r.type] ?? RIVAL_WHY.friend) };
    return start("pRival", r);
  }
  const schemePool = adults.filter((r) => r.level >= 40 && ["friend", "sibling", "coworker"].includes(r.type) && ["adventurous", "dramatic", "competitive", "flirty", "frugal"].some((t) => has(r, t)));
  if (schemePool.length && Math.random() < 0.05) return start("pScheme", pick(schemePool), { scheme: randomInt(0, SCHEMES.length - 1) });
  const introPool = adults.filter((r) => r.level >= 55 && (r.favor ?? 50) >= 50 && ["friend", "sibling", "coworker"].includes(r.type));
  if (introPool.length && Math.random() < 0.1) return start("pIntro", pick(introPool), { kind: randomInt(0, 1) });
}

const RIVAL_WHY: Record<string, string[]> = {
  coworker: ["They've been taking credit for your work.", "They keep telling the boss you're not pulling your weight.", "They're angling for your next promotion."],
  friend: ["They've been telling people your business.", "They keep trying to one-up you in front of everyone.", "They've turned the group against you a little."],
};

// they turn against you / a slip of the tongue turns a coworker into a rival
export function makeRival(r: Relationship, c: Character, why: string): void {
  if (!r.rival) r.rival = { since: c.age, why };
}

// ---------------------------------------------------------------- shared bits

function dodge(c: Character, r: Relationship, strikes: number): string {
  r.owedStrikes = (r.owedStrikes ?? 0) + strikes;
  tell(r, c.age, "stiffed", `You keep putting off paying back what you owe.`, -3);
  if ((r.owedStrikes ?? 0) >= 3) {
    r.status = "estranged";
    r.level = Math.min(r.level, 8);
    for (const o of c.relationships) if (o.alive && o.id !== r.id && ["friend", "coworker"].includes(o.type) && o.level > 20 && Math.random() < 0.4) o.level = clamp(o.level - 3);
    addNews(c, "breakup", r, `${first(r)} has stopped speaking to you over the money.`, true);
    recordToTimeline(c, r, "estranged_debt", `${first(r)} cut you off over an unpaid debt.`, "Money", c.memories?.find((m) => m.kind === "lent_money")?.id);
    return ` ${first(r)} has had enough. They won't return your calls any more, and people are hearing about it.`;
  }
  return "";
}

function eventFor(id: string, r: Relationship, text: string, choices: EventChoice[]): LifeEvent {
  return { id, minAge: 0, maxAge: 999, who: r.id, logText: () => "", text: () => text, choices };
}

// ---------------------------------------------------------------- they want what you owe

registerDecision("pCollect", (c, _w, d) => {
  const r = rel(c, d.relId);
  if (!r || !r.alive || (r.ledger ?? 0) >= 0) return null;
  const n = first(r);
  const owed = Math.round(-(r.ledger ?? 0));
  const half = rounded(owed / 2, 10);
  let result = "";
  const done = (cc: Character) => finishDecision(cc, d.id);
  const pay = (amt: number): EventChoice["effect"] => (cc) => {
    const rr = rel(cc, d.relId) ?? r;
    cc.money = Math.max(0, cc.money - amt);
    rr.ledger = Math.min(0, (rr.ledger ?? 0) + amt);
    if ((rr.ledger ?? 0) >= 0) {
      settle(rr, "owing", "stiffed");
      rr.owedStrikes = 0;
      rr.level = clamp(rr.level + 8);
      tell(rr, cc.age, "paid_back", `You paid back what you owed in the end.`, 1);
      result = `You paid ${n} back in full. ${n} looked relieved. "Thank you. I didn't want to have to ask."`;
    } else {
      rr.level = clamp(rr.level + 3);
      result = `You paid ${n} ${money(amt)}. You still owe ${money(-(rr.ledger ?? 0))}, but it's a start.`;
    }
    done(cc);
  };
  const choices: EventChoice[] = [
    { label: `Pay it all back (${money(owed)})`, disabled: c.money < owed, sublabel: c.money < owed ? "can't afford" : "Clear the slate", effect: pay(owed), resultText: () => result, tone: "good" },
    { label: `Pay half (${money(half)})`, disabled: c.money < half || half >= owed, sublabel: "Show good faith", effect: pay(half), resultText: () => result },
    {
      label: "Promise it's coming",
      sublabel: "Buy some time",
      effect: (cc) => {
        const rr = rel(cc, d.relId) ?? r;
        if (Math.random() < 0.5 + (rr.level - 40) / 200) {
          rr.level = clamp(rr.level - 1);
          result = `${n} sighed. "Okay. But soon."`;
        } else {
          rr.level = clamp(rr.level - 6);
          result = `${n} didn't believe you.${dodge(cc, rr, 1)}`;
          if (!result.includes("had enough")) result += ` "You said that last time."`;
          return void done(cc);
        }
        dodge(cc, rr, 1);
        done(cc);
      },
      resultText: () => result,
    },
    {
      label: "Say you can't right now",
      sublabel: "Honest, at least",
      effect: (cc) => {
        const rr = rel(cc, d.relId) ?? r;
        rr.level = clamp(rr.level - 2);
        result = `${n} nodded slowly. "I'll remember you said that."${dodge(cc, rr, 1)}`;
        done(cc);
      },
      resultText: () => result,
    },
    {
      label: "Tell them to back off",
      tone: "danger",
      effect: (cc) => {
        const rr = rel(cc, d.relId) ?? r;
        rr.level = clamp(rr.level - 12);
        changeStat(cc, "happiness", -2, "A row over money");
        result = `You told ${n} to back off. It got ugly fast.${dodge(cc, rr, 2)}`;
        done(cc);
      },
      resultText: () => result,
    },
  ];
  return eventFor(`pcollect-${d.id}`, r, `${n} stops you. "I hate bringing this up, but you still owe me ${money(owed)}."`, choices);
});

// ---------------------------------------------------------------- you're waiting on theirs

registerDecision("pDeadbeat", (c, _w, d) => {
  const r = rel(c, d.relId);
  if (!r || !r.alive || (r.ledger ?? 0) <= 0) return null;
  const n = first(r);
  const owed = Math.round(r.ledger ?? 0);
  let result = "";
  const done = (cc: Character) => finishDecision(cc, d.id);
  const choices: EventChoice[] = [
    {
      label: "Let it go",
      sublabel: `Forget the ${money(owed)}`,
      effect: (cc) => {
        const rr = rel(cc, d.relId) ?? r;
        rr.ledger = 0;
        rr.level = clamp(rr.level + 5);
        settle(rr, "lent");
        tell(rr, cc.age, "forgave", `You forgave a debt they couldn't repay.`, 2);
        result = `You told ${n} to forget it. ${n} was quiet, then very grateful.`;
        done(cc);
      },
      resultText: () => result,
    },
    {
      label: "Ask for it back, nicely",
      effect: (cc) => {
        const rr = rel(cc, d.relId) ?? r;
        const p = clamp(0.35 + rr.level / 250 + (rr.favor ?? 50) / 300 + ((rr.wealth ?? 50) - 40) / 300, 0.15, 0.85);
        if (Math.random() < p) {
          const back = Math.random() < 0.6 ? owed : rounded(owed / 2, 10);
          rr.ledger = Math.max(0, (rr.ledger ?? 0) - back);
          cc.money += back;
          if ((rr.ledger ?? 0) === 0) settle(rr, "lent");
          result = `${n} was embarrassed and paid you ${money(back)}.${(rr.ledger ?? 0) > 0 ? " The rest will come." : ""}`;
        } else {
          rr.level = clamp(rr.level - 4);
          result = `${n} got defensive. "I'm good for it. Don't push me."`;
        }
        done(cc);
      },
      resultText: () => result,
    },
    {
      label: "Make it clear it's pay up, or else",
      tone: "danger",
      effect: (cc) => {
        const rr = rel(cc, d.relId) ?? r;
        if (Math.random() < 0.45) {
          rr.ledger = 0;
          cc.money += owed;
          rr.level = clamp(rr.level - 10);
          settle(rr, "lent");
          tell(rr, cc.age, "leaned_on", `You leaned on them for money they owed you.`, -2);
          result = `${n} paid ${money(owed)} on the spot, white-faced. It's settled, but it didn't feel good.`;
        } else {
          rr.level = clamp(rr.level - 16);
          tell(rr, cc.age, "leaned_on", `You threatened them over money.`, -3);
          result = `${n} told you where to go. You've got nothing and you've lost a friend.`;
        }
        done(cc);
      },
      resultText: () => result,
    },
  ];
  return eventFor(`pdeadbeat-${d.id}`, r, `It's been years, and ${n} still owes you ${money(owed)}. ${fillTokens("{He}", r)} never brings it up.`, choices);
});

// ---------------------------------------------------------------- they haven't let it go

const GRUDGE_LINES: Record<string, string> = {
  turned_down: `"I asked you for help once and you said no. I never really got over it."`,
  missed: `"You weren't there when it mattered. I'd like to understand why."`,
  snubbed: `"I did it without you. I always wondered why you never believed in me."`,
  leaned_on: `"You threatened me over money. Did you think I'd just forget that?"`,
};

registerDecision("pGrudge", (c, _w, d) => {
  const r = rel(c, d.relId);
  if (!r || !r.alive) return null;
  const g = grudgeOf(r) ?? (r.mem ?? []).find((m) => m.kind === d.data?.kind && !m.used);
  if (!g) return null;
  const n = first(r);
  const kind = g.kind;
  const line = GRUDGE_LINES[kind] ?? `"There's something I never said. ${g.text}"`;
  let result = "";
  const done = (cc: Character) => finishDecision(cc, d.id);
  const sorry = Math.max(200, rounded(c.money * 0.04, 50));
  const choices: EventChoice[] = [
    {
      label: "Apologise, and mean it",
      effect: (cc) => {
        const rr = rel(cc, d.relId) ?? r;
        settle(rr, kind);
        rr.level = clamp(rr.level + (g.w <= -3 ? 10 : 6));
        tell(rr, cc.age, "forgave", `You owned up to what you did.`, 2);
        changeStat(cc, "happiness", 2, "Clearing the air");
        result = `You told ${n} you were sorry, and you meant it. ${n} let out a breath. "Thank you. That's all I wanted."`;
        done(cc);
      },
      resultText: () => result,
      tone: "good",
    },
    {
      label: "Explain what was going on",
      effect: (cc) => {
        const rr = rel(cc, d.relId) ?? r;
        if (Math.random() < 0.55 + (rr.favor ?? 50) / 400) {
          settle(rr, kind);
          rr.level = clamp(rr.level + 4);
          result = `${n} listened. "I didn't know that. Okay. It still hurt, but okay."`;
        } else {
          rr.level = clamp(rr.level - 3);
          g.w -= 1;
          result = `${n} wasn't buying it. "That sounds like an excuse."`;
        }
        done(cc);
      },
      resultText: () => result,
    },
    {
      label: `Make it up to them (${money(sorry)})`,
      disabled: c.money < sorry,
      sublabel: c.money < sorry ? "can't afford" : "A gesture",
      effect: (cc) => {
        const rr = rel(cc, d.relId) ?? r;
        cc.money = Math.max(0, cc.money - sorry);
        settle(rr, kind);
        rr.level = clamp(rr.level + 8);
        tell(rr, cc.age, "forgave", `You went out of your way to make it right.`, 2);
        result = `You took ${n} out and covered everything, and said what you needed to say. By the end of the night it felt lighter.`;
        done(cc);
      },
      resultText: () => result,
    },
    {
      label: "Tell them to get over it",
      tone: "danger",
      effect: (cc) => {
        const rr = rel(cc, d.relId) ?? r;
        rr.level = clamp(rr.level - 9);
        g.w -= 1;
        if (has(rr, "competitive") || has(rr, "dramatic") || has(rr, "grumpy")) makeRival(rr, cc, "They're still sore about it.");
        result = `${n} went very quiet. "Right. Good to know where I stand."`;
        done(cc);
      },
      resultText: () => result,
    },
  ];
  return eventFor(`pgrudge-${d.id}`, r, `${n} asks if you have a minute. ${line}`, choices);
});

// ---------------------------------------------------------------- a goal they want help with

registerDecision("pGoalAsk", (c, _w, d) => {
  const r = rel(c, d.relId);
  if (!r || !r.alive || !r.goal) return null;
  const goal = r.goal;
  const def = goalDef(goal.kind);
  const n = first(r);
  const amt = rounded(clamp(c.money * 0.15, 300, 20000));
  let result = "";
  const done = (cc: Character) => {
    const rr = rel(cc, d.relId);
    if (rr?.goal) rr.goal.asked = true;
    finishDecision(cc, d.id);
  };
  const g = () => (rel(c, d.relId) ?? r).goal ?? goal;
  const moneyGoal = def?.money ?? false;
  const choices: EventChoice[] = [];
  if (moneyGoal) {
    choices.push({
      label: `Put in ${money(amt)} for a share`,
      sublabel: c.money < amt ? "can't afford" : "It could pay, or vanish",
      disabled: c.money < amt,
      effect: (cc) => {
        const rr = rel(cc, d.relId) ?? r;
        cc.money = Math.max(0, cc.money - amt);
        if (rr.goal) {
          rr.goal.help = "backed";
          rr.goal.stake = (rr.goal.stake ?? 0) + amt;
        }
        rr.level = clamp(rr.level + 6);
        tell(rr, cc.age, "helped", `You put ${money(amt)} into their plan.`, 3);
        result = `You put ${money(amt)} into ${n}'s plan for a share. ${n} hugged you. "I won't let you down."`;
        done(cc);
      },
      resultText: () => result,
      tone: "good",
    });
    choices.push({
      label: `Lend ${money(amt)}`,
      sublabel: c.money < amt ? "can't afford" : "They'll owe you",
      disabled: c.money < amt,
      effect: (cc) => {
        const rr = rel(cc, d.relId) ?? r;
        cc.money = Math.max(0, cc.money - amt);
        rr.ledger = (rr.ledger ?? 0) + amt;
        if (rr.goal) rr.goal.help = "backed";
        rr.level = clamp(rr.level + 4);
        tell(rr, cc.age, "helped", `You lent them ${money(amt)} to get started.`, 2);
        tell(rr, cc.age, "lent", `You lent them ${money(amt)}.`, 0.5);
        result = `You lent ${n} ${money(amt)} to get started. ${n} promised to pay you back.`;
        done(cc);
      },
      resultText: () => result,
    });
  } else {
    choices.push({
      label: "Give them a hand in person",
      sublabel: "A few weekends of your time",
      effect: (cc) => {
        const rr = rel(cc, d.relId) ?? r;
        if (rr.goal) rr.goal.help = "backed";
        rr.level = clamp(rr.level + 6);
        stressUp(cc, 3);
        tell(rr, cc.age, "helped", `You gave up your weekends to help them get there.`, 2);
        result = `You gave up a few weekends to help ${n}. It was tiring, and it meant a lot.`;
        done(cc);
      },
      resultText: () => result,
      tone: "good",
    });
    choices.push({
      label: "Put in a good word for them",
      sublabel: (c.network ?? 0) >= 10 ? "You know people" : "You don't know many people yet",
      effect: (cc) => {
        const rr = rel(cc, d.relId) ?? r;
        if (rr.goal) rr.goal.help = "backed";
        const worked = Math.random() < 0.35 + (cc.network ?? 0) / 150;
        rr.level = clamp(rr.level + (worked ? 6 : 3));
        tell(rr, cc.age, "helped", `You put in a good word when they needed one.`, 2);
        result = worked ? `Your word carried weight. ${n} got a real opening out of it.` : `You made a couple of calls. It didn't go anywhere, but ${n} knows you tried.`;
        done(cc);
      },
      resultText: () => result,
    });
  }
  choices.push({
    label: "Cheer them on",
    sublabel: "Costs nothing",
    effect: (cc) => {
      const rr = rel(cc, d.relId) ?? r;
      rr.level = clamp(rr.level + 2);
      result = `You told ${n} you believe in ${fillTokens("{him}", r)}. ${n} smiled. "That helps more than you think."`;
      done(cc);
    },
    resultText: () => result,
  });
  choices.push({
    label: "Say you can't help right now",
    effect: (cc) => {
      const rr = rel(cc, d.relId) ?? r;
      if (rr.goal) rr.goal.help = "refused";
      rr.level = clamp(rr.level - 3);
      tell(rr, cc.age, "turned_down", `You turned them down when they came to you about their plans.`, -2);
      result = `You said it wasn't a good time. ${n} said they understood, and left it there.`;
      done(cc);
    },
    resultText: () => result,
  });
  void g;
  return eventFor(
    `pgoal-${d.id}`,
    r,
    moneyGoal
      ? `${n} has big news. "I'm going to ${goal.text}. I've been working on it for a while, and I could really use someone in my corner. Could you help me out with ${money(amt)}?"`
      : `${n} wants to talk. "I've decided I'm going to ${goal.text}. It's scary. I'd really like your help with it."`,
    choices,
  );
});

// ---------------------------------------------------------------- a rival

registerDecision("pRival", (c, _w, d) => {
  const r = rel(c, d.relId);
  if (!r || !r.alive) return null;
  const n = first(r);
  const why = r.rival?.why ?? "They've turned on you.";
  const social = (c.talents?.social ?? 50) / 100;
  let result = "";
  const done = (cc: Character) => finishDecision(cc, d.id);
  const cool = (cc: Character, rr: Relationship) => {
    rr.rival = undefined;
    void cc;
  };
  const choices: EventChoice[] = [
    {
      label: "Confront them",
      effect: (cc) => {
        const rr = rel(cc, d.relId) ?? r;
        if (Math.random() < 0.4 + social * 0.3) {
          cool(cc, rr);
          rr.level = clamp(rr.level + 4);
          result = `You cornered ${n} and said it straight. ${n} backed down, and the air cleared.`;
        } else {
          rr.level = clamp(rr.level - 6);
          if (rr.type === "coworker" && cc.job) cc.job.rapport = clamp((cc.job.rapport ?? 50) - 4);
          stressUp(cc, 5);
          result = `It turned into a scene, and ${n} twisted it afterwards. You came out of it looking worse.`;
        }
        done(cc);
      },
      resultText: () => result,
    },
    {
      label: "Rise above it",
      sublabel: "Do your job, ignore them",
      effect: (cc) => {
        const rr = rel(cc, d.relId) ?? r;
        if (Math.random() < 0.4) {
          cool(cc, rr);
          result = `You kept your head down and carried on. ${n} ran out of steam.`;
        } else {
          stressUp(cc, 3);
          result = `You said nothing and kept going. It's wearing on you, though, and ${n} hasn't stopped.`;
        }
        done(cc);
      },
      resultText: () => result,
    },
    {
      label: "Offer peace",
      sublabel: "Coffee, on you",
      effect: (cc) => {
        const rr = rel(cc, d.relId) ?? r;
        if (Math.random() < 0.5 + rr.level / 300) {
          cool(cc, rr);
          rr.level = clamp(rr.level + 12);
          result = `You bought ${n} a coffee and cleared the air. It turned out ${fillTokens("{he}", r)} was as sick of it as you were.`;
        } else {
          rr.level = clamp(rr.level - 2);
          result = `${n} wouldn't meet your eye. "I don't want your coffee."`;
        }
        done(cc);
      },
      resultText: () => result,
    },
    {
      label: "Hit back where it hurts",
      tone: "danger",
      effect: (cc) => {
        const rr = rel(cc, d.relId) ?? r;
        if (Math.random() < 0.5) {
          rr.level = clamp(rr.level - 12);
          rr.rival = { since: cc.age, why: "It's personal now." };
          changeStat(cc, "happiness", 2, "Getting your own back");
          result = `You made sure people heard about ${n}'s slip-ups. It worked, but now it's personal.`;
        } else {
          rr.level = clamp(rr.level - 12);
          if (rr.type === "coworker" && cc.job) cc.job.rapport = clamp((cc.job.rapport ?? 50) - 6);
          changeStat(cc, "happiness", -3, "It backfired");
          result = `It got back to ${n} in an hour. Now everyone knows who started it.`;
        }
        done(cc);
      },
      resultText: () => result,
    },
  ];
  return eventFor(`prival-${d.id}`, r, `Things with ${n} have turned sour. ${why}`, choices);
});

// ---------------------------------------------------------------- a scheme

type SchemeDef = { pitch: (n: string) => string; stake: number; payout: [number, number]; win: number; bust: number; bustLine: string; winLine: string; loseLine: string };
export const SCHEMES: SchemeDef[] = [
  { pitch: (n) => `${n} has a "can't-lose" idea: buy a pallet of electronics from a guy who owes ${n} a favour, and flip them online at three times the price.`, stake: 0.08, payout: [1.6, 2.6], win: 0.5, bust: 0.35, winLine: "The stock sold out in a weekend.", loseLine: "The boxes were half empty and there was nobody to complain to.", bustLine: "the goods turned out to be stolen" },
  { pitch: (n) => `${n} wants you in on a cash-in-hand side job. "No paperwork, no tax, and the money's good."`, stake: 0.0, payout: [0.04, 0.09], win: 0.8, bust: 0.1, winLine: "It was real money, and nobody asked questions.", loseLine: "The job never paid in full.", bustLine: "it came up in an audit" },
  { pitch: (n) => `${n} has been to a "wealth seminar" and wants you to join an investment club. "You just have to get a few friends in below you."`, stake: 0.1, payout: [1.2, 1.7], win: 0.25, bust: 0.05, winLine: "You got out with a profit before it went under.", loseLine: "It was a pyramid scheme. Everyone at the top disappeared with the money.", bustLine: "" },
  { pitch: (n) => `${n} says a mutual friend can get a "very generous" insurance payout if you both say you saw the accident.`, stake: 0.02, payout: [0.1, 0.2], win: 0.55, bust: 0.3, winLine: "The claim was paid out.", loseLine: "The claim was rejected, and they wouldn't say why.", bustLine: "the insurer smelled a rat and called the police" },
];

registerDecision("pScheme", (c, _w, d) => {
  const r = rel(c, d.relId);
  if (!r || !r.alive) return null;
  const n = first(r);
  const s = SCHEMES[Number(d.data?.scheme ?? 0) % SCHEMES.length];
  const stake = s.stake > 0 ? rounded(clamp(c.money * s.stake, 200, 9000)) : 0;
  let result = "";
  const done = (cc: Character) => finishDecision(cc, d.id);
  const choices: EventChoice[] = [
    {
      label: stake > 0 ? `Join in (${money(stake)})` : "Take the job",
      disabled: c.money < stake,
      sublabel: c.money < stake ? "can't afford" : "Risky",
      tone: "danger",
      effect: (cc) => {
        const rr = rel(cc, d.relId) ?? r;
        cc.money = Math.max(0, cc.money - stake);
        const roll = Math.random();
        const base = stake > 0 ? stake : Math.max(400, Math.round((cc.job?.salary ?? 24000) * 0.1));
        if (roll < s.win) {
          const gain = Math.round((base * (s.payout[0] + Math.random() * (s.payout[1] - s.payout[0]))) / 10) * 10 + (stake > 0 ? 0 : 0);
          const back = stake > 0 ? gain : Math.round((base * (0.4 + Math.random())) / 10) * 10;
          cc.money += back;
          rr.level = clamp(rr.level + 8);
          tell(rr, cc.age, "scheme_in", `You got involved in their scheme. It's your shared secret now.`, 1);
          result = `${s.winLine} You made ${money(back)}. ${n} grinned. "Told you."`;
        } else if (roll < s.win + s.bust && s.bustLine) {
          rr.level = clamp(rr.level - 4);
          if (Math.random() < 0.5) {
            cc.criminalRecord = true;
            cc.recordCleanYears = 0;
            const fine = Math.min(cc.money, rounded(base, 50));
            cc.money -= fine;
            cc.yearLog.push(`You were arrested for fraud-related offences. ${s.bustLine[0].toUpperCase() + s.bustLine.slice(1)}.`);
            recordToTimeline(cc, rr, "scheme_arrest", `Got pulled into ${n}'s scheme and ended up with a record.`, "Trouble");
            result = `It all came apart. ${s.bustLine[0].toUpperCase() + s.bustLine.slice(1)}. You were arrested, fined ${money(fine)}, and left with a record. ${n} swore it wasn't supposed to go that way.`;
          } else {
            changeStat(cc, "happiness", -4, "A scheme that went wrong");
            result = `It nearly came apart: ${s.bustLine}. You walked away with a warning and a bad feeling, and the money gone.`;
          }
          tell(rr, cc.age, "scheme_in", `You got involved in their scheme, and it went badly.`, -1);
        } else {
          rr.level = clamp(rr.level - 3);
          changeStat(cc, "happiness", -3, "Lost money on a scheme");
          result = `${s.loseLine} ${n} apologised, but the money's gone.`;
          tell(rr, cc.age, "scheme_in", `You lost money on their scheme.`, -1);
        }
        done(cc);
      },
      resultText: () => result,
    },
    {
      label: "Say no, no hard feelings",
      effect: (cc) => {
        const rr = rel(cc, d.relId) ?? r;
        rr.level = clamp(rr.level - 1);
        tell(rr, cc.age, "scheme_out", `You turned down their plan, but kept quiet.`, 0.5);
        result = `You said it wasn't for you. ${n} shrugged. "Your loss."`;
        done(cc);
      },
      resultText: () => result,
    },
    {
      label: "Tell them it's a bad idea",
      effect: (cc) => {
        const rr = rel(cc, d.relId) ?? r;
        if (Math.random() < 0.5) {
          rr.level = clamp(rr.level + 3);
          tell(rr, cc.age, "scheme_out", `You talked them out of something stupid.`, 1);
          result = `You laid out all the ways it could go wrong. ${n} thought about it, and dropped the plan. "Maybe you're right."`;
        } else {
          rr.level = clamp(rr.level - 5);
          result = `${n} didn't want to hear it. "Easy for you to say." ${fillTokens("{He}", r)} went ahead without you.`;
        }
        done(cc);
      },
      resultText: () => result,
    },
    {
      label: "Report them",
      tone: "danger",
      effect: (cc) => {
        const rr = rel(cc, d.relId) ?? r;
        rr.level = 0;
        rr.status = "estranged";
        tell(rr, cc.age, "reported", `You reported them.`, -6);
        changeStat(cc, "happiness", -2, "Turned someone in");
        recordToTimeline(cc, rr, "reported_friend", `Reported ${n} over a scheme.`, "Trouble");
        result = `You made the call. It was the right thing, probably. ${n} will never speak to you again.`;
        done(cc);
      },
      resultText: () => result,
    },
  ];
  return eventFor(`pscheme-${d.id}`, r, s.pitch(n), choices);
});

// ---------------------------------------------------------------- an introduction

registerDecision("pIntro", (c, _w, d) => {
  const r = rel(c, d.relId);
  if (!r || !r.alive) return null;
  const n = first(r);
  const social = Number(d.data?.kind ?? 0) === 0;
  let result = "";
  const done = (cc: Character) => finishDecision(cc, d.id);
  const warm = memOf(r, "backed_paid") || memOf(r, "helped") || memOf(r, "forgave");
  const choices: EventChoice[] = [
    {
      label: social ? "Go and meet them" : "Take the meeting",
      effect: (cc) => {
        const rr = rel(cc, d.relId) ?? r;
        rr.level = clamp(rr.level + 4);
        if (social) {
          const p = addPerson(cc, { type: "friend", age: clamp(cc.age + randomInt(-6, 6), 18, 80), level: randomInt(42, 58) });
          p.job = pick(["Nurse", "Chef", "Photographer", "Teacher", "Electrician", "Graphic designer", "Barber"]);
          result = `${n} introduced you to ${p.name}, a ${p.job.toLowerCase()}. You got on immediately.`;
          cc.stats.happiness = clamp(cc.stats.happiness + 4);
        } else {
          cc.network = clamp((cc.network ?? 0) + 7);
          const p = addPerson(cc, { type: "friend", age: clamp(cc.age + randomInt(0, 12), 25, 80), level: randomInt(35, 50) });
          p.job = pick(["Recruiter", "Operations manager", "Account director", "Small business owner"]);
          result = `${n} set up a coffee with ${p.name}, a ${p.job.toLowerCase()} with a lot of friends in the right places. Your network just got bigger.`;
        }
        tell(rr, cc.age, "intro", `You took them up on their introduction.`, 1);
        done(cc);
      },
      resultText: () => result,
      tone: "good",
    },
    {
      label: "Politely pass",
      effect: (cc) => {
        const rr = rel(cc, d.relId) ?? r;
        rr.level = clamp(rr.level - 2);
        result = `You said you were swamped. ${n} said no worries, though ${fillTokens("{he}", r)} looked a little disappointed.`;
        done(cc);
      },
      resultText: () => result,
    },
  ];
  return eventFor(
    `pintro-${d.id}`,
    r,
    social
      ? `${n} has been thinking of you. "${warm ? "You've always been good to me, and " : ""}I know someone I think you'd really get on with. Can I set something up?"`
      : `${n} pulls you aside. "${warm ? "You've been there for me, so I want to return the favour. " : ""}There's someone I want you to meet. They know everyone in this town."`,
    choices,
  );
});
