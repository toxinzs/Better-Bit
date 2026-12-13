import { Character, EventChoice, LifeEvent, WorldState } from "../types";
import { registerDecision, queueDecision, finishDecision } from "./decisionQueue";
import { changeStat } from "./stats";
import { clamp, randomInt } from "./util";
import { livingIndex } from "./where";
import { money } from "./personMemory";
import { remember } from "./memory";
import { retire, retireAge, pensionIncome } from "./career";
import { yearlyCosts } from "./hardship";
import { retirementBalance } from "./retirement";
import { sellHome } from "./assets";
import { afterSellHome } from "./location";
import { WELFARE } from "../data/economy";
import { ageOf } from "./people";

import { random } from "./rng";
// The long game (v2.20): tax season is a decision, retirement has a real plan and a real way to go wrong.

const li = (c: Character) => livingIndex(c.originRegion);
const eventFor = (id: string, text: string, choices: EventChoice[]): LifeEvent => ({ id, minAge: 0, maxAge: 999, who: "", logText: () => "", text: () => text, choices });

// ------------------------------------------------------------------ tax season

export const taxPaidThisYear = (c: Character): number => (c.budget && c.budget.age === c.age ? c.budget.tax : 0);

export function filingOptions(c: Character, paid: number) {
  const fee = Math.max(Math.round(300 * li(c)), Math.round(paid * 0.04));
  return {
    standard: Math.round(paid * 0.03),
    accountant: { fee, refund: Math.round(paid * 0.095) },
    itemise: Math.round(paid * 0.065),
    fudge: Math.round(paid * 0.17),
    penalty: Math.round(paid * 0.1),
  };
}

export function tickTaxSeason(c: Character): void {
  if (c.age < 18 || c.inJail) return;
  // an audit from last year's creative filing comes calling
  const a = c.audit;
  if (a && a.age < c.age) {
    if (random() < 0.28 && !(c.decisions ?? []).some((d) => d.kind === "txAudit")) queueDecision(c, { kind: "txAudit", data: { refund: a.refund } });
    c.audit = undefined; // either it was missed or it's now being dealt with
  }
  const paid = taxPaidThisYear(c);
  if (paid < 2500 * li(c) || (c.decisions ?? []).some((d) => d.kind === "txFile")) {
    if (paid > 0 && paid < 2500 * li(c)) { const r = Math.round(paid * 0.03); if (r > 20) { c.money += r; c.yearLog.push(`A small tax refund came through: ${money(r)}.`); } }
    return;
  }
  // you settle into a way of doing your taxes; it's only a decision again every few years or when your tax jumps
  const st = c.taxStyle;
  const jump = !!st && paid > st.paid * 1.6 && paid - st.paid > 4000 * li(c) && c.age - st.age >= 2;
  if (!st || c.age - st.age >= (c.age < 30 ? 6 : 5) || jump) { queueDecision(c, { kind: "txFile", data: { paid } }); return; }
  const o = filingOptions(c, paid);
  if (st.k === "standard") { c.money += o.standard; c.yearLog.push(`Your tax return came back with a refund of ${money(o.standard)}.`); }
  else if (st.k === "accountant") { const net = Math.max(0, o.accountant.refund - o.accountant.fee); c.money += net; c.yearLog.push(`Your accountant did your taxes. ${money(net)} back after their fee.`); }
  else if (st.k === "itemise") { c.money += o.itemise; c.yearLog.push(`You itemised your return again. ${money(o.itemise)} back.`); }
  else { c.money += o.fudge; c.audit = { age: c.age, refund: o.fudge }; c.yearLog.push(`You padded your return again. ${money(o.fudge)} back, and the old quiet dread.`); }
}

