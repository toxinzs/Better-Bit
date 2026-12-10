import { Character, EventChoice, LifeEvent, Loan } from "../types";
import { clamp } from "./util";
import { annuity, ensureFinance, quotedApr, tapFund } from "./finance";
import { LoanListing, CreditCardListing } from "../data/loans";
import { registerDecision, queueDecision, finishDecision } from "./decisionQueue";
import { changeStat } from "./stats";
import { afterSellHome } from "./location";
import { remember } from "./memory";
import { money, tell } from "./personMemory";
import { random, nowMs } from "./rng";

// Debt with teeth (v2.17). Rates follow your credit score. A payment you can't cover is MISSED, not
// quietly overdrawn: it costs a late fee and credit points, then collections call, then the debt goes
// to default and part of your pay is garnished. A mortgage you can't cover ends in foreclosure.
// Being in the red also costs overdraft fees. Ways out: negotiate, a payment plan, consolidation,
// credit counselling, family, and (the last resort) bankruptcy.

const CREDIT_CARD_MIN_PAYMENT_RATE = 0.05;
const CREDIT_CARD_MIN_PAYMENT_FLOOR = 25;
const LATE_FEE = 0.08; // of the payment you missed
const DEFAULT_GROWTH = 0.04; // collection fees pile onto a defaulted balance
const OVERDRAFT_RATE = 0.1;
const GARNISH_PCT = 0.25;

let idCounter = 0;
function newLoanId(prefix: string): string {
  idCounter += 1;
  return `${prefix}-${nowMs()}-${idCounter}`;
}

export const inCounselling = (c: Character): boolean => !!c.counselling && c.counselling.until > c.age;

export function takeOutLoan(c: Character, listing: LoanListing): boolean {
  const loans = ensureFinance(c);
  if (inCounselling(c)) return false;
  const apr = listing.name === "Payday Advance" ? listing.apr : quotedApr(listing.apr, c.creditScore ?? 650);
  // simple interest, spread evenly across the term
  const totalRepay = Math.round(listing.amount * (1 + apr * listing.termYears));
  const yearlyPayment = Math.round(totalRepay / listing.termYears);
  loans.push({
    id: newLoanId("loan"),
    kind: "personal",
    name: listing.name,
    balance: totalRepay,
    apr,
    minPayment: yearlyPayment,
  });
  c.money += listing.amount;
  c.yearLog.push(
    `You took out a ${listing.name} at ${(apr * 100).toFixed(0)}%: +${money(listing.amount)} now, ${money(yearlyPayment)}/yr for ${listing.termYears} year${listing.termYears === 1 ? "" : "s"}.`,
  );
  return true;
}

export function openCreditCard(c: Character, listing: CreditCardListing): boolean {
  const loans = ensureFinance(c);
  if (loans.some((l) => l.kind === "creditCard") || inCounselling(c)) return false;
  const apr = quotedApr(listing.apr, c.creditScore ?? 650);
  loans.push({
    id: newLoanId("card"),
    kind: "creditCard",
    name: listing.name,
    balance: 0,
    apr,
    minPayment: 0,
    limit: listing.limit,
  });
  c.yearLog.push(`You were approved for a ${listing.name} (${money(listing.limit)} limit, ${(apr * 100).toFixed(0)}% APR).`);
  return true;
}

export function chargeCard(c: Character, loanId: string, amount: number): boolean {
  const loans = ensureFinance(c);
  const loan = loans.find((l) => l.id === loanId && l.kind === "creditCard");
  if (!loan || amount <= 0 || loan.defaulted) return false;
  const available = (loan.limit ?? 0) - loan.balance;
  if (amount > available) return false;
  loan.balance += amount;
  c.money += amount;
  c.yearLog.push(`You put ${money(amount)} on your ${loan.name}.`);
  return true;
}

