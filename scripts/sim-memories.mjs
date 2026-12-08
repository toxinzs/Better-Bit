// Full-life simulation for the memory and consequence system: node --import ./scripts/register-ts.mjs scripts/sim-memories.mjs 300
import { createCharacter, ageUp, resolveEvent } from "./../src/engine/lifeEngine.ts";
import { createInitialWorldState } from "./../src/engine/worldState.ts";
import { nextDecisionEvent } from "./../src/engine/decisionQueue.ts";
import { RIPPLE_EVENTS } from "./../src/data/events/ripples.ts";

const REGIONS = ["us","uk","nigeria","japan","brazil","canada","australia","germany","france","india","mexico","southkorea"];
const N = Number(process.argv[2] ?? 300);
const fired = {}, kinds = {};
let exceptions = 0, lives = 0, withEcho = 0, memTotal = 0;
const errs = new Map();
for (let i = 0; i < N; i++) {
  const c = createCharacter("T" + i, "P", ["male", "female"][i % 2], REGIONS[i % 12]);
  const w = createInitialWorldState();
  lives++;
  try {
    for (let y = 0; y < 100 && c.alive; y++) {
      const res = ageUp(c, w);
      if (!c.alive) break;
      let ev = res.pendingEvent ?? nextDecisionEvent(c, w);
      let g = 0;
      while (ev && g++ < 20) {
        if (ev.id?.startsWith("ripple-")) fired[ev.id] = (fired[ev.id] ?? 0) + 1;
        const opts = (ev.choices ?? []).map((ch, idx) => ({ ch, idx })).filter((x) => !x.ch.disabled);
        if (!opts.length) break;
        ev = resolveEvent(c, w, ev, opts[Math.floor(Math.random() * opts.length)].idx);
      }
      c.notices = [];
    }
  } catch (e) { exceptions++; const k = e.message + " @ " + (e.stack.split("\n")[1] ?? "").trim(); errs.set(k, (errs.get(k) ?? 0) + 1); }
  for (const m of c.memories ?? []) kinds[m.kind] = (kinds[m.kind] ?? 0) + 1;
  memTotal += (c.memories ?? []).length;
  if ((c.memories ?? []).some((m) => m.echo)) withEcho++;
}
console.log(`lives ${lives}, exceptions ${exceptions}, memories/life ${(memTotal / lives).toFixed(1)}, lives with an echo ${(100 * withEcho / lives).toFixed(0)}%`);
console.log("ripple events fired:", Object.entries(fired).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k.replace("ripple-", "")}:${v}`).join(" "));
console.log("never fired:", RIPPLE_EVENTS.map((e) => e.id).filter((id) => !fired[id]).map((s) => s.replace("ripple-", "")).join(", "));
console.log("memory kinds:", Object.entries(kinds).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}:${v}`).join(" "));
for (const [k, v] of errs) console.log("ERR", v, k);