registerDecision("txFile", (c, _w, d) => {
  const paid = Number(d.data?.paid ?? 0);
  if (paid <= 0) return null;
  const o = filingOptions(c, paid);
  let result = "";
  const done = (cc: Character) => finishDecision(cc, d.id);
  const smart = c.stats.smarts >= 55;
  const choices: EventChoice[] = [
    {
      label: `File it yourself, standard (${money(o.standard)} back)`, sublabel: "Quick and safe",
      effect: (cc) => { cc.taxStyle = { k: "standard", age: cc.age, paid }; cc.money += o.standard; result = `You filed in an evening. A refund of ${money(o.standard)} arrived in the spring.`; done(cc); },
      resultText: () => result,
    },
    {
      label: `Hire an accountant (${money(o.accountant.refund - o.accountant.fee)} back after fees)`, sublabel: `${money(o.accountant.fee)} fee. They know where the deductions hide`, disabled: o.accountant.refund <= o.accountant.fee,
      effect: (cc) => { cc.taxStyle = { k: "accountant", age: cc.age, paid }; cc.money += o.accountant.refund - o.accountant.fee; result = `Your accountant found deductions you'd never have thought of. ${money(o.accountant.refund)} back, less their ${money(o.accountant.fee)}.`; done(cc); },
      resultText: () => result, tone: "good",
    },
    {
      label: `Itemise it yourself (up to ${money(o.itemise)} back)`, sublabel: smart ? "You're sharp enough to manage it" : "Fiddly. Easy to get wrong",
      effect: (cc) => {
        cc.taxStyle = { k: "itemise", age: cc.age, paid };
        const ok = random() < (smart ? 0.85 : 0.55);
        if (ok) { cc.money += o.itemise; result = `Receipts, spreadsheets, a long weekend. ${money(o.itemise)} back.`; }
        else { const r = Math.round(o.itemise * 0.25); cc.money += r; result = `You missed half the claims and a form. Only ${money(r)} back.`; }
        done(cc);
      },
      resultText: () => result,
    },
    {
      label: `Stretch the numbers (${money(o.fudge)} back)`, sublabel: "Risky: an audit means paying it all back with a penalty", tone: "danger",
      effect: (cc) => {
        cc.taxStyle = { k: "fudge", age: cc.age, paid };
        cc.money += o.fudge; cc.audit = { age: cc.age, refund: o.fudge };
        remember(cc, "tax_fudge", "You padded a tax return and hoped nobody would check.", "Trouble", { unique: false, who: String(cc.age) });
        result = `You rounded up a few expenses and invented a few more. ${money(o.fudge)} back, and a quiet feeling of dread.`;
        done(cc);
      },
      resultText: () => result,
    },
    {
      label: "Don't file", sublabel: `A penalty of about ${money(o.penalty)}`, tone: "danger",
      effect: (cc) => { cc.money -= o.penalty; cc.creditScore = clamp((cc.creditScore ?? 650) - 10, 300, 850); result = `You put it off, then put it off again. The late penalty was ${money(o.penalty)}.`; done(cc); },
      resultText: () => result,
    },
  ];
  return eventFor(`txfile-${d.id}`, `Tax season. You paid ${money(paid)} in tax this year. Time to square it with the tax office, and how you do it is up to you.`, choices);
});

registerDecision("txAudit", (c, _w, d) => {
  const refund = Number(d.data?.refund ?? 0);
  if (refund <= 0) return null;
  const pay = Math.round(refund * 1.5);
  const lawyer = Math.round(Math.max(900 * li(c), refund * 0.3));
  let result = "";
  const done = (cc: Character) => finishDecision(cc, d.id);
  return eventFor(`txaudit-${d.id}`, `A letter from the tax office: your return from last year has been selected for audit. They'd like receipts for expenses you're fairly sure were never real.`, [
    {
      label: `Pay it back with the penalty (${money(pay)})`, sublabel: "End it quietly",
      effect: (cc) => { cc.money -= pay; cc.stress = clamp((cc.stress ?? 25) + 4); result = `You wrote the cheque and the file was closed. It was an expensive refund in the end.`; done(cc); },
      resultText: () => result,
    },
    {
      label: `Fight it with a tax lawyer (${money(lawyer)})`, sublabel: "A coin flip. If you lose it's worse", disabled: c.money < lawyer,
      effect: (cc) => {
        cc.money -= lawyer;
        if (random() < 0.4) result = "Your lawyer found a technicality and the case was dropped. You'll never be sure whether you were lucky or good.";
        else {
          cc.money -= pay * 2;
          cc.criminalRecord = refund > 12000 * li(cc) ? true : cc.criminalRecord;
          changeStat(cc, "happiness", -6, "A tax fraud finding");
          result = `You lost. The penalty was double${refund > 12000 * li(cc) ? ", and it went on your record as fraud" : ""}.`;
        }
        done(cc);
      },
      resultText: () => result, tone: "danger",
    },
  ]);
});