export function payDownLoan(c: Character, loanId: string, amount: number): boolean {
  const loans = ensureFinance(c);
  const loan = loans.find((l) => l.id === loanId);
  if (!loan || amount <= 0 || c.money < amount) return false;
  const applied = Math.min(amount, loan.balance);
  c.money -= applied;
  loan.balance -= applied;
  c.yearLog.push(`You put ${money(applied)} toward your ${loan.name}.`);
  if (loan.balance <= 0) {
    c.yearLog.push(`You paid off your ${loan.name}!`);
    c.creditScore = clamp((c.creditScore ?? 650) + (loan.defaulted ? 25 : 12), 300, 850);
    c.loans = loans.filter((l) => l.id !== loanId);
  } else if (loan.missed && applied >= loan.minPayment) loan.missed = 0;
  return true;
}

// ------------------------------------------------------------------ ways out

export const debtsToConsolidate = (c: Character): Loan[] => (c.loans ?? []).filter((l) => (l.kind === "personal" || l.kind === "creditCard") && l.balance > 0 && !l.defaulted);

export function consolidationCheck(c: Character): { ok: boolean; reason?: string; total?: number; fee?: number; apr?: number } {
  const debts = debtsToConsolidate(c);
  if (inCounselling(c)) return { ok: false, reason: "You're on a counselling plan: no new credit until it ends." };
  if (debts.length < 2) return { ok: false, reason: "You need at least two debts to roll together." };
  if ((c.creditScore ?? 650) < 560) return { ok: false, reason: "No bank will consolidate at your score. Try credit counselling." };
  const total = debts.reduce((a, l) => a + l.balance, 0);
  return { ok: true, total, fee: Math.round(total * 0.03), apr: quotedApr(0.11, c.creditScore ?? 650) };
}

export function consolidate(c: Character): boolean {
  const chk = consolidationCheck(c);
  if (!chk.ok || !chk.total || !chk.apr) return false;
  const debts = debtsToConsolidate(c);
  const balance = Math.round(chk.total + (chk.fee ?? 0));
  const years = 5;
  const total = Math.round(balance * (1 + chk.apr * years));
  for (const d of debts) {
    if (d.kind === "creditCard") { d.balance = 0; d.missed = 0; }
  }
  c.loans = (c.loans ?? []).filter((l) => !(l.kind !== "student" && l.kind !== "creditCard" && debts.includes(l)));
  c.loans.push({ id: newLoanId("loan"), kind: "personal", name: "Consolidation Loan", balance: total, apr: chk.apr, minPayment: Math.round(total / years) });
  c.creditScore = clamp((c.creditScore ?? 650) + 8, 300, 850);
  c.yearLog.push(`You rolled ${debts.length} debts into one ${years}-year loan at ${(chk.apr * 100).toFixed(0)}%. One payment of ${money(Math.round(total / years))} a year. (-${money(chk.fee ?? 0)} fee)`);
  return true;
}

export function counsellingCheck(c: Character): { ok: boolean; reason?: string } {
  if (inCounselling(c)) return { ok: false, reason: "You're already on a plan." };
  const debts = (c.loans ?? []).filter((l) => (l.kind === "personal" || l.kind === "creditCard") && l.balance > 0);
  if (debts.length === 0) return { ok: false, reason: "You have no cards or loans to work on." };
  if (debts.some((l) => l.defaulted)) return { ok: false, reason: "It's too late for counselling: a debt has already gone to collections." };
  if ((c.creditScore ?? 650) >= 700 && !debts.some((l) => (l.missed ?? 0) > 0)) return { ok: false, reason: "You're in good shape. Counselling is for people who are struggling." };
  return { ok: true };
}

export function startCounselling(c: Character): boolean {
  if (!counsellingCheck(c).ok) return false;
  const fee = 300;
  c.money -= fee;
  for (const l of c.loans ?? []) {
    if ((l.kind !== "personal" && l.kind !== "creditCard") || l.balance <= 0) continue;
    l.missed = 0;
    if (l.kind === "creditCard") l.apr = Math.min(l.apr, 0.08);
    else l.balance = Math.round(l.balance * 0.92); // fees and penalties waived
  }
  c.counselling = { since: c.age, until: c.age + 3 };
  c.stress = clamp((c.stress ?? 25) - 6);
  c.yearLog.push(`You signed up for credit counselling. Rates cut, penalties waived, and no new credit for three years. -${money(fee)}`);
  remember(c, "credit_counselling", "You sat across from a counsellor and admitted you were in trouble. It was the start of getting out.", "Money");
  return true;
}

