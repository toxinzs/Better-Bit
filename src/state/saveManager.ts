// Save slots, end to end: lives stored side by side on this device and, when the game runs inside
// claude.ai, mirrored to the signed-in person's private cloud storage so they follow the person
// from device to device. The game store calls writeActive() after every change exactly as it used
// to call AsyncStorage; everything else here is the plumbing around that.

import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import type { Character } from "../types";
import { parseSave, type SaveFile } from "../engine/saveSchema";
import { MAX_SLOTS, SlotIndex, SlotMeta, emptyIndex, nextSlotId, planSync, summarize } from "../engine/slots";
import { cloudHead, cloudList, cloudPossible, cloudPull, cloudPush, cloudRemove, connectCloud } from "../engine/cloud";

const INDEX_KEY = "@better-bit/slots/index";
const slotKey = (id: string) => `@better-bit/slots/${id}`;
const bkKey = (id: string) => `@better-bit/slots/${id}/bk`;
// where the single-life versions kept their save (read once to bring that life across)
const LEGACY_KEYS = ["@better-bit/save/v2", "@better-bit/save/backup", "@better-bit/save/v1"];

export type CloudPhase = "unavailable" | "idle" | "connecting" | "syncing" | "ok" | "error";
type UI = {
  index: SlotIndex;
  ready: boolean;
  cloud: { phase: CloudPhase; lastSync: number | null; note: string | null };
};

export const useSlots = create<UI>(() => ({
  index: emptyIndex(),
  ready: false,
  cloud: { phase: cloudPossible() ? "idle" : "unavailable", lastSync: null, note: null },
}));

let index: SlotIndex = emptyIndex();
const lastText = new Map<string, { text: string; age: number }>(); // the previous write per slot, for the rolling backup
let firstSync = false;

const publish = () => useSlots.setState({ index: { ...index, slots: [...index.slots] } });
const setCloud = (p: Partial<UI["cloud"]>) => useSlots.setState((s) => ({ cloud: { ...s.cloud, ...p } }));
const safe = <T,>(p: Promise<T>): Promise<T | null> => p.catch(() => null);
const saveIndex = () => safe(AsyncStorage.setItem(INDEX_KEY, JSON.stringify(index)));

type Handlers = { applyRemote: (id: string, file: SaveFile) => void; activeRemoved: () => void };
let handlers: Handlers = { applyRemote: () => {}, activeRemoved: () => {} };
export const setSlotHandlers = (h: Handlers) => { handlers = h; };

// ---------------------------------------------------------------------------------- local

export async function initSlots(): Promise<void> {
  const raw = await safe(AsyncStorage.getItem(INDEX_KEY));
  let loaded: SlotIndex | null = null;
  try {
    const o = raw ? JSON.parse(raw) : null;
    if (o && Array.isArray(o.slots)) loaded = { active: o.active ?? null, slots: o.slots, deleted: o.deleted ?? {}, base: o.base ?? {} };
  } catch {
    loaded = null;
  }
  if (!loaded) {
    loaded = emptyIndex();
    // a life saved by an earlier version becomes the first slot
    for (const key of LEGACY_KEYS) {
      const text = await safe(AsyncStorage.getItem(key));
      const r = parseSave(text);
      if (!r.ok || !r.file.character) continue;
      const id = nextSlotId(loaded.slots);
      const at = r.file.savedAt || Date.now();
      await safe(AsyncStorage.setItem(slotKey(id), text as string));
      loaded.slots.push({ ...summarize(r.file.character, at, r.file.appVersion), id });
      loaded.active = id;
      break;
    }
  }
  index = loaded;
  await saveIndex();
  useSlots.setState({ index: { ...index }, ready: true });
}

export const activeSlotId = (): string | null => index.active;
export const slotCount = (): number => index.slots.length;
export const slotsFull = (): boolean => index.slots.length >= MAX_SLOTS;

/** The stored text of a slot: the live save, then the rolling backup. */
export async function readSlot(id: string): Promise<string[]> {
  const out: string[] = [];
  for (const k of [slotKey(id), bkKey(id)]) {
    const t = await safe(AsyncStorage.getItem(k));
    if (t) out.push(t);
  }
  return out;
}

export function setActive(id: string | null): void {
  index.active = id;
  publish();
  void saveIndex();
}