// ------------------------------------------------------------------ retirement

export type Outlook = { status: "Comfortable" | "On track" | "Behind" | "Far behind"; projected: number; atAge: number; yearsCovered: number; pension: number; need: number };

// where your savings land at retirement age, and how many years of the gap they'd cover
export function retirementOutlook(c: Character, world: WorldState): Outlook {
  const target = Math.max(retireAge(c), c.age);
  const years = Math.max(0, target - c.age);
  const gross = c.job ? c.job.salary : c.peakSalary ?? 0;
  const contrib = (c.retirement?.contributionRate ?? 0) * gross * 1.3;
  let bal = retirementBalance(c);
  for (let i = 0; i < years; i++) bal = bal * 1.05 + contrib;
  const pension = pensionIncome({ ...c, age: target, retired: true } as Character, world);
  const need = Math.round(Math.max(yearlyCosts(c), 14000 * li(c)) * 0.8);
  const gap = Math.max(1, need - pension);
  const savings = bal + Math.max(0, c.money) * 0.5;
  const yearsCovered = Math.min(60, savings / gap);
  const status = yearsCovered >= 25 ? "Comfortable" : yearsCovered >= 15 ? "On track" : yearsCovered >= 7 ? "Behind" : "Far behind";
  return { status, projected: Math.round(bal), atAge: target, yearsCovered: Math.round(yearsCovered), pension, need };
}

export const isRetiredIncome = (c: Character): boolean => !c.job && !c.partTime && !c.business && (c.retired || c.age >= retireAge(c));

// retirees draw down their savings to cover the bills (called from finance.tapFund's cousin in debt/location)
export function tapRetirement(c: Character, need: number): number {
  const r = c.retirement;
  if (!r || r.balance <= 0 || need <= 0 || c.age < 60 || !isRetiredIncome(c)) return 0;
  const take = Math.min(r.balance, Math.ceil(need));
  r.balance -= take;
  c.money += take;
  c.yearLog.push(`You drew ${money(take)} from your retirement savings to cover the bills.`);
  return take;
}

export function tickRetirementLife(c: Character, world: WorldState): void {
  if (c.age < 55 || c.inJail) return;
  const decisions = c.decisions ?? [];
  const busy = decisions.some((d) => d.kind === "rtNudge" || d.kind === "rtBroke");
  // top the account up into cash for the year ahead when a retiree is short
  if (isRetiredIncome(c) && c.age >= 60) {
    const want = Math.round(yearlyCosts(c) * 0.5);
    if (c.money < want) tapRetirement(c, want - c.money);
  }
  // time to decide
  const ra = retireAge(c);
  const tired = c.stats.health < 35 && c.age >= 58;
  if (!busy && c.job && !c.retired && (c.age >= ra - 3 && c.age <= ra + 6 || tired) && c.retireNudge !== c.age && random() < 0.35) {
    c.retireNudge = c.age;
    queueDecision(c, { kind: "rtNudge", data: { tired } });
    return;
  }
  // the money has run out
  const dry = isRetiredIncome(c) && c.age >= 66 && (c.retirement?.balance ?? 0) < 500 && c.money < yearlyCosts(c) * 0.25 && (c.fund?.balance ?? 0) < 500;
  if (!busy && dry && (c.brokeAge === undefined || c.age - c.brokeAge >= 3)) {
    c.brokeAge = c.age;
    queueDecision(c, { kind: "rtBroke" });
  }
  void world;
}