// ------------------------------------------------------------------ garnishment

// a defaulted debt takes a slice of every pay packet until it's cleared. Returns what was taken.
export function takeGarnish(c: Character, net: number): number {
  if (!c.garnish) return 0;
  const bad = (c.loans ?? []).filter((l) => l.defaulted && l.balance > 0);
  if (bad.length === 0) { c.garnish = undefined; return 0; }
  let left = Math.round(net * c.garnish.pct);
  let taken = 0;
  for (const l of bad) {
    const pay = Math.min(left, l.balance);
    l.balance -= pay;
    left -= pay;
    taken += pay;
    if (left <= 0) break;
  }
  const cleared = bad.filter((l) => l.balance <= 0);
  for (const l of cleared) c.yearLog.push(`Your ${l.name} was finally paid off through the garnishment.`);
  c.loans = (c.loans ?? []).filter((l) => l.balance > 0);
  if (!c.loans.some((l) => l.defaulted)) c.garnish = undefined;
  if (taken > 0) c.yearLog.push(`${money(taken)} of your pay went straight to the collectors.`);
  return taken;
}

// ------------------------------------------------------------------ the yearly tick

function foreclose(c: Character): void {
  const h = c.home;
  if (!h) return;
  const sale = Math.round(h.value * 0.85);
  const toBank = Math.min(sale, h.mortgageBalance);
  const rest = sale - toBank;
  c.money += rest;
  c.home = null;
  afterSellHome(c);
  c.creditScore = clamp((c.creditScore ?? 650) - 80, 300, 850);
  changeStat(c, "happiness", -12, "Losing your home");
  c.stress = clamp((c.stress ?? 25) + 10);
  c.yearLog.push(`The bank foreclosed on your ${h.name} and sold it for ${money(sale)}. ${rest > 0 ? `After the mortgage you were left with ${money(rest)}.` : "It covered what you owed and nothing more."}`);
  c.fullLog.push({ age: c.age, text: `You lost your ${h.name} to foreclosure.` });
  remember(c, "foreclosed", `The bank took your ${h.name}. You can still remember the sound of the sign going into the lawn.`, "Money");
}

