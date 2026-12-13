// Do married lives last? Settled lives (partner at 24, married at 27, kids) played passively vs attentively.
// node --import ./scripts/register-ts.mjs scripts/sim-marriage.mjs 150
import { createCharacter, ageUp, resolveEvent } from "./../src/engine/lifeEngine.ts";
import { createInitialWorldState } from "./../src/engine/worldState.ts";
import { newPerson } from "./../src/engine/people.ts";
import { listingsFor, acceptJob, canApply } from "./../src/engine/jobs.ts";
import { runUnionAction, unionLock } from "./../src/engine/unionLife.ts";
import "./../src/data/arcs/index.ts";
const N = Number(process.argv[2] ?? 150);
const out = { passive: { n: 0, still50: 0, still40: 0, why: {} }, good: { n: 0, still50: 0, still40: 0, why: {} } };
const getJob = (c, w) => { if (c.job || c.retired || c.age < 18 || c.age >= 63 || c.inCollege || c.inJail) return; try { for (const l of listingsFor(c, w, "fulltime")) { if (canApply(c, l).ok) { acceptJob(c, l, l.job.salary, l.job.salary); break; } } } catch {} };
let exceptions = 0;
for (let i = 0; i < N; i++) {
  const mode = i % 2 ? "good" : "passive"; const R = out[mode]; R.n++;
  const c = createCharacter("P", "Test", i % 4 < 2 ? "male" : "female", "us"); const w = createInitialWorldState();
  let pid = null;
  try {
    for (let y = 0; y < 60 && c.alive && c.age < 51; y++) {
      getJob(c, w);
      if (c.age === 24) { const m = newPerson(c, { type: "partner", age: 25 }); m.level = 70; m.met = 22; c.relationships.push(m); pid = m.id; }
      if (c.age === 27) { const m = c.relationships.find((r) => r.id === pid); if (m) { m.married = true; m.engaged = false; } }
      if (c.age === 29 || c.age === 32) { const m = c.relationships.find((r) => r.id === pid); if (m) { const k = newPerson(c, { type: "child", age: 0 }); k.coParent = m.id; c.relationships.push(k); } }
      const res = ageUp(c, w); if (!c.alive) break;
      let ev = res.pendingEvent, g = 0;
      while (ev && g++ < 30) {
        const o = (ev.choices ?? []).map((ch, idx) => ({ ch, idx })).filter((x) => !x.ch.disabled); if (!o.length) break;
        const good = o.filter((x) => x.ch.tone === "good");
        const pick = mode === "good" ? (good[0] ?? o[0]) : o[0];
        ev = resolveEvent(c, w, ev, pick.idx);
      }
      if (mode === "good") {
        const pm = c.relationships.find((r) => r.id === pid);
        if (pm?.alive && pm.married) {
          const u = pm.union; const key = u && (u.strain > 30 || u.close < 55) ? "stateOfUs" : c.age % 2 ? "getaway" : null;
          if (key && !unionLock(c, pm, key)) { try { let e2 = runUnionAction(c, pm, key), g2 = 0; while (e2 && g2++ < 12) { const o = (e2.choices ?? []).map((ch, idx) => ({ ch, idx })).filter((x) => !x.ch.disabled); if (!o.length) break; const gd = o.filter((x) => x.ch.tone === "good"); e2 = resolveEvent(c, w, e2, (gd[0] ?? o[0]).idx); } } catch (e) { exceptions++; if (exceptions < 3) console.log("THROW2", e.message); } }
        }
      }
      c.notices = [];
      const m = c.relationships.find((r) => r.id === pid);
      if (c.age === 40 && m?.alive && m.married) R.still40++;
      if (c.age === 50) { if (m?.alive && m.married) R.still50++; else { const why = !m ? "gone" : !m.alive ? "died" : !m.married ? (m.exSince !== undefined || m.type === "ex" ? "divorced" : "unmarried:" + m.type) : "?"; R.why[why] = (R.why[why] ?? 0) + 1; } }
    }
  } catch (e) { exceptions++; if (exceptions < 3) console.log("THROW", e.message, (e.stack ?? "").split("\n").slice(1, 4).join(" | ")); }
}
for (const k of ["passive", "good"]) { const R = out[k]; console.log(`${k}: ${R.n} lives, married to the same person at 40: ${R.still40}, at 50: ${R.still50}; lost: ${JSON.stringify(R.why)}`); }
console.log("exceptions", exceptions);
let fails = 0;
if (exceptions) fails++;
if (N >= 100 && out.good.still50 <= out.passive.still50) { console.log("ATTENTION DOESN'T HELP A MARRIAGE"); fails++; }
if (N >= 100 && out.passive.still50 / out.passive.n < 0.4) { console.log("PASSIVE MARRIAGES COLLAPSE"); fails++; }
process.exit(fails ? 1 : 0);
