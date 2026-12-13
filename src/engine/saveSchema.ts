// Save format and migrations (overhaul phase 1).
//
// What is stored: one envelope, versioned, holding the character, the world and
// which screen the player was on. What matters for the future: every change to
// the shape of a life gets a numbered migration here, so a save from any earlier
// version is brought forward instead of guessed at. Old saves are never dropped.
//
// Two layers of safety:
//  - the character carries `saveVersion`; migrations newer than it run in order;
//  - `backfill` then fills in anything a very old save is missing, the same way
//    the app always did, so even an unstamped (pre-2.24) save loads.
//
// This file has no storage code on purpose - it is pure data in, data out, so
// scripts/test-saves.mjs can exercise it without a device.

import type { Character, WorldState } from "../types";
import { ensurePeople } from "./people";
import { ensureSchool } from "./education";
import { ensureLocation } from "./location";
import { ensureAbroad } from "./immigration";
import { ensureBody } from "./body";
import { ensureSocial } from "./creatorCore";
import { createInitialWorldState } from "./worldState";

export const SAVE_VERSION = 2;

export type SaveScreen = "start" | "home" | "gameover";

export type SaveFile = {
  v: number;
  savedAt: number;
  appVersion?: string;
  character: Character | null;
  worldState: WorldState;
  screen: SaveScreen;
};

type Migration = { to: number; name: string; run: (c: Character, world: WorldState) => void };

// Add the next one here when the shape of a life changes. Each runs once per save.
const MIGRATIONS: Migration[] = [
  {
    to: 2,
    name: "overhaul foundation",
    run: (c) => {
      // the Director's pacing counter starts empty; nothing else changes shape
      c.directorYear ??= undefined;
    },
  },
];

/** The checks every loaded life goes through, new save or old. */
export function backfill(c: Character): void {
  ensurePeople(c);
  ensureSchool(c);
  ensureLocation(c);
  ensureAbroad(c);
  ensureBody(c);
  ensureSocial(c);
}

/** Bring a character from whatever version it was saved at up to SAVE_VERSION. */
export function migrateCharacter(c: Character, world: WorldState): { from: number; applied: string[] } {
  const from = c.saveVersion ?? 1;
  const applied: string[] = [];
  for (const m of MIGRATIONS) {
    if (m.to > from) {
      m.run(c, world);
      applied.push(m.name);
    }
  }
  c.saveVersion = SAVE_VERSION;
  backfill(c);
  return { from, applied };
}

const isCharacter = (c: unknown): c is Character => {
  const o = c as Character | null;
  return !!o && typeof o.firstName === "string" && typeof o.age === "number" && !!o.stats && Array.isArray(o.relationships);
};

export type ParseResult = { ok: true; file: SaveFile; migrated: { from: number; applied: string[] } | null } | { ok: false; error: string };

/**
 * Read a stored save (the v2 envelope, or the older bare {character, screen,
 * worldState} object) and bring it up to date. Never throws.
 */
export function parseSave(raw: string | null | undefined): ParseResult {
  if (!raw) return { ok: false, error: "empty" };
  let o: unknown;
  try {
    o = JSON.parse(raw);
  } catch {
    return { ok: false, error: "damaged" };
  }
  return parseSaveObject(o);
}

export function parseSaveObject(o: any): ParseResult {
  const character = o?.character ?? null;
  if (character !== null && !isCharacter(character)) return { ok: false, error: "not a life" };
  const worldState: WorldState = o?.worldState ?? createInitialWorldState();
  const screen: SaveScreen = o?.screen === "gameover" || o?.screen === "start" ? o.screen : "home";
  let migrated: { from: number; applied: string[] } | null = null;
  if (character) migrated = migrateCharacter(character, worldState);
  return {
    ok: true,
    file: { v: SAVE_VERSION, savedAt: typeof o?.savedAt === "number" ? o.savedAt : 0, appVersion: o?.appVersion, character, worldState, screen },
    migrated,
  };
}

export function serializeSave(character: Character | null, screen: SaveScreen, worldState: WorldState, appVersion?: string, savedAt: number = Date.now()): string {
  const file: SaveFile = { v: SAVE_VERSION, savedAt, appVersion, character, worldState, screen };
  return JSON.stringify(file);
}
