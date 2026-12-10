// The Ledger (overhaul phase 1): one honest picture of what a person owns and
// owes. Net worth, the estate, the money screens and (later) taxes, audits and
// divorce all read this instead of adding up their own list of fields.
//
// Phase 1 is a read model: it describes the money the game already tracks, so
// nothing about play changes. Later phases route every transaction through
// here and give dirty money, taxes and trusts real lines of their own.

import type { Character, WorldState } from "../types";
import { netWorth } from "./assets";
import { portfolioValue } from "./stocks";
import { retirementBalance } from "./retirement";
import { groupValue } from "./empire";
import { luxuryValue } from "./luxury";
import { fundBalance } from "./hardship";
import { dirtyCash } from "./ugState";

/** What the player is worth. The single definition - everything else calls this. */
export function totalNetWorth(c: Character, world: WorldState): number {
  return netWorth(c) + portfolioValue(c, world) + retirementBalance(c) + groupValue(c) + luxuryValue(c) + fundBalance(c);
}

export type SheetLine = {
  key: string;
  label: string;
  amount: number;
  /** money that can't be explained - cash that would raise questions */
  dirty?: boolean;
};

export type BalanceSheet = {
  assets: SheetLine[];
  liabilities: SheetLine[];
  assetsTotal: number;
  liabilitiesTotal: number;
  net: number;
  cleanCash: number;
  dirtyCash: number;
};

const sum = (lines: SheetLine[]) => lines.reduce((a, l) => a + l.amount, 0);

export function balanceSheet(c: Character, world: WorldState): BalanceSheet {
  const assets: SheetLine[] = [];
  const liabilities: SheetLine[] = [];
  const add = (list: SheetLine[], key: string, label: string, amount: number, dirty?: boolean) => {
    if (amount !== 0) list.push({ key, label, amount, ...(dirty ? { dirty } : {}) });
  };

  const dirty = dirtyCash(c);
  const cash = Math.max(0, c.money);
  add(assets, "cash", "Cash", cash - dirty);
  add(assets, "dirty", "Unexplained cash", dirty, true);
  add(liabilities, "overdrawn", "Overdrawn", Math.max(0, -c.money));
  add(assets, "fund", "Rainy-day fund", fundBalance(c));
  add(assets, "investments", "Investments", portfolioValue(c, world));
  add(assets, "retirement", "Retirement", retirementBalance(c));
  add(assets, "home", "Home", c.home?.value ?? 0);
  add(liabilities, "mortgage", "Mortgage", c.home?.mortgageBalance ?? 0);
  add(assets, "car", "Car", c.car?.value ?? 0);
  add(assets, "rentals", "Rental properties", (c.rentals ?? []).reduce((a, r) => a + r.value, 0));
  add(assets, "companies", "Companies", groupValue(c));
  add(assets, "luxury", "Luxuries", luxuryValue(c));
  for (const l of c.loans ?? []) add(liabilities, "loan:" + l.id, l.name, l.balance);

  const assetsTotal = sum(assets);
  const liabilitiesTotal = sum(liabilities);
  return { assets, liabilities, assetsTotal, liabilitiesTotal, net: assetsTotal - liabilitiesTotal, cleanCash: cash - dirty, dirtyCash: dirty };
}
