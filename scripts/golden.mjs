// Golden lives (overhaul Phase 0). Replays fixed-seed lives end to end and
// compares a fingerprint of each against scripts/golden.json.
//
//   node --import ./scripts/register-ts.mjs scripts/golden.mjs            compare
//   node --import ./scripts/register-ts.mjs scripts/golden.mjs --record   re-record (only after a deliberate behaviour change)
//
// A refactor that is meant to change nothing must leave every fingerprint
// identical. If one moves, that is a real behaviour change: either fix it or
// record it on purpose and say why in the commit.
import fs from "node:fs";
import { createCharacter, ageUp, resolveEvent } from "./../src/engine/lifeEngine.ts";
import { createInitialWorldState } from "./../src/engine/worldState.ts";
import { nextDecisionEvent } from "./../src/engine/decisionQueue.ts";
import { seedRandom, random } from "./../src/engine/rng.ts";
import { CRIMES } from "./../src/data/crimes.ts";
import { commitCrime } from "./../src/engine/crime.ts";

const FILE = new URL("./golden.json", import.meta.url);
const RECORD = process.argv.includes("--record");
const SEEDS = Number(process.env.GOLDEN_SEEDS ?? 40);
const REGIONS = ["us", "uk", "nigeria", "japan", "brazil", "canada", "australia", "germany", "france", "india", "mexico", "southkorea"];

function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(16);
}

function live(seed) {
  seedRandom(seed * 7919 + 13);
  const region = REGIONS[seed % REGIONS.length];
  const c = createCharacter("G" + seed, "Golden", seed % 2 ? "female" : "male", region, seed);
  const w = createInitialWorldState();
  let decisions = 0;
  for (let y = 0; y < 100 && c.alive; y++) {
    const res = ageUp(c, w);
    if (!c.alive) break;
    const drain = (first) => {
      let ev = first, guard = 0;
      while (ev && guard++ < 25) {
        const opts = (ev.choices ?? []).map((ch, idx) => ({ ch, idx })).filter((x) => !x.ch.disabled);
        if (!opts.length) break;
        decisions++;
        ev = resolveEvent(c, w, ev, opts[Math.floor(random() * opts.length)].idx);
      }
    };
    drain(res.pendingEvent ?? nextDecisionEvent(c, w));
    // every third life leans criminal, so arrests, prison, parole and the
    // underworld are part of the fingerprint too
    if (seed % 3 === 0 && c.age >= 15 && c.alive && !c.inJail && random() < 0.55) {
      const crime = CRIMES[Math.floor(random() * CRIMES.length)];
      drain(commitCrime(c, crime.id, w) ?? undefined);
    }
    c.notices = [];
  }
  const logs = (c.fullLog ?? []).map((l) => l.text).join("\n");
  return {
    age: c.age,
    alive: c.alive,
    cause: c.causeOfDeath ?? null,
    money: Math.round(c.money),
    smarts: Math.round(c.stats?.smarts ?? 0),
    happy: Math.round(c.stats?.happiness ?? 0),
    record: (c.criminalRecord ?? []).length,
    heat: Math.round(c.under?.heat ?? 0),
    arrests: c.under?.arrests ?? 0,
    served: Math.round(c.under?.timeServed ?? 0),
    people: (c.relationships ?? []).length,
    log: (c.fullLog ?? []).length,
    decisions,
    logHash: hash(logs),
  };
}

const now = {};
for (let s = 1; s <= SEEDS; s++) {
  try { now[s] = live(s); } catch (e) { now[s] = { error: e.message }; }
}
seedRandom(null);

if (RECORD) {
  fs.writeFileSync(FILE, JSON.stringify(now, null, 1) + "\n");
  console.log(`recorded ${SEEDS} golden lives`);
  process.exit(0);
}
if (!fs.existsSync(FILE)) { console.log("no golden.json - run with --record first"); process.exit(1); }
const was = JSON.parse(fs.readFileSync(FILE, "utf8"));
let diffs = 0;
for (const s of Object.keys(now)) {
  const a = was[s], b = now[s];
  if (!a) continue;
  if (JSON.stringify(a) !== JSON.stringify(b)) {
    diffs++;
    if (diffs <= 6) {
      const keys = Object.keys({ ...a, ...b }).filter((k) => a[k] !== b[k]);
      console.log(`seed ${s} changed:`, keys.map((k) => `${k} ${a[k]} -> ${b[k]}`).join(", "));
    }
  }
}
console.log(diffs ? `GOLDEN: ${diffs}/${SEEDS} lives differ` : `GOLDEN: all ${SEEDS} lives identical`);
process.exit(diffs ? 1 : 0);