export function tickDebt(c: Character): void {
  const loans = ensureFinance(c);
  const why: string[] = [];
  let scoreDelta = 0;
  let yearlyDue = c.home && c.home.mortgageBalance > 0 ? Math.min(c.home.yearlyPayment, c.home.mortgageBalance) : 0;
  let anyTrouble = false;
  const newlyLate: Loan[] = [];

  if (c.money < 0) tapFund(c, -c.money);
  if (loans.length > 0) {
    let available = Math.max(0, c.money) + (c.fund?.balance ?? 0);
    for (const loan of loans) {
      if (loan.defaulted) {
        // collection fees pile on until it's cleared (garnishment pays it down)
        loan.balance += Math.round(loan.balance * DEFAULT_GROWTH);
        anyTrouble = true;
        continue;
      }
      let due = 0;
      if (loan.kind === "creditCard") {
        loan.balance += Math.round(loan.balance * loan.apr);
        due = loan.balance > 0 ? Math.min(loan.balance, Math.max(CREDIT_CARD_MIN_PAYMENT_FLOOR, Math.round(loan.balance * CREDIT_CARD_MIN_PAYMENT_RATE))) : 0;
      } else if (loan.kind === "student") {
        loan.balance += Math.round(loan.balance * loan.apr); // interest builds the whole time
        due = loan.deferred ? 0 : Math.min(loan.minPayment, loan.balance);
      } else {
        due = Math.min(loan.minPayment, loan.balance);
      }
      yearlyDue += due;
      if (due <= 0) continue;
      if (available >= due) {
        available -= due;
        if (c.money < due) tapFund(c, due - c.money);
        c.money -= due;
        loan.balance -= due;
        loan.missed = 0;
        if (loan.kind === "creditCard") {
          const utilization = loan.limit ? loan.balance / loan.limit : 0;
          scoreDelta += utilization > 0.7 ? -3 : utilization > 0.3 ? 0 : 2;
          if (utilization > 0.7) why.push("Your card is nearly maxed out");
        } else scoreDelta += 2;
      } else {
        // missed: nothing is paid, a late fee lands on the balance, and it goes on your record
        const miss = (loan.missed ?? 0) + 1;
        loan.missed = miss;
        const fee = Math.round(due * LATE_FEE);
        loan.balance += fee;
        const hit = 25 + 10 * miss;
        scoreDelta -= hit;
        why.push(`Missed a payment on your ${loan.name} (-${hit})`);
        c.yearLog.push(`You couldn't make the ${money(due)} payment on your ${loan.name}. A ${money(fee)} late fee was added.`);
        anyTrouble = true;
        newlyLate.push(loan);
      }
    }
    // collections
    for (const loan of newlyLate) {
      const miss = loan.missed ?? 0;
      if (loan.collateral === "car" && miss >= 2 && c.car) {
        // the lender takes the car; what it fetches comes off the debt
        const car = c.car;
        const fetched = Math.round(car.value * 0.5);
        loan.balance = Math.max(0, loan.balance - fetched);
        loan.collateral = undefined;
        loan.missed = 0;
        c.car = null;
        scoreDelta -= 40;
        why.push(`Your ${car.name} was repossessed (-40)`);
        changeStat(c, "happiness", -6, "Losing your car");
        c.yearLog.push(`The lender repossessed your ${car.name} and sold it for ${money(fetched)}.${loan.balance > 0 ? ` You still owe ${money(loan.balance)}.` : ""}`);
        c.fullLog.push({ age: c.age, text: `Your ${car.name} was repossessed.` });
        remember(c, "repossessed", `They came for the ${car.name} while you were out. You can still see the empty space.`, "Money");
        continue;
      }
      if (miss >= (loan.kind === "student" ? 4 : 3)) {
        loan.defaulted = true;
        loan.balance = Math.round(loan.balance * 1.15);
        c.garnish = c.garnish ?? { pct: GARNISH_PCT, since: c.age };
        scoreDelta -= 50;
        why.push(`${loan.name} went to collections (-50)`);
        c.yearLog.push(`${loan.name} went to collections. ${Math.round(GARNISH_PCT * 100)}% of your pay will be taken until it's paid.`);
        c.fullLog.push({ age: c.age, text: `You defaulted on a ${loan.name}.` });
        remember(c, "defaulted", `You stopped paying your ${loan.name} until the collectors took over.`, "Money", { unique: false, who: loan.id });
      } else if (miss === 2 && !(c.decisions ?? []).some((d) => d.kind === "dCollect")) {
        queueDecision(c, { kind: "dCollect", data: { loanId: loan.id } });
      }
    }
    const paidOff = loans.filter((l) => l.balance <= 0 && !l.defaulted);
    for (const l of paidOff) c.yearLog.push(`You paid off your ${l.name}!`);
    if (paidOff.length > 0) {
      scoreDelta += 15 * paidOff.length;
      why.push(`Paid off ${paidOff.length === 1 ? paidOff[0].name : paidOff.length + " debts"} (+${15 * paidOff.length})`);
      c.loans = loans.filter((l) => l.balance > 0);
    }
  }

  // a mortgage you can't cover
  const home = c.home;
  if (home && home.mortgageBalance > 0) {
    if (c.money < 0) {
      home.missed = (home.missed ?? 0) + 1;
      scoreDelta -= 30;
      why.push("You couldn't cover the mortgage (-30)");
      anyTrouble = true;
      if (home.missed >= 2) foreclose(c);
      else if (!(c.decisions ?? []).some((d) => d.kind === "dForeclose")) queueDecision(c, { kind: "dForeclose" });
    } else if (home.missed) home.missed = 0;
  }

  // the red costs money of its own
  if (c.money < 0) {
    const fee = Math.round(-c.money * OVERDRAFT_RATE);
    c.money -= fee;
    scoreDelta -= 15;
    why.push("You're overdrawn (-15)");
    c.yearLog.push(`You're deep in the red. Overdraft fees and interest came to ${money(fee)}, and lenders are noticing.`);
    anyTrouble = true;
  }

  // counselling keeps you honest, and rewards a clean year
  if (c.counselling) {
    if (!anyTrouble && c.counselling.until > c.age) { scoreDelta += 10; why.push("A clean year on your plan (+10)"); }
    if (c.counselling.until <= c.age) {
      c.counselling = undefined;
      scoreDelta += 20;
      why.push("You finished your counselling plan (+20)");
      c.yearLog.push("You finished your credit-counselling plan. Lenders will talk to you again.");
    }
  }

  // the weight of it
  const income = c.budget && c.budget.age === c.age ? c.budget.income : 0;
  const dti = income > 0 ? yearlyDue / income : yearlyDue > 0 ? 1 : 0;
  if (anyTrouble || c.garnish) {
    c.stress = clamp((c.stress ?? 25) + 8);
    changeStat(c, "happiness", -3, "Debt collectors");
  } else if (dti > 0.45) {
    c.stress = clamp((c.stress ?? 25) + 4);
    changeStat(c, "happiness", -2, "Heavy debt");
    why.push("Debt payments take over 45% of what you earn");
  }

  const before = c.creditScore ?? 650;
  c.creditScore = clamp(before + scoreDelta, 300, 850);
  // a bankruptcy stays on your record for seven years
  if (c.bankruptAge !== undefined && c.age - c.bankruptAge < 7) c.creditScore = Math.min(c.creditScore, 540);
  if (c.creditScore !== before || why.length) c.creditNote = { age: c.age, delta: c.creditScore - before, why };
}

