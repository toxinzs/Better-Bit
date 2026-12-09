import { Character, Underworld } from "../types";
import { clamp } from "./util";

// The shape of a criminal life, kept apart from the rules so everything can read it without
// import cycles. Created on first use; every reader tolerates it missing.

export function freshUnderworld(age: number): Underworld {
  return { heat: 0, rep: 0, dirty: 0, priors: 0, arrests: 0, timeServed: 0, scores: 0, haul: 0, laundered: 0, washedThisYear: 0, guilt: 0, crew: [], fronts: [], startedAge: age };
}

export const ug = (c: Character): Underworld => (c.under ??= freshUnderworld(c.age));

export const addHeat = (c: Character, n: number) => { const u = ug(c); u.heat = clamp(u.heat + n, 0, 100); };
export const addRep = (c: Character, n: number) => { const u = ug(c); u.rep = clamp(u.rep + n, 0, 100); };

export const heatWord = (h: number) => (h >= 80 ? "Wanted" : h >= 60 ? "Hot" : h >= 40 ? "Watched" : h >= 20 ? "Noticed" : h >= 5 ? "Low" : "Cold");
export const repWord = (r: number) => (r >= 80 ? "Feared" : r >= 60 ? "Respected" : r >= 40 ? "Known" : r >= 20 ? "Heard of" : r >= 5 ? "Nobody yet" : "Unknown");

export const isFugitive = (c: Character) => !!c.under?.fugitive;
export const isLayingLow = (c: Character) => (c.under?.lowUntil ?? -1) > c.age;

// the part of your cash that can't be explained, never more than you actually have
export const dirtyCash = (c: Character): number => Math.max(0, Math.min(c.under?.dirty ?? 0, Math.round(c.money)));
