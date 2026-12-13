import type { Budget, Character } from "../types";

// Where you sleep in old age, kept apart from ageing.ts so housing and the budget can read it
// without importing the whole ageing engine.

/** Rent is paid by someone else (a grown child's spare room) or folded into a care home's fee. */
export const hostedAway = (c: Character): boolean => c.ageing?.living === "family" || c.ageing?.living === "care";

/** How much of the usual cost of living you still carry: a care home feeds you; a child's house half does. */
export const livingCover = (c: Character): number => (c.ageing?.living === "care" ? 0 : c.ageing?.living === "family" ? 0.4 : 1);

/** This year's budget, made if nothing has written to it yet. */
export function budgetOf(c: Character): Budget {
  return c.budget && c.budget.age === c.age ? c.budget : (c.budget = { age: c.age, income: 0, tax: 0, rent: 0, living: 0, upkeep: 0 });
}
/** Money that has already left this year for a fixed cost: it counts in upkeep and is named in the breakdown. */
export function addUpkeep(c: Character, part: "home" | "kids" | "car" | "care" | "medicines", n: number): void {
  if (n <= 0) return;
  const b = budgetOf(c);
  b.upkeep += n;
  const parts = (b.parts ??= {});
  parts[part] = (parts[part] ?? 0) + n;
}
