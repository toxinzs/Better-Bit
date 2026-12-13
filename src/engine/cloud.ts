// The cloud half of saves: when the game runs as a claude.ai artifact, the page can keep data in
// the signed-in person's own private store, so a life follows them to any device they sign in on.
// Everywhere else (a plain browser, the phone build) `window.claude` doesn't exist and every call
// here quietly reports "no cloud". Nothing here touches the game state; slots.ts decides what to
// copy and the store does the copying.

import { packSave, unpackSave } from "./saveCodec";
import type { RemoteSlot, SlotMeta } from "./slots";

type Doc = { id: string; exists: boolean; data(): Record<string, any> | undefined };
type Db = {
  collection(p: string): { get(): Promise<{ docs: Doc[] }> };
  doc(p: string): { get(): Promise<Doc>; set(d: Record<string, unknown>): Promise<void>; delete(): Promise<void> };
};
type Link = { db: Db; base: string };

let link: Promise<Link | null> | null = null;

const withTimeout = <T,>(p: Promise<T>, ms: number): Promise<T | null> =>
  new Promise((res) => {
    const t = setTimeout(() => res(null), ms);
    p.then((v) => { clearTimeout(t); res(v); }, () => { clearTimeout(t); res(null); });
  });

/** Is this page running somewhere that can have a cloud at all? */
export const cloudPossible = (): boolean => typeof (globalThis as any).claude?.use === "function";

/** Resolves the person's private store, or null. Memoised; `retry` forgets a failed attempt. */
export function connectCloud(retry = false): Promise<Link | null> {
  if (retry) link = null;
  if (!link) {
    link = (async () => {
      const claude = (globalThis as any).claude;
      if (typeof claude?.use !== "function") return null;
      const db = (await withTimeout(claude.use("db"), 12000)) as Db | null;
      const user = (await withTimeout(claude.use("user"), 12000)) as { id(): Promise<string | null> } | null;
      if (!db || !user) return null;
      const uid = await withTimeout(user.id(), 8000);
      if (!uid) return null;
      return { db, base: `data/users/${uid}` };
    })();
  }
  return link;
}

const docId = (id: string) => `slot-${id}`;
const partId = (id: string, i: number) => `slot-${id}-p${i}`;

/** Every slot the cloud knows (including delete markers) with its write time. */
export async function cloudList(l: Link): Promise<(RemoteSlot & { meta?: SlotMeta })[]> {
  const snap = await l.db.collection(l.base).get();
  const out: (RemoteSlot & { meta?: SlotMeta })[] = [];
  for (const d of snap.docs) {
    if (!/^slot-[^-]+$/.test(d.id)) continue; // part documents are read through their slot
    const x = d.data();
    if (!x || typeof x.updatedAt !== "number") continue;
    out.push({ id: String(x.id ?? d.id.slice(5)), updatedAt: x.updatedAt, deleted: !!x.deleted, meta: x.meta });
  }
  return out;
}

/** What the cloud holds for one slot right now (its write time), without downloading the save. */
export async function cloudHead(l: Link, id: string): Promise<{ updatedAt: number; deleted: boolean } | null> {
  const x = (await l.db.doc(`${l.base}/${docId(id)}`).get()).data();
  return x && typeof x.updatedAt === "number" ? { updatedAt: x.updatedAt, deleted: !!x.deleted } : null;
}

/** Write a slot: the pieces first, then the small document that points at them, so a half-finished
 *  upload is never mistaken for a whole save. */
export async function cloudPush(l: Link, id: string, meta: SlotMeta, text: string): Promise<void> {
  const packed = await packSave(text);
  for (let i = 0; i < packed.parts.length; i++) await l.db.doc(`${l.base}/${partId(id, i)}`).set({ d: packed.parts[i] });
  await l.db.doc(`${l.base}/${docId(id)}`).set({ id, meta, updatedAt: meta.updatedAt, enc: packed.enc, n: packed.parts.length });
}

export async function cloudPull(l: Link, id: string): Promise<{ text: string; updatedAt: number; meta?: SlotMeta } | null> {
  const head = (await l.db.doc(`${l.base}/${docId(id)}`).get()).data();
  if (!head || head.deleted || typeof head.n !== "number") return null;
  const parts: string[] = [];
  for (let i = 0; i < head.n; i++) {
    const p = (await l.db.doc(`${l.base}/${partId(id, i)}`).get()).data();
    if (!p || typeof p.d !== "string") throw new Error("a piece of that save is missing");
    parts.push(p.d);
  }
  return { text: await unpackSave({ enc: head.enc === "gz" ? "gz" : "raw", parts }), updatedAt: head.updatedAt, meta: head.meta };
}

/** Delete a slot's pieces and leave a small marker so other devices know it's gone on purpose. */
export async function cloudRemove(l: Link, id: string, at: number): Promise<void> {
  const head = (await l.db.doc(`${l.base}/${docId(id)}`).get()).data();
  const n = typeof head?.n === "number" ? head.n : 0;
  for (let i = 0; i < n; i++) await l.db.doc(`${l.base}/${partId(id, i)}`).delete();
  await l.db.doc(`${l.base}/${docId(id)}`).set({ id, deleted: true, updatedAt: at });
}
