import { Character, EventChoice, LifeEvent, WorldState } from "../types";
import { registerDecision, queueDecision, finishDecision } from "./decisionQueue";
import { changeStat } from "./stats";
import { clamp, randomInt } from "./util";
import { livingIndex } from "./where";
import { livingCost, livingShare } from "./location";
import { savingsRate } from "./wealth";
import { chargeCard } from "./debt";
import { ensureFinance } from "./finance";
export { tapFund } from "./finance";
import { money } from "./personMemory";
import { remember } from "./memory";

import { random, nowMs } from "./rng";
// Money that matters (v2.19). Every adult carries a "money worries" meter that follows how thin their
// cushion is (not how rich they are): months of costs in the bank, debt against income, being out of
// work, a missed rent. It pulls on mood, health, work and relationships. A rainy-day fund is the
// answer: it counts as cushion, it automatically covers a shortfall before a payment is missed, and
// it lets a surprise bill land as an inconvenience instead of a crisis.

export const yearlyCosts = (c: Character): number => {
  const b = c.budget;
  const spent = b ? b.rent + b.living + b.upkeep + (b.other ?? 0) : 0;
  const est = Math.round(livingCost(c) * livingShare(c)) + (c.residence?.housing === "rent" ? c.residence.rent ?? 0 : 0);
  return Math.max(spent, est, Math.round(2400 * livingIndex(c.originRegion)));
};

export const fundBalance = (c: Character): number => c.fund?.balance ?? 0;
export const cushionMonths = (c: Character): number => (Math.max(0, c.money) + fundBalance(c)) / (yearlyCosts(c) / 12);
export const fundTarget = (c: Character): number => Math.round(yearlyCosts(c) * 0.5); // six months

export function worryWord(w: number): string {
  if (w >= 80) return "Sleepless";
  if (w >= 60) return "Heavy";
  if (w >= 40) return "Uneasy";
  if (w >= 20) return "Steady";
  return "Calm";
}

export function worryTarget(c: Character): { score: number; why: string[] } {
  const why: string[] = [];
  let s = 10;
  const months = cushionMonths(c);
  if (c.money < 0) { s += 45; why.push("You're overdrawn."); }
  else if (months < 1) { s += 34; why.push("You couldn't cover a month of bills."); }
  else if (months < 3) { s += 20; why.push("Less than three months of bills in the bank."); }
  else if (months < 6) { s += 8; }
  else if (months >= 24) { s -= 15; why.push("Years of cushion. A bad year can't hurt you."); }
  else if (months >= 12) { s -= 9; why.push("A year of cushion."); }
  const income = Math.max(c.budget?.income ?? 0, 1);
  const debt = (c.loans ?? []).reduce((a, l) => a + Math.max(0, l.balance), 0) + (c.home?.mortgageBalance ?? 0) * 0.35;
  const ratio = debt / income;
  if (ratio > 1.2) { s += 20; why.push("Your debts are bigger than a year's pay."); }
  else if (ratio > 0.5) { s += 11; why.push("Debt is eating a good chunk of your income."); }
  else if (ratio > 0.2) s += 4;
  if ((c.loans ?? []).some((l) => (l.missed ?? 0) > 0 || l.defaulted)) { s += 12; why.push("Missed payments are hanging over you."); }
  if (c.age >= 18 && c.age < 65 && !c.job && !c.partTime && !c.business && !c.retired && (c.budget?.income ?? 0) < 4000) { s += 14; why.push("No steady income."); }
  if (c.residence?.arrears) { s += 14; why.push("You're behind on the rent."); }
  if (c.residence?.housing === "homeless") { s += 18; why.push("You have nowhere to live."); }
  const kids = c.relationships.filter((r) => r.alive && r.type === "child" && c.age - (r.bornOffset ?? 0) < 18).length;
  if (kids > 0 && months < 3) { s += Math.min(8, kids * 3); why.push("People depend on you."); }
  if (c.garnish) { s += 8; why.push("Part of your pay is being taken."); }
  return { score: clamp(s), why };
}

// ------------------------------------------------------------------ the rainy-day fund

export function ensureFund(c: Character): { balance: number; auto: number } {
  return (c.fund ??= { balance: 0, auto: 0 });
}

export function depositFund(c: Character, amount: number): boolean {
  amount = Math.round(amount);
  if (amount <= 0 || c.money < amount || c.age < 14) return false;
  c.money -= amount;
  ensureFund(c).balance += amount;
  c.yearLog.push(`You moved ${money(amount)} into your rainy-day fund.`);
  return true;
}

