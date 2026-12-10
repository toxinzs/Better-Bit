// Save format + migrations (overhaul phase 1c).
//   node --import ./scripts/register-ts.mjs scripts/test-saves.mjs
import { createCharacter, ageUp, resolveEvent } from "./../src/engine/lifeEngine.ts";
import { createInitialWorldState } from "./../src/engine/worldState.ts";
import { nextDecisionEvent } from "./../src/engine/decisionQueue.ts";
import { seedRandom, random } from "./../src/engine/rng.ts";
import { parseSave, serializeSave, SAVE_VERSION } from "./../src/engine/saveSchema.ts";
import { encodeSave, decodeSave } from "./../src/engine/saveio.ts";

let fails = 0;
const ok = (cond, msg) => { if (!cond) { console.log("FAIL:", msg); fails++; } };
const chk = (o, path, out) => { if (typeof o === "number" && !Number.isFinite(o)) out.push(path); else if (o && typeof o === "object") for (const k of Object.keys(o)) chk(o[k], path + "." + k, out); };

function play(c, w, years) {
  for (let y = 0; y < years && c.alive; y++) {
    const res = ageUp(c, w);
    if (!c.alive) break;
    let ev = res.pendingEvent ?? nextDecisionEvent(c, w), g = 0;
    while (ev && g++ < 25) {
      const opts = (ev.choices ?? []).map((ch, idx) => ({ ch, idx })).filter((x) => !x.ch.disabled);
      if (!opts.length) break;
      ev = resolveEvent(c, w, ev, opts[Math.floor(random() * opts.length)].idx);
    }
    c.notices = [];
  }
}

seedRandom(4242);
const world = createInitialWorldState();
const life = createCharacter("Sam", "Test", "male", "us", 5, { birthCity: "us-austin" });
const fresh = new Set(Object.keys(createCharacter("X", "Y", "male", "us", 5, { birthCity: "us-austin" })));
play(life, world, 40);
ok(life.alive && life.age >= 30, "test life reached adulthood (age " + life.age + ")");

// 1. round trip
{
  const text = serializeSave(life, "home", world, "test");
  const r = parseSave(text);
  ok(r.ok && r.file.character.firstName === "Sam" && r.file.character.age === life.age, "round trip keeps the life");
  ok(r.ok && r.file.v === SAVE_VERSION && r.file.character.saveVersion === SAVE_VERSION, "stamped with the current version");
  ok(r.ok && r.migrated && r.migrated.applied.length === 0, "a current save needs no migration");
}

// 2. an unversioned v1 save (the bare shape the old app wrote) is migrated
{
  const v1 = JSON.stringify({ character: JSON.parse(JSON.stringify(life)), screen: "home", worldState: world });
  const o = JSON.parse(v1); delete o.character.saveVersion; delete o.character.directorYear;
  const r = parseSave(JSON.stringify(o));
  ok(r.ok && r.migrated.from === 1 && r.migrated.applied.includes("overhaul foundation"), "v1 save runs the migration");
  ok(r.ok && r.file.character.saveVersion === SAVE_VERSION, "v1 save is stamped after migrating");
}

// 3. very old saves: strip every field a young life doesn't have (everything created later
//    in play), load it, and keep playing 30 more years without a crash or a NaN
{
  let bad = 0, years = 0, lives = 0;
  for (let i = 0; i < 12; i++) {
    seedRandom(900 + i);
    const w = createInitialWorldState();
    const c = createCharacter("Old" + i, "Save", i % 2 ? "female" : "male", ["us", "uk", "nigeria", "japan", "brazil", "india"][i % 6], i, { birthCity: "us-austin" });
    play(c, w, 25 + i);
    const raw = JSON.parse(JSON.stringify(c));
    for (const k of Object.keys(raw)) {
      if (!fresh.has(k) && !["job", "relationships", "decisions"].includes(k)) delete raw[k];
    }
    delete raw.saveVersion;
    const parsed = parseSave(JSON.stringify({ character: raw, screen: "home", worldState: w }));
    if (!parsed.ok) { console.log("FAIL: stripped save did not load:", parsed.error); fails++; continue; }
    lives++;
    const c2 = parsed.file.character;
    try {
      play(c2, parsed.file.worldState, 30);
      years += 30;
      const nan = []; chk(c2, "c", nan);
      if (nan.length) { bad++; console.log("NaN after load:", nan[0]); }
    } catch (e) { bad++; console.log("THROW after load:", e.message, (e.stack.split("\n")[1] ?? "").trim()); }
  }
  ok(bad === 0, `very old saves keep playing (${lives} lives, ${years} years, ${bad} problems)`);
}

// 4. bad input never throws
{
  ok(!parseSave("{{{").ok, "damaged text is rejected");
  ok(!parseSave("").ok && !parseSave(null).ok, "empty is rejected");
  ok(!parseSave(JSON.stringify({ character: { firstName: "x" } })).ok, "something that isn't a life is rejected");
  ok(parseSave(JSON.stringify({ character: null, screen: "start" })).ok, "an emptied save (after starting over) is fine");
}

// 5. share codes: new, old-prefixed and plain JSON all load
{
  seedRandom(1);
  const code = encodeSave({ character: life, worldState: world, screen: "home" });
  ok(code.startsWith("BB2:"), "new codes are BB2");
  const d = decodeSave(code);
  ok(d.ok && d.payload.character.firstName === "Sam", "BB2 code round trips");
  const old = "BB1:" + code.slice(4);
  const d1 = decodeSave(old);
  ok(d1.ok && d1.payload.character.age === life.age, "an old BB1 code still loads");
  ok(!decodeSave("BB2:@@@").ok, "a garbled code is rejected");
  ok(!decodeSave("").ok, "an empty paste is rejected");
}

seedRandom(null);
console.log(fails ? `SAVES: ${fails} failures` : "SAVES: ALL CLEAN");
process.exit(fails ? 1 : 0);
