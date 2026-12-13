import type { Character, EventChoice, LifeEvent, Spending } from "../types";
import { clamp } from "./util";
import { random } from "./rng";
import { changeStat } from "./stats";
import { uid } from "./people";
import { registerDecision, finishDecision, queueDecision } from "./decisionQueue";
import { remember } from "./memory";
import { sum, first, solid } from "./friends";
import { partnerNow, ensureUnion, apart } from "./union";
import { budgetOf } from "./careState";
import { minorsOf, credit } from "./kidLife";
import { cushionMonths } from "./hardship";

// Where the money goes. Rent, bills, kids, care and the car are fixed; what's left is yours to spend, and
// most people spend most of it. How much depends on how you live (the lifestyle tier), what kind of person
// you are (a leaning toward saving or spending that your own choices move), and how much is sitting in the
// bank looking at you. Spending isn't wasted: money enjoyed lifts a year. Money that slips away with nothing to
// show for it, on a thin cushion, is the other kind of year. Then the moments money asks you something:
// a holiday, the thing you've wanted, a neighbour's new kitchen, a collection tin, an account that doesn't add up.

const money = (n: number) => `$${Math.round(n).toLocaleString()}`;
const pay = (c: Character, n: number) => { c.money -= Math.min(Math.max(0, c.money), n); };
const stressUp = (c: Character, n: number) => { c.stress = clamp((c.stress ?? 25) + n); };
const pick = <T,>(xs: T[]): T => xs[Math.floor(random() * xs.length)];

export function ensureSpending(c: Character): Spending {
  if (c.spending) return c.spending;
  let habit = 50;
  const q = c.quirks ?? [];
  if (q.includes("thrifty")) habit -= 22;
  if (q.includes("spendthrift")) habit += 24;
  const co = c.personality?.c ?? 50;
  habit -= Math.round((co - 50) / 5);
  return (c.spending = { habit: clamp(habit), beats: [] });
}
const beat = (s: Spending, k: string) => (s.beats ?? []).includes(k);
const mark = (s: Spending, k: string) => { s.beats = [...(s.beats ?? []), k]; };
export const nudgeHabit = (c: Character, n: number): void => { const s = ensureSpending(c); s.habit = clamp(s.habit + n); };

export function habitWord(h: number): string {
  return h >= 78 ? "It goes as it comes" : h >= 60 ? "Free-spending" : h >= 42 ? "Balanced" : h >= 25 ? "Careful" : "Counts every dollar";
}

const TIER_RATE: Record<string, number> = { frugal: 0.1, normal: 0.26, comfortable: 0.42 };

/** The share of what's left after the fixed costs that you spend on yourself and the people round you. */
export function spendRate(c: Character): number {
  const s = ensureSpending(c);
  let r = TIER_RATE[c.lifestyle ?? "normal"] ?? 0.26;
  r += (s.habit - 50) / 220;
  if (partnerNow(c)) r += 0.03;
  if (c.retired) r *= 0.8;
  return clamp(r, 0.05, 0.65);
}

function spendable(c: Character): boolean {
  return c.age >= 18 && !c.inJail && c.residence?.housing !== "homeless" && !(c.higher && !c.job);
}

export function spendingYear(c: Character): void {
  const s = ensureSpending(c);
  s.spent = 0;
  if (!spendable(c)) return;
  const b = budgetOf(c);
  const fixed = b.rent + b.living + b.upkeep + (b.other ?? 0);
  const surplus = Math.max(0, b.income - fixed);
  const income = Math.max(b.income, fixed, 1);
  // what you spend out of the year's pay, and a little of the pile that's just sitting there
  const fromPay = surplus * spendRate(c);
  const pile = Math.max(0, c.money - 3 * income);
  const fromPile = pile * (0.02 + s.habit / 5500);
  let total = Math.round(fromPay + fromPile);
  total = Math.min(total, Math.max(0, Math.round(c.money * 0.6)));
  if (total <= 0) return;
  c.money -= total;
  b.lifestyle = total;
  s.spent = total;
  const share = total / income;
  if (share >= 0.18) changeStat(c, "happiness", 1, "Money enjoyed");
  if (c.lifestyle === "frugal" && c.money > income * 2 && s.habit < 28) changeStat(c, "happiness", -1, "Never spending a thing");
  if (s.habit >= 66 && cushionMonths(c) < 2.5 && b.income > 0) { stressUp(c, 3); if (random() < 0.35) c.yearLog.push("You looked at the account and tried to work out where it had all gone."); }
  // how you live shapes the leaning over time
  const tier = c.lifestyle ?? "normal";
  s.habit = clamp(s.habit + (tier === "comfortable" ? (s.habit < 62 ? 1 : 0) : tier === "frugal" ? (s.habit > 32 ? -1 : 0) : 0));
  offerScene(c);
}