/** Called by the game store whenever the life changes. Creates the slot on the first write. */
export function writeActive(character: Character, text: string, savedAt: number, appVersion?: string): void {
  let id = index.active;
  if (!id) {
    if (index.slots.length >= MAX_SLOTS) return; // the UI stops a new life from starting when full
    id = nextSlotId(index.slots);
    index.active = id;
  }
  const prev = lastText.get(id);
  if (prev && prev.age !== character.age && prev.age >= 0) void safe(AsyncStorage.setItem(bkKey(id), prev.text)); // one bad year never costs a life
  lastText.set(id, { text, age: character.age });
  void safe(AsyncStorage.setItem(slotKey(id), text));
  const meta: SlotMeta = { ...summarize(character, savedAt, appVersion), id };
  const at = index.slots.findIndex((s) => s.id === id);
  if (at >= 0) meta.conflict = index.slots[at].conflict;
  if (at >= 0) index.slots[at] = meta;
  else index.slots.push(meta);
  publish();
  void saveIndex();
  schedulePush(id);
}

export async function deleteSlot(id: string): Promise<void> {
  index.slots = index.slots.filter((s) => s.id !== id);
  index.deleted[id] = Date.now();
  if (index.base) delete index.base[id];
  const wasActive = index.active === id;
  if (wasActive) index.active = null;
  lastText.delete(id);
  dirty.delete(id);
  await safe(AsyncStorage.removeItem(slotKey(id)));
  await safe(AsyncStorage.removeItem(bkKey(id)));
  publish();
  await saveIndex();
  if (firstSync) void syncNow();
}

// ---------------------------------------------------------------------------------- cloud

let queue: Promise<unknown> = Promise.resolve();
const enqueue = <T,>(fn: () => Promise<T>): Promise<T> => {
  const p = queue.then(fn, fn);
  queue = p.catch(() => {});
  return p;
};

const dirty = new Set<string>();
let timer: ReturnType<typeof setTimeout> | null = null;

function schedulePush(id: string): void {
  if (!firstSync || !cloudPossible()) return;
  dirty.add(id);
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => { timer = null; void flush(); }, 2500);
}

/**
 * Write one slot to the cloud, unless the cloud has moved on since this device last agreed with it
 * (another device played this life). In that case nothing is overwritten: the slot is marked and the
 * player chooses. Returns whether it was written.
 */
async function pushOne(l: NonNullable<Awaited<ReturnType<typeof connectCloud>>>, id: string, force = false): Promise<boolean> {
  const meta = index.slots.find((s) => s.id === id);
  const text = await safe(AsyncStorage.getItem(slotKey(id)));
  if (!meta || !text) return false;
  if (!force) {
    const head = await cloudHead(l, id);
    if (head && !head.deleted && Math.abs(head.updatedAt - meta.updatedAt) > 1500) {
      const base = index.base?.[id];
      const moved = base !== undefined ? head.updatedAt > base + 1500 : head.updatedAt > meta.updatedAt;
      if (moved) { meta.conflict = true; return false; }
    }
  }
  await cloudPush(l, id, meta, text);
  (index.base ??= {})[id] = meta.updatedAt;
  return true;
}

function flush(): Promise<void> {
  return enqueue(async () => {
    const ids = [...dirty];
    dirty.clear();
    if (!ids.length) return;
    const l = await connectCloud();
    if (!l) return;
    try {
      for (const id of ids) if (!index.slots.find((s) => s.id === id)?.conflict) await pushOne(l, id);
      publish();
      await saveIndex();
      const n = index.slots.filter((s) => s.conflict).length;
      setCloud({ phase: "ok", lastSync: Date.now(), note: n ? "A life was changed on two devices. Choose which version to keep." : null });
    } catch (e) {
      for (const id of ids) dirty.add(id);
      setCloud({ phase: "error", note: "Couldn't save to your account just now. It will try again." });
    }
  });
}

async function adoptRemote(l: NonNullable<Awaited<ReturnType<typeof connectCloud>>>, id: string, keepOld: boolean): Promise<boolean> {
  const got = await cloudPull(l, id);
  if (!got) return false;
  const r = parseSave(got.text);
  if (!r.ok || !r.file.character) return false;
  if (keepOld) {
    const old = await safe(AsyncStorage.getItem(slotKey(id)));
    if (old) await safe(AsyncStorage.setItem(bkKey(id), old));
  }
  await safe(AsyncStorage.setItem(slotKey(id), got.text));
  const meta: SlotMeta = { ...summarize(r.file.character, got.updatedAt, r.file.appVersion), id };
  const at = index.slots.findIndex((s) => s.id === id);
  if (at >= 0) index.slots[at] = meta;
  else index.slots.push(meta);
  (index.base ??= {})[id] = got.updatedAt;
  lastText.delete(id);
  if (index.active === id) handlers.applyRemote(id, r.file);
  return true;
}

