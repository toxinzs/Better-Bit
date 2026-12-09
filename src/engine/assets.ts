import { Character } from "../types";
import { CarListing, HomeListing } from "../data/assets";
import { MORTGAGE_BASE, MORTGAGE_MIN_SCORE, annuity, quotedApr } from "./finance";

const CAR_RESALE_RATE = 0.65; // depreciation on resale
const HOME_DOWN_PAYMENT_RATE = 0.2;
const MORTGAGE_YEARS = 15;
const CAR_UPKEEP = 600; // per year

export function buyCar(c: Character, listing: CarListing): boolean {
  if (c.money < listing.price) return false;
  c.money -= listing.price;
  c.car = { name: listing.name, value: listing.price };
  c.yearLog.push(`You bought a ${listing.name}. -$${listing.price.toLocaleString()}`);
  return true;
}

export function sellCar(c: Character): void {
  if (!c.car) return;
  const proceeds = Math.round(c.car.value * CAR_RESALE_RATE);
  c.money += proceeds;
  c.yearLog.push(`You sold your ${c.car.name}. +$${proceeds.toLocaleString()}`);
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
    if (c.home.apr) c.home.mortgageBalance += Math.round(c.home.mortgageBalance * c.home.apr);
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
