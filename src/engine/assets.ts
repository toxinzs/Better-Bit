import { Character } from "../types";
import { CarListing, HomeListing } from "../data/assets";
import { MORTGAGE_BASE, MORTGAGE_MIN_SCORE, annuity, ensureFinance, quotedApr } from "./finance";
import { settleCarLoan } from "./car";

import { random, nowMs } from "./rng";
const CAR_RESALE_RATE = 0.65; // depreciation on resale
const HOME_DOWN_PAYMENT_RATE = 0.2;
const MORTGAGE_YEARS = 15;
const CAR_UPKEEP = 600; // per year

export const CAR_LOAN_YEARS = 5;
export const CAR_LOAN_MIN_SCORE = 560;

export function carLoanTerms(c: Character, listing: CarListing) {
  const down = Math.round(listing.price * 0.1);
  const apr = quotedApr(0.07, c.creditScore ?? 650);
  const principal = listing.price - down;
  const total = Math.round(principal * (1 + apr * CAR_LOAN_YEARS));
  return { down, apr, principal, total, payment: Math.round(total / CAR_LOAN_YEARS) };
}

export function canFinanceCar(c: Character, listing: CarListing): { ok: boolean; reason?: string } {
  const t = carLoanTerms(c, listing);
  if (c.age < 18) return { ok: false, reason: "You need to be 18 to sign a loan." };
  if (c.counselling && c.counselling.until > c.age) return { ok: false, reason: "No new credit while you're on a counselling plan." };
  if ((c.creditScore ?? 650) < CAR_LOAN_MIN_SCORE) return { ok: false, reason: `Lenders won't finance a car below a ${CAR_LOAN_MIN_SCORE} credit score.` };
  if ((c.loans ?? []).some((l) => l.collateral === "car")) return { ok: false, reason: "You're still paying off a car." };
  if (c.money < t.down) return { ok: false, reason: `You need $${t.down.toLocaleString()} down.` };
  return { ok: true };
}

export function buyCar(c: Character, listing: CarListing, financed = false): boolean {
  if (c.car) return false;
  if (financed) {
    if (!canFinanceCar(c, listing).ok) return false;
    const t = carLoanTerms(c, listing);
    c.money -= t.down;
    ensureFinance(c).push({
      id: `auto-${nowMs()}-${Math.floor(random() * 1e6)}`, kind: "auto", name: `${listing.name} loan`, balance: t.total, apr: t.apr, minPayment: t.payment, collateral: "car",
    });
    c.yearLog.push(`You financed a ${listing.name}: $${t.down.toLocaleString()} down, then $${t.payment.toLocaleString()} a year at ${(t.apr * 100).toFixed(1)}% for ${CAR_LOAN_YEARS} years.`);
  } else {
    if (c.money < listing.price) return false;
    c.money -= listing.price;
    c.yearLog.push(`You bought a ${listing.name}. -$${listing.price.toLocaleString()}`);
  }
  c.car = { name: listing.name, value: listing.price, bought: c.age, paid: listing.price, cond: listing.name === "Used Sedan" ? 55 : 95 };
  return true;
}

export function sellCar(c: Character): void {
  if (!c.car) return;
  const proceeds = Math.round(c.car.value * CAR_RESALE_RATE);
  const left = settleCarLoan(c, proceeds);
  c.money += left;
  c.yearLog.push(`You sold your ${c.car.name}. +$${proceeds.toLocaleString()}${left < proceeds ? ` ($${left.toLocaleString()} after the loan)` : ""}`);
  c.car = null;
}

export function mortgageRate(c: Character): number {
  return quotedApr(MORTGAGE_BASE, c.creditScore ?? 650);
}

export function canBuyHome(c: Character, listing: HomeListing): { ok: boolean; reason?: string; down: number; apr: number; payment: number } {
  const down = Math.round(listing.price * HOME_DOWN_PAYMENT_RATE);
  const apr = mortgageRate(c);
  const payment = annuity(listing.price - down, apr, MORTGAGE_YEARS);
  if ((c.creditScore ?? 650) < MORTGAGE_MIN_SCORE) return { ok: false, reason: `No lender will give you a mortgage below a ${MORTGAGE_MIN_SCORE} credit score (yours is ${c.creditScore ?? 650}).`, down, apr, payment };
  if (c.money < down) return { ok: false, reason: `You need $${down.toLocaleString()} for the down payment.`, down, apr, payment };
  return { ok: true, down, apr, payment };
}

export function buyHome(c: Character, listing: HomeListing): boolean {
  const chk = canBuyHome(c, listing);
  if (!chk.ok) return false;
  c.money -= chk.down;
  const loan = listing.price - chk.down;
  c.home = {
    name: listing.name,
    value: listing.price,
    mortgageBalance: loan,
    yearlyPayment: chk.payment,
    apr: chk.apr,
  };
  c.yearLog.push(`You bought a ${listing.name} with a ${(chk.apr * 100).toFixed(1)}% mortgage. Down payment: $${chk.down.toLocaleString()}, then $${chk.payment.toLocaleString()} a year.`);
  return true;
}

export function sellHome(c: Character): void {
  if (!c.home) return;
  const equity = c.home.value - c.home.mortgageBalance;
  c.money += Math.max(0, equity);
  c.yearLog.push(`You sold your ${c.home.name}.`);
  c.home = null;
}

export function netWorth(c: Character): number {
  const carValue = c.car?.value ?? 0;
  const homeEquity = c.home ? c.home.value - c.home.mortgageBalance : 0;
  const debt = (c.loans ?? []).reduce((sum, l) => sum + l.balance, 0);
  const rentals = (c.rentals ?? []).reduce((sum, r) => sum + r.value, 0);
  return c.money + carValue + homeEquity + rentals - debt;
}

// Mortgage payments and car upkeep can push money negative - there's no
// bankruptcy/foreclosure system yet, so overspending on assets carries a
// real, visible consequence (a negative balance) rather than being
// silently clamped at zero.
export function tickAssets(c: Character): void {
  if (c.home && c.home.mortgageBalance > 0) {
    // mortgages carry interest (older saves have none)
    if (c.home.apr) {
      const interest = Math.round(c.home.mortgageBalance * c.home.apr);
      c.home.mortgageBalance += interest;
      const relief = Math.round(interest * 0.2); // mortgage interest relief: owning gets a tax break renting doesn't
      if (relief > 0) { c.money += relief; c.yearLog.push(`Mortgage interest relief gave you back $${relief.toLocaleString()}.`); }
    }
    const payment = Math.min(c.home.yearlyPayment, c.home.mortgageBalance);
    c.money -= payment;
    c.home.mortgageBalance -= payment;
    if (c.home.mortgageBalance <= 0) {
      c.home.mortgageBalance = 0;
      c.yearLog.push(`You paid off your ${c.home.name}!`);
    }
  }
  if (c.car) {
    c.money -= CAR_UPKEEP;
  }
}