// ------------------------------------------------------------------ decisions

const eventFor = (id: string, text: string, choices: EventChoice[]): LifeEvent => ({ id, minAge: 0, maxAge: 999, who: "", logText: () => "", text: () => text, choices });

registerDecision("dCollect", (c, _w, d) => {
  const loan = (c.loans ?? []).find((l) => l.id === d.data?.loanId);
  if (!loan || loan.balance <= 0 || loan.defaulted) return null;
  const settle = Math.round(loan.balance * 0.6);
  const due = Math.max(loan.minPayment, 200);
  const helper = c.relationships.find((r) => r.alive && r.level >= 55 && (r.wealth ?? 0) >= 55 && ["mother", "father", "sibling", "friend", "partner"].includes(r.type));
  let result = "";
  const done = (cc: Character) => finishDecision(cc, d.id);
  const live = (cc: Character) => (cc.loans ?? []).find((l) => l.id === loan.id);
  const choices: EventChoice[] = [
    {
      label: `Settle for ${money(settle)}`, sublabel: "60% of it, and it's over", disabled: c.money < settle,
      effect: (cc) => {
        const l = live(cc);
        if (!l) return void done(cc);
        cc.money -= settle;
        cc.loans = (cc.loans ?? []).filter((x) => x.id !== l.id);
        cc.creditScore = clamp((cc.creditScore ?? 650) - 15, 300, 850);
        result = `They took ${money(settle)} and closed the account. It's marked "settled", which stings, but it's finished.`;
        done(cc);
      },
      resultText: () => result, tone: "good",
    },
    {
      label: "Set up a payment plan", sublabel: "Half the payments, a longer road",
      effect: (cc) => {
        const l = live(cc);
        if (!l) return void done(cc);
        l.minPayment = Math.max(50, Math.round(l.minPayment * 0.5));
        l.balance = Math.round(l.balance * 1.05);
        l.missed = 0;
        cc.creditScore = clamp((cc.creditScore ?? 650) - 10, 300, 850);
        result = `You agreed to ${money(l.minPayment)} a year. They added a 5% fee, but the calls stop.`;
        done(cc);
      },
      resultText: () => result,
    },
  ];
  if (helper) {
    choices.push({
      label: `Ask ${helper.name.split(" ")[0]} for help`, sublabel: `Swallow your pride (${money(due)})`,
      effect: (cc) => {
        const l = live(cc);
        const h = cc.relationships.find((r) => r.id === helper.id);
        if (!l || !h) return void done(cc);
        const ok = random() < 0.45 + (h.level - 50) / 150;
        if (ok) {
          h.ledger = (h.ledger ?? 0) - due;
          l.balance = Math.max(0, l.balance - due);
          l.missed = 0;
          tell(h, cc.age, "owing", `You borrowed ${money(due)} from them to stay out of collections.`, -0.5);
          result = `${h.name.split(" ")[0]} sighed and sent ${money(due)}. "Pay me back when you can." You will not forget this.`;
          if (l.balance <= 0) cc.loans = (cc.loans ?? []).filter((x) => x.id !== l.id);
        } else {
          h.level = clamp(h.level - 4);
          l.missed = 1;
          result = `${h.name.split(" ")[0]} said no, gently, which was worse. The collectors are still waiting.`;
        }
        done(cc);
      },
      resultText: () => result,
    });
  }
  choices.push({
    label: "Ignore them", sublabel: "It will go to collections", tone: "danger",
    effect: (cc) => {
      const l = live(cc);
      if (l) l.missed = 2; // one more miss and it defaults
      cc.stress = clamp((cc.stress ?? 25) + 4);
      result = "You let the phone ring. They'll be back, and next time they won't ask nicely.";
      done(cc);
    },
    resultText: () => result,
  });
  return eventFor(`dcollect-${d.id}`, `A collections agent calls about your ${loan.name}: ${money(loan.balance)} outstanding, two payments missed. "We can sort this out now, or we can sort it out the hard way."`, choices);
});

