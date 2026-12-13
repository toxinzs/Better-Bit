// Save slots, the pure parts: the sync plan, the cloud pack/unpack, and the cloud layer against a
// fake account store. (The browser pass, with real storage and a pretend cloud, is test-slots-ui.)
// node --import ./scripts/register-ts.mjs scripts/test-slots.mjs
import { planSync, nextSlotId, summarize, emptyIndex, ago } from "../src/engine/slots.ts";
import { packSave, unpackSave } from "../src/engine/saveCodec.ts";
import { createCharacter } from "../src/engine/lifeEngine.ts";
import { cloudList, cloudPush, cloudPull, cloudRemove, connectCloud } from "../src/engine/cloud.ts";

let fails = 0, checks = 0;
const ok = (c, m) => { checks++; if (!c) { fails++; console.log("FAIL:", m); } };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), `${m}: got ${JSON.stringify(a)} want ${JSON.stringify(b)}`);

const meta = (id, updatedAt) => ({ id, name: id, age: 30, alive: true, gender: "male", region: "us", avatarSeed: 1, worth: 0, updatedAt });
const idx = (slots, extra = {}) => ({ active: null, slots, deleted: {}, base: {}, ...extra });
const A = (plan) => plan.map((p) => `${p.op}:${p.id}`).sort();

// ---- the plan
eq(A(planSync(idx([meta("a", 100)]), [])), ["push:a"], "local only -> push");
eq(A(planSync(idx([]), [{ id: "a", updatedAt: 100 }])), ["pull:a"], "cloud only -> pull");
eq(A(planSync(idx([meta("a", 100)]), [{ id: "a", updatedAt: 100 }])), [], "equal -> nothing");
eq(A(planSync(idx([meta("a", 100)]), [{ id: "a", updatedAt: 90000 }])), ["pull:a"], "never met, cloud newer -> pull");
eq(A(planSync(idx([meta("a", 90000)]), [{ id: "a", updatedAt: 100 }])), ["push:a"], "never met, local newer -> push");
eq(A(planSync(idx([meta("a", 100)], { base: { a: 100 } }), [{ id: "a", updatedAt: 9000 }])), ["pull:a"], "only the cloud moved -> pull");
eq(A(planSync(idx([meta("a", 9000)], { base: { a: 100 } }), [{ id: "a", updatedAt: 100 }])), ["push:a"], "only this device moved -> push");
eq(A(planSync(idx([meta("a", 5000)], { base: { a: 100 } }), [{ id: "a", updatedAt: 9000 }])), ["conflict:a"], "both moved -> conflict, nothing overwritten");
eq(A(planSync(idx([meta("a", 100)]), [{ id: "a", updatedAt: 500, deleted: true }])), ["removeLocal:a"], "deleted elsewhere after our copy -> remove here");
eq(A(planSync(idx([meta("a", 900)]), [{ id: "a", updatedAt: 500, deleted: true }])), ["push:a"], "we wrote after it was deleted -> keep ours");
eq(A(planSync(idx([], { deleted: { a: 700 } }), [{ id: "a", updatedAt: 100 }])), ["removeRemote:a"], "deleted here -> not brought back");
eq(A(planSync(idx([], { deleted: { a: 700 } }), [{ id: "a", updatedAt: 800, deleted: true }])), [], "marker already there, ours older or equal -> nothing");
eq(A(planSync(idx([], { deleted: { a: 700 } }), [{ id: "a", updatedAt: 900 }])), ["pull:a"], "cloud copy written after our delete -> it's a newer life, bring it");
eq(A(planSync(idx([meta("a", 100), meta("b", 100)], { base: { a: 100, b: 100 } }), [{ id: "a", updatedAt: 100 }, { id: "b", updatedAt: 80000 }, { id: "c", updatedAt: 50 }])), ["pull:b", "pull:c"], "several slots at once");

// ---- ids
const used = [{ id: "l000000" }];
ok(nextSlotId(used, () => 0) !== "l000000", "slot ids never collide");
ok(/^l[0-9a-z]{6}$/.test(nextSlotId([])), "slot id shape");

// ---- codec, including a save far bigger than one document
const big = JSON.stringify({ rows: Array.from({ length: 60000 }, (_, i) => ({ i, t: "line " + i + " é ✓ " + (i * 7919) % 1013 })) });
for (const force of [false, true]) {
  const saved = globalThis.CompressionStream;
  if (force) { delete globalThis.CompressionStream; }
  const p = await packSave(big);
  ok(p.enc === (force ? "raw" : "gz"), `encoding ${force ? "raw" : "gz"}`);
  ok(p.parts.every((x) => x.length <= 90000), "every piece fits a document");
  if (!force) ok(p.parts.length < Math.ceil(big.length / 90000), "gzip made it smaller");
  ok((await unpackSave(p)) === big, `round trip ${force ? "raw" : "gz"} (${p.parts.length} pieces, text has non-ASCII)`);
  if (force) globalThis.CompressionStream = saved;
}
ok((await unpackSave(await packSave(""))) === "", "empty text round trips");

// ---- the cloud layer against a fake account store
const store = new Map();
const mkDoc = (path) => ({
  get: async () => ({ id: path.split("/").pop(), exists: store.has(path), data: () => store.get(path) }),
  set: async (d) => { if (JSON.stringify(d).length > 256 * 1024) throw new Error("too big"); store.set(path, JSON.parse(JSON.stringify(d))); },
  delete: async () => { store.delete(path); },
});
globalThis.claude = { use: async (n) => n === "db" ? { doc: mkDoc, collection: (base) => ({ get: async () => ({ docs: [...store.entries()].filter(([k]) => k.startsWith(base + "/")).map(([k, v]) => ({ id: k.slice(base.length + 1), exists: true, data: () => v })) }) }) } : n === "user" ? { id: async () => "u1" } : null };
const link = await connectCloud(true);
ok(!!link && link.base === "data/users/u1", "connects to the person's private store");
const c = createCharacter("Ada", "Lovelace", "female", "uk");
const text = JSON.stringify({ v: 2, character: c, pad: big });
const m = { ...summarize(c, 1234), id: "lx" };
await cloudPush(link, "lx", m, text);
const listed = await cloudList(link);
eq(listed.map((x) => [x.id, x.updatedAt, !!x.deleted]), [["lx", 1234, false]], "list shows the slot, not its pieces");
ok(listed[0].meta?.name === "Ada Lovelace", "list carries the card summary");
const got = await cloudPull(link, "lx");
ok(got?.text === text && got.updatedAt === 1234, "pull returns exactly what was pushed");
const sizes = [...store.values()].map((v) => JSON.stringify(v).length);
ok(Math.max(...sizes) < 256 * 1024, "no document over the cap");
await cloudRemove(link, "lx", 5000);
const after = await cloudList(link);
eq(after.map((x) => [x.id, x.updatedAt, !!x.deleted]), [["lx", 5000, true]], "removal leaves only a marker");
ok([...store.keys()].every((k) => !k.includes("-p")), "removal deletes the pieces");
ok((await cloudPull(link, "lx")) === null, "a deleted slot pulls as nothing");

// ---- a page with no cloud at all
delete globalThis.claude;
eq(await connectCloud(true), null, "no cloud outside the artifact");

ok(ago(0, 10_000) === "just now" && ago(0, 5 * 60_000) === "5 min ago" && ago(0, 26 * 3600_000) === "yesterday", "time wording");
console.log(fails ? `\nFAILED ${fails}/${checks}` : `slots ok: ${checks} checks`);
process.exit(fails ? 1 : 0);