// ------------------------------------------------------------------ scenes

function offerScene(c: Character): void {
  const s = ensureSpending(c);
  if (s.qAge === c.age || c.inJail || (c.decisions ?? []).length >= 1) return;
  const opts: { kind: string; weight: number; beat?: string }[] = [];
  const inc = c.budget?.income ?? 0;
  const mo = cushionMonths(c);
  if (c.age >= 20 && (c.job || c.retired) && c.money >= sum(c, 2500) && (s.holiday === undefined || c.age - s.holiday >= 2)) opts.push({ kind: "spHoliday", weight: 2.2 });
  if (c.age >= 22 && c.money >= sum(c, 5000) && inc > 0 && !beat(s, "splurge" + Math.floor(c.age / 4))) opts.push({ kind: "spSplurge", weight: 1.5, beat: "splurge" + Math.floor(c.age / 4) });
  if (c.age >= 30 && c.age <= 65 && inc > sum(c, 30000) && !beat(s, "keepup" + Math.floor(c.age / 6))) opts.push({ kind: "spKeepUp", weight: 1.2, beat: "keepup" + Math.floor(c.age / 6) });
  if (c.age >= 25 && c.money >= sum(c, 3000) && !beat(s, "give" + Math.floor(c.age / 5))) opts.push({ kind: "spGive", weight: 1, beat: "give" + Math.floor(c.age / 5) });
  if (((s.habit >= 50 && mo < 3) || mo < 1.5) && c.age >= 22 && inc > 0 && !beat(s, "crunch" + Math.floor(c.age / 4))) opts.push({ kind: "spCrunch", weight: 4, beat: "crunch" + Math.floor(c.age / 4) });
  if (!opts.length) return;
  const strong = opts.some((o) => o.weight >= 4);
  if (!strong && random() > 0.28) return;
  const total = opts.reduce((t, o) => t + o.weight, 0);
  let x = random() * total, chosen = opts[0];
  for (const o of opts) { x -= o.weight; if (x <= 0) { chosen = o; break; } }
  queueDecision(c, { kind: chosen.kind });
  s.qAge = c.age;
  if (chosen.beat) mark(s, chosen.beat);
}

type Opt = { label: string; sublabel?: string; tone?: EventChoice["tone"]; disabled?: boolean; run: (c: Character) => string | void };
function ask(id: string, text: string, result: { text: string }, d: { id: string }, opts: Opt[]): LifeEvent {
  const choices: EventChoice[] = opts.map((o) => ({
    label: o.label, sublabel: o.sublabel, tone: o.tone, disabled: o.disabled,
    effect: (cc) => { finishDecision(cc, d.id); const t = o.run(cc); if (t) result.text = t; },
    resultText: () => result.text,
  }));
  return { id: uid(id), minAge: 0, maxAge: 999, logText: () => "", text: () => text, choices };
}

const draw = (id: string, salt: string): number => { let h = 2166136261; for (const ch of id + salt) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return ((h >>> 0) % 1000) / 1000; };
const WANTS = [
  { what: "a proper espresso machine", note: "It lives on the counter now and has a name." },
  { what: "the good road bike", note: "You do not need the carbon frame. You are going to love the carbon frame." },
  { what: "a guitar you've been circling for years", note: "It sat in the shop window and looked at you every time you passed." },
  { what: "a coat that costs more than your first car did", note: "It will last twenty years. That's what you keep telling people." },
  { what: "the kitchen you've been sketching on the backs of envelopes", note: "Eight weeks of dust, a very kind plumber, and then a kitchen." },
  { what: "an overdue pair of really good headphones", note: "The first track made you laugh out loud, alone, in your living room." },
];

// ---- a holiday

