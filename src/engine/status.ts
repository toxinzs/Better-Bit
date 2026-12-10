// The Life Status layer (overhaul phase 1).
//
// One place that answers "what is this person's situation right now?" so no
// system has to dig through raw fields, and so events, decisions and the
// Director can say what they need in plain words:
//
//   needs: ["adult"], blockedBy: ["wanted", "jailed"]
//
// Statuses are computed, never stored, so they can't drift out of date and old
// saves get them for free. Keep every rule here small and obvious; if a status
// needs a new field to be answerable, that is a sign the field belongs on the
// character first.

import type { Character, StatusKey } from "../types";
import { isFugitive, isLayingLow } from "./ugState";

export type { StatusKey };

type Rule = (c: Character) => boolean;

const owed = (c: Character) => (c.loans ?? []).reduce((a, l) => a + l.balance, 0);

const RULES: Record<StatusKey, Rule> = {
  jailed: (c) => !!c.inJail,
  wanted: (c) => isFugitive(c),
  onPaper: (c) => (c.reentry?.until ?? -1) > c.age || !!c.onAnkleMonitor,
  layingLow: (c) => isLayingLow(c),
  criminal: (c) => {
    const u = c.under;
    return !!u && (u.heat >= 15 || u.crew.length > 0 || u.fronts.length > 0 || (u.dirty ?? 0) > 0 || !!u.syndicate);
  },
  broke: (c) => c.money < 500 && (c.fund?.balance ?? 0) < 500,
  inDebt: (c) => owed(c) > Math.max(2000, c.money),
  homeless: (c) => c.residence?.housing === "homeless",
  ill: (c) => c.stats.health < 35 || (c.conditions ?? []).length > 0,
  famous: (c) => (c.social?.fame ?? 0) >= 20,
  retired: (c) => !!c.retired,
  student: (c) => ["elementary", "middle", "high"].includes(c.educationStage ?? "") || !!c.inCollege || !!c.higher,
  employed: (c) => !!c.job,
  minor: (c) => c.age < 18,
  adult: (c) => c.age >= 18,
  senior: (c) => c.age >= 65,
};

export function has(c: Character, key: StatusKey): boolean {
  return RULES[key](c);
}

export function statusOf(c: Character): StatusKey[] {
  return (Object.keys(RULES) as StatusKey[]).filter((k) => RULES[k](c));
}

/** True when every `needs` holds and no `blockedBy` does. Missing lists pass. */
export function allows(c: Character, needs?: StatusKey[], blockedBy?: StatusKey[]): boolean {
  if (needs && !needs.every((k) => RULES[k](c))) return false;
  if (blockedBy && blockedBy.some((k) => RULES[k](c))) return false;
  return true;
}

// ---- a few graded reads that more than one system wants ---------------------

export type WealthTier = "destitute" | "struggling" | "getting by" | "comfortable" | "wealthy" | "rich";

/** From a net-worth figure (see ledger.totalNetWorth), scaled loosely by age. */
export function wealthTier(netWorth: number): WealthTier {
  if (netWorth < 0) return "destitute";
  if (netWorth < 5_000) return "struggling";
  if (netWorth < 75_000) return "getting by";
  if (netWorth < 500_000) return "comfortable";
  if (netWorth < 5_000_000) return "wealthy";
  return "rich";
}

export type StressTier = "calm" | "tense" | "strained" | "breaking";
export function stressTier(c: Character): StressTier {
  const s = c.stress ?? 25;
  return s < 30 ? "calm" : s < 55 ? "tense" : s < 80 ? "strained" : "breaking";
}

/** How the people closest to you feel about you, 0-100. 50 if nobody is close. */
export function familyStanding(c: Character): number {
  const kin = c.relationships.filter(
    (r) => r.alive && ["mother", "father", "partner", "child", "sibling"].includes(r.type),
  );
  if (kin.length === 0) return 50;
  return Math.round(kin.reduce((a, r) => a + r.level, 0) / kin.length);
}