export function withdrawFund(c: Character, amount: number): boolean {
  const f = ensureFund(c);
  amount = Math.round(Math.min(amount, f.balance));
  if (amount <= 0) return false;
  f.balance -= amount;
  c.money += amount;
  c.yearLog.push(`You took ${money(amount)} out of your rainy-day fund.`);
  return true;
}

export function setAutoSave(c: Character, pct: number): void {
  ensureFund(c).auto = Math.max(0, Math.min(20, Math.round(pct)));
}

function tickFund(c: Character, world: WorldState): void {
  const f = c.fund;
  if (!f) return;
  if (f.balance > 0) {
    const gain = Math.round(f.balance * (savingsRate(c, world) + 0.004));
    if (gain >= 10) { f.balance += gain; c.yearLog.push(`Your rainy-day fund earned ${money(gain)}.`); }
  }
  if (f.auto > 0 && c.money > 0) {
    const want = Math.round((c.budget?.income ?? 0) * (f.auto / 100));
    const put = Math.min(want, Math.floor(c.money * 0.6), Math.max(0, fundTarget(c) * 2 - f.balance));
    if (put >= 50) { c.money -= put; f.balance += put; c.yearLog.push(`${f.auto}% of your pay went into the rainy-day fund automatically (${money(put)}).`); }
  }
}

// ------------------------------------------------------------------ the yearly pull of worry

export function tickHardship(c: Character, world: WorldState): void {
  if (c.age < 18) { c.worry = 0; return; }
  tickFund(c, world);
  const { score, why } = worryTarget(c);
  const old = c.worry ?? score;
  const now = clamp(Math.round(old * 0.4 + score * 0.6));
  c.worry = now;
  c.worryWhy = why;
  if (now >= 85) {
    changeStat(c, "happiness", -5, "Money worries");
    changeStat(c, "health", -2, "Money worries");
    c.stress = clamp((c.stress ?? 25) + 6);
  } else if (now >= 65) {
    changeStat(c, "happiness", -3, "Money worries");
    changeStat(c, "health", -1, "Money worries");
    c.stress = clamp((c.stress ?? 25) + 4);
  } else if (now >= 45) {
    changeStat(c, "happiness", -1, "Money worries");
    c.stress = clamp((c.stress ?? 25) + 2);
  } else if (now <= 15 && cushionMonths(c) >= 6) {
    changeStat(c, "happiness", 1, "Peace of mind");
    c.stress = clamp((c.stress ?? 25) - 2);
  }
  if (now >= 65 && c.job && (c.job.perf ?? 60) > 35) c.job.perf = (c.job.perf ?? 60) - 3;
  if (now >= 70 && random() < 0.35) {
    const partner = c.relationships.find((r) => r.alive && r.type === "partner");
    if (partner) {
      partner.level = clamp(partner.level - randomInt(2, 6));
      c.yearLog.push(`Money is the thing you and ${partner.name.split(" ")[0]} argue about now.`);
    }
  }
  if (now >= 65 && random() < 0.5) c.yearLog.push("Every envelope is a small panic. You do the sums at night.");
  if (now >= 85) remember(c, "money_crisis", "A stretch where every bill felt like a threat.", "Money");

  // a surprise bill: one a year at most, and only for people living on their own
  if (c.age >= 20 && c.shockAge !== c.age && !(c.decisions ?? []).some((d) => d.kind === "hdBill") && c.residence?.housing !== "family" && random() < 0.2) {
    c.shockAge = c.age;
    const kinds = ["medical", "appliance", "theft", "fine", "dental"] as const;
    const v = kinds[randomInt(0, kinds.length - 1)];
    const cost = Math.round(yearlyCosts(c) * (v === "medical" ? 0.22 : v === "dental" ? 0.1 : v === "appliance" ? 0.08 : v === "theft" ? 0.06 : 0.04) * (0.8 + random() * 0.5));
    queueDecision(c, { kind: "hdBill", data: { v, cost: Math.max(150, cost) } });
  }
}

// ------------------------------------------------------------------ surprise bills

const eventFor = (id: string, text: string, choices: EventChoice[]): LifeEvent => ({ id, minAge: 0, maxAge: 999, who: "", logText: () => "", text: () => text, choices });

