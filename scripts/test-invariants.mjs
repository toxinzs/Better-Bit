// Invariants that must hold in every life, every year (overhaul phase 1d).
//   node --import ./scripts/register-ts.mjs scripts/test-invariants.mjs [lives]
import { createCharacter, ageUp, resolveEvent } from "./../src/engine/lifeEngine.ts";
import { createInitialWorldState } from "./../src/engine/worldState.ts";
import { nextDecisionEvent, SOFT_PER_YEAR } from "./../src/engine/decisionQueue.ts";
import { seedRandom, random } from "./../src/engine/rng.ts";
import { totalNetWorth, balanceSheet } from "./../src/engine/ledger.ts";
import { statusOf, has } from "./../src/engine/status.ts";
import { PIPELINE, pipelineOrder, PHASES } from "./../src/engine/pipeline.ts";
import { CRIMES } from "./../src/data/crimes.ts";
import { commitCrime } from "./../src/engine/crime.ts";
import { surrender } from "./../src/engine/surrender.ts";
import { attack } from "./../src/engine/fighting.ts";
import { die } from "./../src/engine/death.ts";
import { newPerson } from "./../src/engine/people.ts";

const N = Number(process.argv[2] ?? 30);
let fails = 0;
const seen = new Map();
const bad = (msg) => { fails++; seen.set(msg, (seen.get(msg) ?? 0) + 1); };
const chk = (o, path, out) => { if (typeof o === "number" && !Number.isFinite(o)) out.push(path); else if (o && typeof o === "object") for (const k of Object.keys(o)) chk(o[k], path + "." + k, out); };
const REGIONS = ["us", "uk", "nigeria", "japan", "brazil", "canada", "australia", "germany", "france", "india", "mexico", "southkorea"];

// --- the pipeline itself
{
  const ids = pipelineOrder();
  if (new Set(ids).size !== ids.length) bad("pipeline step ids are not unique");
  if (!ids[0].startsWith("turnover:end-of-year")) bad("the year must start by closing the old one");
  let last = -1;
  for (const st of PIPELINE) { const i = PHASES.indexOf(st.phase); if (i < last) bad("pipeline phases out of order at " + st.id); last = i; }
}

// --- lives
let years = 0, deaths = 0, estates = 0;
for (let i = 0; i < N; i++) {
  seedRandom(7000 + i);
  const w = createInitialWorldState();
  const c = createCharacter("I" + i, "Inv", i % 2 ? "female" : "male", REGIONS[i % 12], i);
  let prevAge = c.age;
  for (let y = 0; y < 100 && c.alive; y++) {
    const res = ageUp(c, w);
    years++;
    if (c.age !== prevAge + 1) bad("age did not move by exactly one");
    prevAge = c.age;
    if (!c.alive) {
      deaths++;
      if (!c.estate) bad("a death left no estate"); else estates++;
      if (!c.causeOfDeath) bad("a death has no cause");
      break;
    }
    let ev = res.pendingEvent ?? nextDecisionEvent(c, w), g = 0;
    while (ev && g++ < 25) {
      const opts = (ev.choices ?? []).map((ch, idx) => ({ ch, idx })).filter((x) => !x.ch.disabled);
      if (!opts.length) break;
      ev = resolveEvent(c, w, ev, opts[Math.floor(random() * opts.length)].idx);
    }
    if (i % 3 === 0 && c.age >= 15 && !c.inJail && random() < 0.5) {
      let e = commitCrime(c, CRIMES[Math.floor(random() * CRIMES.length)].id, w), k = 0;
      while (e && k++ < 12) { const o = (e.choices ?? []).map((ch, idx) => ({ ch, idx })).filter((x) => !x.ch.disabled); if (!o.length) break; e = resolveEvent(c, w, e, o[Math.floor(random() * o.length)].idx); }
    }
    c.notices = [];
    // ledger agrees with the net worth everyone sees
    const sheet = balanceSheet(c, w), nw = totalNetWorth(c, w);
    if (Math.abs(sheet.net - nw) > 1) bad("balance sheet net differs from net worth");
    if (sheet.dirtyCash > Math.max(0, c.money) + 1) bad("dirty cash exceeds cash");
    // pacing: never more optional offers answered in a year than the Director allows
    if ((c.directorYear?.soft ?? 0) > SOFT_PER_YEAR + 0) bad("more optional offers answered than the Director allows");
    // statuses agree with the fields they read
    if (has(c, "jailed") !== !!c.inJail) bad("jailed status disagrees with inJail");
    if (!Array.isArray(statusOf(c))) bad("statusOf failed");
    const nan = []; chk(c, "c", nan); if (nan.length) bad("NaN in " + nan[0].replace(/\.\d+/g, ".#"));
    if (c.decisions && c.decisions.length > 40) bad("decision queue is piling up");
  }
}

// --- every way a life can end settles the estate
{
  const rich = () => { const c = createCharacter("Rich", "Estate", "male", "us", 1, { birthCity: "us-austin" }); c.age = 50; c.money = 2_000_000; c.relationships.push(newPerson(c, { type: "child", age: 20, id: "k1", level: 80, lastName: "Estate" })); return c; };
  const w = createInitialWorldState();
  const s = rich(); const ev = surrender(s); ev.choices[1].effect(s, w);
  if (s.alive || !s.estate || s.estate.gross < 1_000_000) bad("surrender did not settle the estate");
  let fought = false;
  for (let seed = 1; seed < 4000 && !fought; seed++) {
    seedRandom(seed); const f = rich(); f.relationships.push(newPerson(f, { type: "friend", age: 30, id: "foe", level: 50 }));
    attack(f, "foe", w);
    if (!f.alive) { fought = true; if (!f.estate || f.estate.gross < 1_000_000) bad("dying in a fight did not settle the estate"); }
  }
  if (!fought) bad("could not provoke a fatal fight in 4000 tries");
  const t = rich(); die(t, w, "test"); die(t, w, "again");
  if (!t.estate || t.causeOfDeath !== "test") bad("die() must only end a life once");
}
seedRandom(null);

console.log(`invariants: ${N} lives, ${years} years, ${deaths} deaths (${estates} estates)`);
for (const [k, v] of seen) console.log(`  ${v}x ${k}`);
console.log(fails ? "INVARIANTS: FAILURES" : "INVARIANTS: ALL CLEAN");
process.exit(fails ? 1 : 0);
