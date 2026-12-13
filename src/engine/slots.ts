// Save slots: several lives kept side by side, each its own slot. This file is the pure part -
// what a slot card shows, which slot a new life gets, and how this device's slots and the cloud's
// are reconciled. No storage or network here, so scripts/test-slots.mjs can exercise all of it.

import type { Character, Appearance, Gender, RegionKey } from "../types";
import { netWorth } from "./assets";

export const MAX_SLOTS = 12;

export type SlotMeta = {
  id: string;
  name: string;
  age: number;
  alive: boolean;
  gender: Gender;
  region: RegionKey;
  avatarSeed: number;
  appearance?: Appearance;
  job?: string;
  place?: string;
  worth: number;
  updatedAt: number; // when this life was last written (ms)
  appVersion?: string;
  conflict?: boolean; // the cloud holds a different, newer copy of this life and you haven't chosen yet
};

export type SlotIndex = {
  active: string | null;
  slots: SlotMeta[];
  deleted: Record<string, number>; // slot id -> when it was deleted (so another device doesn't bring it back)
  base?: Record<string, number>; // slot id -> the write time both this device and the cloud last agreed on
};

export const emptyIndex = (): SlotIndex => ({ active: null, slots: [], deleted: {} });

export function summarize(c: Character, updatedAt: number, appVersion?: string): SlotMeta {
  const loc = (c as { location?: { city?: string } }).location;
  return {
    id: "",
    name: `${c.firstName} ${c.lastName}`.trim(),
    age: c.age,
    alive: c.alive,
    gender: c.gender,
    region: c.originRegion ?? "us",
    avatarSeed: c.avatarSeed ?? 0,
    appearance: c.appearance,
    job: c.job?.title,
    place: loc?.city,
    worth: Math.round(netWorth(c)),
    updatedAt,
    appVersion,
  };
}

export function nextSlotId(slots: { id: string }[], rand: () => number = Math.random): string {
  // random, not 1, 2, 3: two devices that each start a "first life" must not share a slot name
  const used = new Set(slots.map((s) => s.id));
  for (let i = 0; i < 50; i++) {
    const id = "l" + Math.floor(rand() * 36 ** 6).toString(36).padStart(6, "0");
    if (!used.has(id)) return id;
  }
  return "l" + Date.now().toString(36);
}

export type SyncAction =
  | { op: "push"; id: string }
  | { op: "pull"; id: string }
  | { op: "removeLocal"; id: string }
  | { op: "removeRemote"; id: string; at: number }
  | { op: "conflict"; id: string };

export type RemoteSlot = { id: string; updatedAt: number; deleted?: boolean };

// Two writes within this many ms count as the same save (clocks and write order are never exact).
const SAME = 1500;

/**
 * Decide what each slot needs, by comparing both sides with the last version they agreed on
 * (`base`). Only one side moved: copy it across. Both moved: that's a real conflict, so nothing is
 * overwritten and the player chooses. Never met before: the newer write wins. A delete beats an
 * older copy, and a deleted life is never brought back by a device that still has it.
 */
export function planSync(local: SlotIndex, remote: RemoteSlot[]): SyncAction[] {
  const out: SyncAction[] = [];
  const rem = new Map(remote.map((r) => [r.id, r]));
  const mine = new Map(local.slots.map((s) => [s.id, s]));
  const ids = new Set<string>([...rem.keys(), ...mine.keys(), ...Object.keys(local.deleted)]);
  for (const id of ids) {
    const l = mine.get(id);
    const r = rem.get(id);
    const ldel = local.deleted[id];
    if (l && r && !r.deleted) {
      if (Math.abs(l.updatedAt - r.updatedAt) <= SAME) continue;
      const base = local.base?.[id];
      if (base === undefined) out.push(r.updatedAt > l.updatedAt ? { op: "pull", id } : { op: "push", id });
      else {
        const lMoved = l.updatedAt > base + SAME;
        const rMoved = r.updatedAt > base + SAME;
        if (lMoved && rMoved) out.push({ op: "conflict", id });
        else if (rMoved) out.push({ op: "pull", id });
        else if (lMoved) out.push({ op: "push", id });
      }
    } else if (l && r?.deleted) {
      out.push(r.updatedAt >= l.updatedAt ? { op: "removeLocal", id } : { op: "push", id });
    } else if (l && !r) {
      out.push({ op: "push", id });
    } else if (!l && r && !r.deleted) {
      out.push(ldel !== undefined && ldel >= r.updatedAt ? { op: "removeRemote", id, at: ldel } : { op: "pull", id });
    } else if (!l && ldel !== undefined && (!r || (r.deleted && ldel > r.updatedAt))) {
      out.push({ op: "removeRemote", id, at: ldel });
    }
  }
  return out;
}

export function ago(ms: number, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - ms) / 1000));
  if (s < 45) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} hr ago`;
  const d = Math.round(h / 24);
  return d === 1 ? "yesterday" : `${d} days ago`;
}
