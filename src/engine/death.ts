// The one way a life ends.
//
// Old age, a failing body, a fight and a choice all used to set `alive = false`
// in their own corner of the code, and only the first one settled the estate -
// so a heir's inheritance and the family line quietly broke for the others.
// Everything that kills the player now goes through die().

import type { Character, WorldState } from "../types";
import { settleEstate } from "./estate";
import { totalNetWorth } from "./ledger";

export function die(c: Character, world: WorldState, cause: string, narration?: string): void {
  if (!c.alive) return; // a life only ends once
  c.alive = false;
  c.causeOfDeath = cause;
  if (narration) {
    c.yearLog.push(narration);
    c.fullLog.push({ age: c.age, text: narration });
  }
  settleEstate(c, totalNetWorth(c, world));
}