registerDecision("dForeclose", (c, _w, d) => {
  const h = c.home;
  if (!h || h.mortgageBalance <= 0) return null;
  const equity = Math.round(h.value * 0.95) - h.mortgageBalance;
  const mod = Math.round(h.yearlyPayment * 0.65);
  let result = "";
  const done = (cc: Character) => finishDecision(cc, d.id);
  const choices: EventChoice[] = [
    {
      label: "Sell the house now", sublabel: equity > 0 ? `You'd keep about ${money(equity)}` : "It would just clear the mortgage",
      effect: (cc) => {
        const hh = cc.home;
        if (!hh) return void done(cc);
        const sale = Math.round(hh.value * 0.95);
        const back = Math.max(0, sale - hh.mortgageBalance);
        cc.money += back;
        cc.home = null;
        afterSellHome(cc);
        cc.creditScore = clamp((cc.creditScore ?? 650) - 10, 300, 850);
        cc.yearLog.push(`You sold your ${hh.name} before the bank could. ${back > 0 ? `You walked away with ${money(back)}.` : ""}`);
        result = "It hurt, but you left on your own terms and kept what equity there was.";
        done(cc);
      },
      resultText: () => result,
    },
    {
      label: "Ask the bank to modify the loan", sublabel: `Payments drop to ${money(mod)}`,
      effect: (cc) => {
        const hh = cc.home;
        if (!hh) return void done(cc);
        if (random() < 0.7) {
          hh.yearlyPayment = mod;
          hh.mortgageBalance = Math.round(hh.mortgageBalance * 1.03);
          hh.missed = 0;
          cc.creditScore = clamp((cc.creditScore ?? 650) - 15, 300, 850);
          result = `They agreed. ${money(mod)} a year from here, for a longer term. You keep the house.`;
        } else {
          result = "They said no. The notice still stands. One more missed year and they take it.";
        }
        done(cc);
      },
      resultText: () => result,
    },
    {
      label: "Carry on and hope", sublabel: "One more miss and it's gone", tone: "danger",
      effect: (cc) => { cc.stress = clamp((cc.stress ?? 25) + 5); result = "You pinned the letter to the fridge and tried not to look at it."; done(cc); },
      resultText: () => result,
    },
  ];
  return eventFor(`dforeclose-${d.id}`, `A letter from the bank: you've missed your mortgage payment on the ${h.name}. If it happens again next year, they will start foreclosure.`, choices);
});
