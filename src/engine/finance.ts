import { Character, Loan } from "../types";

// Additive-optional-field pattern: old saves won't have `loans`/`creditScore`
// at all after JSON.parse, even though the type says they're always there.
// Call this before reading either field so downstream code can assume they exist.
export function ensureFinance(c: Character): Loan[] {
  if (!c.loans) c.loans = [];
  if (c.creditScore == null) c.creditScore = 650;
  return c.loans;
}

export function creditScoreLabel(score: number): string {
  if (score >= 800) return "Exceptional";
  if (score >= 740) return "Very Good";
  if (score >= 670) return "Good";
  if (score >= 580) return "Fair";
  return "Poor";
}

// ---- v2.17: what your credit score actually does ----

// Lenders price risk: a great score gets you a cheaper rate than the sticker, a poor one a much dearer one.
export function rateAdj(score: number): number {
  if (score >= 800) return -0.04;
  if (score >= 740) return -0.02;
  if (score >= 670) return 0;
  if (score >= 580) return 0.04;
  return 0.09;
}
export const quotedApr = (base: number, score: number): number => Math.max(0.03, base + rateAdj(score));

// level yearly payment for a loan at apr over n years
export function annuity(principal: number, apr: number, years: number): number {
  if (apr <= 0.0001) return Math.round(principal / years);
  return Math.round((principal * apr) / (1 - Math.pow(1 + apr, -years)));
}

export const MORTGAGE_BASE = 0.045;
export const MORTGAGE_MIN_SCORE = 580;

export function loanStatus(l: Loan): { label: string; tone: "ok" | "late" | "bad" } {
  if (l.defaulted) return { label: "In collections", tone: "bad" };
  if ((l.missed ?? 0) > 0) return { label: `Late (${l.missed} missed)`, tone: "late" };
  return { label: "Current", tone: "ok" };
}

export function creditTier(score: number): { label: string; blurb: string } {
  if (score >= 800) return { label: "Exceptional", blurb: "The best rates anywhere, and landlords and lenders say yes." };
  if (score >= 740) return { label: "Very Good", blurb: "Rates a notch below the sticker price." };
  if (score >= 670) return { label: "Good", blurb: "Standard rates." };
  if (score >= 580) return { label: "Fair", blurb: "Everything costs a few points more, and big loans are harder." };
  return { label: "Poor", blurb: "Dear rates, mortgages refused, and landlords want a bigger deposit." };
}

// the rainy-day fund (v2.19) steps in before a payment is missed: moves up to `need` of it into cash
export function tapFund(c: Character, need: number): number {
  let got = 0;
  const f = c.fund;
  if (f && f.balance > 0 && need > 0) {
    const take = Math.min(f.balance, Math.ceil(need));
    f.balance -= take;
    c.money += take;
    got += take;
    c.yearLog.push(`Your rainy-day fund covered a $${take.toLocaleString()} shortfall. This is exactly what it was for.`);
    c.worry = Math.max(0, (c.worry ?? 0) - 6);
  }
  // a retiree lives off their pension pot: no penalty after 60
  const left = need - got;
  const r = c.retirement;
  if (left > 0 && r && r.balance > 0 && c.retired && c.age >= 60) {
    const take = Math.min(r.balance, Math.ceil(left));
    r.balance -= take;
    c.money += take;
    got += take;
    c.yearLog.push(`You drew $${take.toLocaleString()} from your retirement savings to cover the bills.`);
  }
  return got;
}
