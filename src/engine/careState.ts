import type { Character } from "../types";

// Where you sleep in old age, kept apart from ageing.ts so housing and the budget can read it
// without importing the whole ageing engine.

/** Rent is paid by someone else (a grown child's spare room) or folded into a care home's fee. */
export const hostedAway = (c: Character): boolean => c.ageing?.living === "family" || c.ageing?.living === "care";

/** How much of the usual cost of living you still carry: a care home feeds you; a child's house half does. */
export const livingCover = (c: Character): number => (c.ageing?.living === "care" ? 0 : c.ageing?.living === "family" ? 0.4 : 1);