registerDecision("rtNudge", (c, w, d) => {
  if (c.retired || !c.job) return null;
  const out = retirementOutlook(c, w);
  const tired = !!d.data?.tired;
  let result = "";
  const done = (cc: Character) => finishDecision(cc, d.id);
  const text = tired
    ? "Your body has started sending invoices. Everyone around you says it's time to stop."
    : `The retirement parties at work are getting harder to ignore. At your current pace your savings would be ${out.status.toLowerCase()}: about ${out.yearsCovered} years of the gap covered.`;
  return eventFor(`rtnudge-${d.id}`, text, [
    {
      label: "Retire now", sublabel: out.status === "Far behind" ? "You'd be stretching it thin" : "Close the door, with a cake",
      effect: (cc) => { retire(cc); result = "You cleared your desk and walked out into a Tuesday afternoon with nowhere to be."; done(cc); },
      resultText: () => result, tone: out.status === "Far behind" ? "danger" : "good",
    },
    {
      label: "One more year", sublabel: "More savings, a bigger pension",
      effect: (cc) => { cc.stress = clamp((cc.stress ?? 25) + 2); result = "You told them one more year. They'd heard that before."; done(cc); },
      resultText: () => result,
    },
  ]);
});

registerDecision("rtBroke", (c, _w, d) => {
  if (!isRetiredIncome(c)) return null;
  const W = WELFARE[c.originRegion ?? "us"];
  const kid = c.relationships.find((r) => r.alive && r.type === "child" && ageOf(c, r) >= 24 && r.level >= 35);
  const aid = Math.round(W.pension * 9000 * li(c) * 0.6);
  let result = "";
  const done = (cc: Character) => finishDecision(cc, d.id);
  const choices: EventChoice[] = [];
  if (kid) {
    const k = kid.name.split(" ")[0];
    choices.push({
      label: `Move in with ${k}`, sublabel: "They offered. It's a roof, and a loss of independence",
      effect: (cc) => {
        if (cc.residence) { cc.residence.housing = "family"; cc.residence.rent = undefined; cc.residence.rentKey = undefined; cc.residence.since = cc.age; cc.residence.arrears = 0; }
        if (cc.home) { const v = cc.home.value - cc.home.mortgageBalance; sellHome(cc); afterSellHome(cc); if (cc.residence) cc.residence.housing = "family"; void v; }
        const kk = cc.relationships.find((r) => r.id === kid.id); if (kk) kk.level = clamp(kk.level + 4);
        changeStat(cc, "happiness", -3, "Giving up your own place");
        result = `${k} cleared out the spare room and wouldn't hear a word of thanks. You'd never felt so much like a guest in your own life.`;
        done(cc);
      },
      resultText: () => result,
    });
  }
  if (c.home) {
    choices.push({
      label: "Sell the house and downsize", sublabel: "Free the equity, move somewhere smaller",
      effect: (cc) => { if (cc.home) { sellHome(cc); afterSellHome(cc); } result = "The house that held your whole life went to a young couple with a dog. The money will last, but you'll miss the garden."; done(cc); },
      resultText: () => result,
    });
  }
  choices.push({
    label: `Apply for state assistance (${money(aid)} a year)`, sublabel: "Forms, queues and a dent in your pride",
    effect: (cc) => { cc.money += aid; changeStat(cc, "happiness", -2, "Asking for help"); cc.yearLog.push(`You got ${money(aid)} in support this year.`); result = "A caseworker was kind and a form was not. You walked out with some breathing room."; done(cc); },
    resultText: () => result,
  });
  choices.push({
    label: "Pick up odd jobs", sublabel: "Your knees will complain",
    effect: (cc) => { const pay = Math.round(randomInt(2500, 6500) * li(cc)); cc.money += pay; changeStat(cc, "health", -3, "Working too late in life"); result = `You found work at a hardware store, stacking shelves at your age. It brought in ${money(pay)}.`; done(cc); },
    resultText: () => result,
  });
  return eventFor(`rtbroke-${d.id}`, "The savings you counted on are gone, and the pension doesn't stretch to the end of the month. You sit at the kitchen table with the bills spread out like a hand of cards you can't win.", choices);
});