const BILL_TEXT: Record<string, (cost: string) => string> = {
  medical: (x) => `You end up in the emergency room with something that turns out to be nothing serious. The bill is ${x}.`,
  dental: (x) => `A tooth that's been bothering you for months finally gives up. The dentist says ${x}.`,
  appliance: (x) => `The fridge dies overnight. A repairman, a shrug, and a quote of ${x} for a new one.`,
  theft: (x) => `You come home to a forced door and an empty shelf where the laptop was. Replacing what you need comes to ${x}.`,
  fine: (x) => `An official-looking letter: you've missed a deadline, and the penalty is ${x}.`,
};

registerDecision("hdBill", (c, _w, d) => {
  const v = String(d.data?.v ?? "fine");
  const cost = Number(d.data?.cost ?? 300);
  let result = "";
  const done = (cc: Character) => finishDecision(cc, d.id);
  const fund = fundBalance(c);
  const card = ensureFinance(c).find((l) => l.kind === "creditCard" && !l.defaulted && (l.limit ?? 0) - l.balance >= cost);
  const choices: EventChoice[] = [];
  if (fund > 0) {
    choices.push({
      label: `Use the rainy-day fund (${money(Math.min(fund, cost))})`, sublabel: fund >= cost ? "That's what it's for" : `It only covers ${money(fund)}; the rest comes from cash`,
      disabled: fund + Math.max(0, c.money) < cost,
      effect: (cc) => {
        const f = ensureFund(cc);
        const take = Math.min(f.balance, cost);
        f.balance -= take; cc.money -= cost - take;
        cc.worry = Math.max(0, (cc.worry ?? 0) - 8);
        result = take >= cost ? "You paid it without flinching. The fund did its job." : "The fund took most of it, and you covered the rest.";
        done(cc);
      },
      resultText: () => result, tone: "good",
    });
  }
  choices.push({
    label: `Pay from your cash (${money(cost)})`, sublabel: c.money >= cost ? "Gone, but done" : "You don't have it", disabled: c.money < cost,
    effect: (cc) => { cc.money -= cost; result = "You paid it. It stung."; done(cc); }, resultText: () => result,
  });
  if (card) {
    choices.push({
      label: "Put it on a credit card", sublabel: `Interest on ${money(cost)} until you pay it off`,
      effect: (cc) => { chargeCard(cc, card.id, cost); cc.money -= cost; result = "Swiped. Out of sight, not out of mind."; done(cc); }, resultText: () => result,
    });
  }
  if (v === "medical" || v === "dental" || v === "appliance") {
    choices.push({
      label: "Set up a payment plan", sublabel: `${money(Math.round(cost * 1.12))} over three years`, disabled: c.age < 18 || !!c.counselling && c.counselling.until > c.age,
      effect: (cc) => {
        ensureFinance(cc).push({ id: `plan-${nowMs()}-${randomInt(0, 99999)}`, kind: "personal", name: v === "appliance" ? "Appliance plan" : "Medical payment plan", balance: Math.round(cost * 1.12), apr: 0.04, minPayment: Math.ceil((cost * 1.12) / 3) });
        result = "They put it on a plan. The debt just gets smaller more slowly.";
        done(cc);
      },
      resultText: () => result,
    });
  }
  const skip: EventChoice = {
    label: v === "theft" ? "Make do without" : v === "fine" ? "Ignore it" : "Do without", tone: "danger",
    sublabel: v === "medical" || v === "dental" ? "Hope it heals" : v === "fine" ? "It will only get worse" : "For now",
    effect: (cc) => {
      if (v === "medical" || v === "dental") { changeStat(cc, "health", -7, "Untreated trouble"); result = "You decided to wait it out. Your body didn't agree."; }
      else if (v === "fine") { cc.creditScore = clamp((cc.creditScore ?? 650) - 25, 300, 850); cc.money -= Math.round(cost * 1.5); result = "It came back with a surcharge and a mark on your credit."; }
      else { changeStat(cc, "happiness", -4, "Doing without"); result = "You got by on less. It wears on you."; }
      cc.worry = Math.min(100, (cc.worry ?? 0) + 5);
      done(cc);
    },
    resultText: () => result,
  };
  choices.push(skip);
  return eventFor(`hdbill-${d.id}`, (BILL_TEXT[v] ?? BILL_TEXT.fine)(money(cost)) + (fund > 0 ? ` You have ${money(fund)} in your rainy-day fund.` : ""), choices);
});