registerDecision("spHoliday", (c, _w, d) => {
  const result = { text: "" };
  const s = ensureSpending(c);
  const p = partnerNow(c);
  const kids = minorsOf(c);
  const frail = (c.ageing?.frailty ?? 0) >= 55;
  const cheap = sum(c, 900), prop = sum(c, 3800), big = sum(c, 9000);
  const opts: Opt[] = [
    { label: "Stay home and save it", sublabel: "No cost · the year stays as it is", run: (cc) => { s.holiday = cc.age - 1; nudgeHabit(cc, -2); return "You did the maths, and the maths was sensible. The week off turned into a week of jobs around the house, which is not the same thing as a rest."; } },
    { label: frail ? "A gentle few days away" : "A cheap getaway", sublabel: `${money(cheap)} · a few days, somewhere close`, disabled: c.money < cheap, run: (cc) => { pay(cc, cheap); s.holiday = cc.age; stressUp(cc, -6); changeStat(cc, "happiness", 3, "A break"); return "Three days, a rented place by the water, one bad restaurant and one spectacular one. You came back without feeling you'd been anywhere, and that was fine."; } },
    { label: frail ? "A comfortable week somewhere easy" : "A proper holiday", sublabel: `${money(prop)} · a week and a plane`, tone: "good", disabled: c.money < prop, run: (cc) => { pay(cc, prop); s.holiday = cc.age; stressUp(cc, -14); changeStat(cc, "happiness", 6, "A real holiday"); changeStat(cc, "health", 1, "A real rest"); nudgeHabit(cc, 2); if (p && !apart(p)) { const u = ensureUnion(cc, p); if (u) u.close = clamp(u.close + 3); } remember(cc, `holiday_${cc.age}`, "You took a proper holiday and it did you good.", "Family", { unique: true }); return "The first two days you checked your phone. By the fourth you'd forgotten where you put it. You came home with a tan, a cold and a different set of worries, and it was worth every cent."; } },
  ];
  if (kids.length || p) opts.push({ label: kids.length ? "The big family trip" : "The trip you've promised each other", sublabel: `${money(big)} · everyone, for two weeks`, disabled: c.money < big || frail, run: (cc) => { pay(cc, big); s.holiday = cc.age; stressUp(cc, -8); changeStat(cc, "happiness", 7, "A family trip"); nudgeHabit(cc, 3); for (const k of kids) credit(cc, k, 3); if (p && !apart(p)) { const u = ensureUnion(cc, p); if (u) u.close = clamp(u.close + 5); } remember(cc, `bigtrip_${cc.age}`, "You took everyone away for two weeks, and nobody forgot it.", "Family", { unique: true }); return kids.length ? `${first(kids[0])} still talks about the day the hire car broke down in the middle of nowhere and everyone ate peaches on the verge. It cost a great deal, and it is the thing they'll bring up at your funeral.` : "You went somewhere you'd both been saying 'one day' about for ten years. It was exactly as good as one day."; } });
  else if (solid(c).length >= 2) opts.push({ label: "A trip with friends", sublabel: `${money(prop)} · four of you, one terrible villa`, disabled: c.money < prop || frail, run: (cc) => { pay(cc, prop); s.holiday = cc.age; stressUp(cc, -10); changeStat(cc, "happiness", 6, "A trip with friends"); for (const r of solid(cc).slice(0, 3)) r.level = clamp(r.level + 5); return "Nobody agreed on anything for five days, and it was the best week anyone had had in years. The group chat was unreadable for a month afterwards."; } });
  return ask("spholiday", "You haven't been away in a while. The work will still be there. The question is whether the money should be, and what it's for if not this.", result, d, opts);
});

// ---- the thing you've wanted

registerDecision("spSplurge", (c, _w, d) => {
  const result = { text: "" };
  const w = WANTS[Math.floor(draw(c.firstName + c.lastName, "want" + c.age) * WANTS.length)];
  const cost = sum(c, 2800), half = Math.round(cost / 2);
  return ask("spsplurge", `You've wanted ${w.what} for a long time. You can afford it. That is the whole problem: you can, which means nothing is stopping you except you.`, result, d, [
    { label: "Buy it", sublabel: money(cost), disabled: c.money < cost, run: (cc) => { pay(cc, cost); changeStat(cc, "happiness", 5, "Something you wanted"); nudgeHabit(cc, 5); return w.note; } },
    { label: "Wait a month, then decide", sublabel: "No cost · a month is a long time", run: (cc) => { if (random() < 0.55) { pay(cc, cost); changeStat(cc, "happiness", 4, "Something you wanted"); nudgeHabit(cc, 2); return `You waited, and you still wanted it in exactly the same place. That's how you know. ${w.note}`; } nudgeHabit(cc, -3); return "A month later you couldn't remember why it had been urgent. You didn't buy it. You didn't miss it. You also noticed you'd been waiting for permission."; } },
    { label: "A cheaper version", sublabel: money(half), disabled: c.money < half, run: (cc) => { pay(cc, half); changeStat(cc, "happiness", 2, "A sensible treat"); return "Half the price, ninety per cent of the joy, and none of the guilt. It's the kind of arithmetic you're proud of for about a week."; } },
    { label: "Put it in savings", tone: "good", run: (cc) => { nudgeHabit(cc, -5); changeStat(cc, "happiness", -1, "Not treating yourself"); return "You moved the money across and felt very virtuous. The virtue wore off quicker than the want did."; } },
  ]);
});

// ---- keeping up