function runSync(retry: boolean): Promise<void> {
  return enqueue(async () => {
    if (!cloudPossible()) return;
    setCloud({ phase: "connecting", note: null });
    const l = await connectCloud(retry);
    if (!l) { setCloud({ phase: "error", note: "Couldn't reach your account's storage. Are you signed in?" }); return; }
    setCloud({ phase: "syncing" });
    try {
      const remote = await cloudList(l);
      const seen = new Map(index.slots.map((s) => [s.id, s.updatedAt]));
      const plan = planSync(index, remote);
      for (const r of remote) { // anything both sides already agree on becomes the common ground for next time
        const m = index.slots.find((x) => x.id === r.id);
        if (m && !r.deleted && Math.abs(m.updatedAt - r.updatedAt) <= 1500) (index.base ??= {})[r.id] = m.updatedAt;
      }
      let failed = 0;
      for (const a of plan) {
        try {
          if (a.op === "push") await pushOne(l, a.id);
          else if (a.op === "pull") {
            const now = index.slots.find((s) => s.id === a.id)?.updatedAt;
            if (now !== undefined && seen.get(a.id) !== now) continue; // changed while we were looking: next pass sorts it out
            if (!(await adoptRemote(l, a.id, true))) failed++;
          } else if (a.op === "conflict") {
            const s = index.slots.find((x) => x.id === a.id);
            if (s) s.conflict = true;
          } else if (a.op === "removeLocal") {
            index.slots = index.slots.filter((s) => s.id !== a.id);
            if (index.base) delete index.base[a.id];
            await safe(AsyncStorage.removeItem(slotKey(a.id)));
            await safe(AsyncStorage.removeItem(bkKey(a.id)));
            if (index.active === a.id) { index.active = null; handlers.activeRemoved(); }
          } else if (a.op === "removeRemote") {
            await cloudRemove(l, a.id, a.at);
            delete index.deleted[a.id];
          }
        } catch {
          failed++;
        }
      }
      firstSync = true;
      publish();
      await saveIndex();
      const conflicts = index.slots.filter((s) => s.conflict).length;
      setCloud({
        phase: failed ? "error" : "ok",
        lastSync: Date.now(),
        note: failed ? "Some lives couldn't be synced. Try again in a moment." : conflicts ? "A life was changed on two devices. Choose which version to keep." : null,
      });
    } catch {
      setCloud({ phase: "error", note: "Couldn't sync with your account. Try again in a moment." });
    }
  });
}

/** Compare this device with the cloud and copy whatever is newer, in both directions. */
export const syncNow = (retry = false): Promise<void> => runSync(retry);

/** Settle a conflict: keep the cloud's version of this life, or this device's. The one not kept is stored as that slot's backup. */
export function resolveConflict(id: string, keep: "cloud" | "local"): Promise<void> {
  return enqueue(async () => {
    const l = await connectCloud();
    if (!l) return;
    try {
      if (keep === "cloud") await adoptRemote(l, id, true);
      else {
        const got = await cloudPull(l, id);
        if (got) await safe(AsyncStorage.setItem(bkKey(id), got.text));
        await pushOne(l, id);
      }
      const s = index.slots.find((x) => x.id === id);
      if (s) s.conflict = false;
      publish();
      await saveIndex();
      setCloud({ phase: "ok", lastSync: Date.now(), note: index.slots.some((x) => x.conflict) ? "Another life still needs a choice." : null });
    } catch {
      setCloud({ phase: "error", note: "Couldn't finish that. Try again." });
    }
  });
}

/** Start syncing once the local lives are loaded; also catches up whenever the tab is brought back to the front. */
export function startCloud(): void {
  if (!cloudPossible()) return;
  void syncNow();
  if (typeof document !== "undefined") {
    let last = Date.now();
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState !== "visible" || !firstSync || Date.now() - last < 30000) return;
      last = Date.now();
      void syncNow();
    });
  }
}