registerDecision("spKeepUp", (c, _w, d) => {
  const result = { text: "" };
  const p = partnerNow(c);
  const cost = sum(c, 6500);
  const who = pick(["The neighbours", "A colleague", "Your brother-in-law", "A friend from school"]);
  return ask("spkeepup", `${who} have just done up the whole house. New kitchen, new floors, a garden with a lighting scheme. You were at the housewarming. You are, you notice, doing sums on the drive home.`, result, d, [
    { label: "Match them", sublabel: money(cost), disabled: c.money < cost, run: (cc) => { pay(cc, cost); changeStat(cc, "happiness", 2, "Keeping up"); nudgeHabit(cc, 6); stressUp(cc, 2); return "It looks wonderful. It took the whole summer and about double the first quote. You stood in the finished room and felt, for about ten minutes, like someone who'd won something. Nobody told you what."; } },
    { label: "Talk to your partner about what you want", sublabel: "Not what they have", tone: "good", disabled: !p || apart(p), run: (cc) => { const u = p && ensureUnion(cc, p); if (u) u.close = clamp(u.close + 4); nudgeHabit(cc, -2); return `You asked ${p ? first(p) : "them"} what you'd actually want if nobody else existed. It turned out to be a quieter list: a spare room, a shed, one proper trip. It was a better conversation than you'd had in months.`; } },
    { label: "Let it go", tone: "good", run: (cc) => { nudgeHabit(cc, -4); changeStat(cc, "happiness", -1, "A small envy"); return "You let it go, mostly. A small, mean part of you kept the new kitchen for a week. It's gone now. The house you've got is fine, and it's yours."; } },
  ]);
});

// ---- a collection tin

registerDecision("spGive", (c, _w, d) => {
  const result = { text: "" };
  const a = sum(c, 300), b = sum(c, 1500);
  const cause = pick(["the school's roof appeal", "a neighbour's funeral fund", "the local food bank, which is down to tins of beans", "a friend's sponsored run", "the hospice that looked after somebody you knew"]);
  return ask("spgive", `There's a letter on the mat, and a woman at the door, and a link in the group chat, all about the same thing: ${cause}. It isn't a lot to ask. It's also never only one ask.`, result, d, [
    { label: "Give properly", sublabel: money(b), disabled: c.money < b, tone: "good", run: (cc) => { pay(cc, b); changeStat(cc, "happiness", 4, "Giving"); nudgeHabit(cc, -1); remember(cc, `gave_${cc.age}`, "You gave generously to something that mattered to the people round you.", "World", { unique: true }); return "You wrote the cheque with the pen on the hall table. Someone you didn't know thanked you in the street a month later, and you pretended not to know why."; } },
    { label: "Give what you can spare", sublabel: money(a), disabled: c.money < a, run: (cc) => { pay(cc, a); changeStat(cc, "happiness", 2, "Giving"); return "It was the right amount. Not a gesture, not a sacrifice. The kind of amount that adds up if enough people do it."; } },
    { label: "Give time instead", sublabel: "A Saturday, no money", run: (cc) => { stressUp(cc, 2); changeStat(cc, "happiness", 3, "Giving"); return "You spent a Saturday sorting tins into boxes with a man called Hamid who explained the whole logistics of it without drawing breath. You were tired. You felt useful, which is a different thing."; } },
    { label: "Not this time", run: () => "You said it kindly. You also did the thing where you check you'd have said no to anyone, and found that you would, and weren't sure how you felt about that." },
  ]);
});

// ---- the account that doesn't add up

registerDecision("spCrunch", (c, _w, d) => {
  const result = { text: "" };
  const p = partnerNow(c);
  return ask("spcrunch", "You sat down with the statements, and the numbers didn't do what you'd hoped. It isn't a crisis. It's a long list of small decisions, each reasonable, that add up to a month where you're counting.", result, d, [
    { label: "Cut back, properly", tone: "good", run: (cc) => { nudgeHabit(cc, -10); stressUp(cc, -4); changeStat(cc, "happiness", -2, "Tightening up"); return "You cancelled four things you'd forgotten you were paying for, made the coffee at home, and wrote the number on a sticky note on the fridge. By spring the sticky note was a comfort and not a reproach."; } },
    { label: "Make a plan with your partner", sublabel: "Both of you, same page", disabled: !p || apart(p), run: (cc) => { const u = p && ensureUnion(cc, p); if (u) u.close = clamp(u.close + 4); nudgeHabit(cc, -7); stressUp(cc, -3); return `It started as a row and ended as a spreadsheet. ${p ? first(p) : "They"} turned out to have been worrying about it too, and had been equally unable to say so.`; } },
    { label: "Carry on, it'll sort itself out", tone: "danger", run: (cc) => { stressUp(cc, 4); return "It didn't, exactly. It also didn't blow up. You've learned to live with a low-grade dread, which is cheaper than a plan and costs a lot more."; } },
  ]);
});
