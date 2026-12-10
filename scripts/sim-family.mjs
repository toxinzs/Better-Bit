// Love & family: couples with a plan (trying / waiting / adopting) lived forward for fifteen years.
// node --import ./scripts/register-ts.mjs scripts/sim-family.mjs 150
import { createCharacter, ageUp, resolveEvent } from "./../src/engine/lifeEngine.ts";
import { createInitialWorldState } from "./../src/engine/worldState.ts";
import { nextDecisionEvent } from "./../src/engine/decisionQueue.ts";
import { newPerson } from "./../src/engine/people.ts";
import { kidsStance } from "./../src/engine/family.ts";
import "./../src/data/arcs/index.ts";

const N = Number(process.argv[2] ?? 150);
const world = createInitialWorldState();
let fails = 0, exceptions = 0;
const chk = (o, path, out) => { if (typeof o === "number" && !Number.isFinite(o)) out.push(path); else if (o && typeof o === "object") for (const k of Object.keys(o)) chk(o[k], path + "." + k, out); };
const tally = { lives: 0, babies: 0, adopted: 0, tried2: 0, arcs: {}, plans: {} };

for (const plan of ["trying", "later", "adopt", "never"]) for (let i = 0; i < N; i++) {
  const c = createCharacter("P", "Test", i % 2 ? "female" : "male", "us");
  const w = createInitialWorldState();
  c.age = 29 + (i % 8); c.money = 60000; c.yearLog = [];
  const r = newPerson(c, { type: "partner", age: c.age + (i % 3) - 1 });
  r.gender = c.gender === "male" ? "female" : "male"; r.bio = r.gender; r.level = 80; r.met = c.age - 4; r.name = "Sam Test";
  c.relationships.push(r);
  c.familyPlan = { plan, since: c.age, tried: 0, withId: r.id };
  tally.lives++;
  try {
    for (let y = 0; y < 15 && c.alive; y++) {
      const res = ageUp(c, w); if (!c.alive) break;
      let ev = res.pendingEvent ?? nextDecisionEvent(c, w), g = 0;
      while (ev && g++ < 20) {
        const o = (ev.choices ?? []).map((ch, idx) => ({ ch, idx })).filter((x) => !x.ch.disabled);
        if (!o.length) break;
        ev = resolveEvent(c, w, ev, o[Math.floor(Math.random() * o.length)].idx);
      }
      c.notices = [];
      const b = []; chk(c, "c", b); if (b.length) throw new Error("NaN at " + b[0]);
    }
    const kids = c.relationships.filter((x) => x.type === "child");
    tally.babies += kids.filter((k) => !k.adopted).length;
    tally.adopted += kids.filter((k) => k.adopted).length;
    if ((c.familyPlan?.tried ?? 0) >= 2) tally.tried2++;
    for (const a of c.arcs ?? []) tally.arcs[a.key] = (tally.arcs[a.key] ?? 0) + 1;
    tally.plans[plan + "->" + (c.familyPlan?.plan ?? "none")] = (tally.plans[plan + "->" + (c.familyPlan?.plan ?? "none")] ?? 0) + 1;
  } catch (e) { exceptions++; if (exceptions < 4) console.log("THROW", plan, e.message, (e.stack.split("\n")[1] ?? "").trim()); }
}
console.log(`lives ${tally.lives}, exceptions ${exceptions}, babies born ${tally.babies}, adopted ${tally.adopted}, lives that reached 2 years of trying ${tally.tried2}`);
console.log("arcs seen:", JSON.stringify(tally.arcs));
console.log("plans:", JSON.stringify(tally.plans));
// stance spread
const st = { wants: 0, open: 0, doesnt: 0 };
for (let i = 0; i < 300; i++) { const c = createCharacter("P", "T", "female", "us"); const r = newPerson(c, { type: "partner", age: 30 }); st[kidsStance(r).stance]++; }
console.log("kids stance spread over 300 people:", JSON.stringify(st));
if (exceptions) fails++;
if (tally.babies < 10) { console.log("TOO FEW BABIES"); fails++; }
if (tally.adopted < 1) { console.log("NO ADOPTIONS EVER HAPPENED"); fails++; }
if (st.wants < 30 || st.doesnt < 30) { console.log("STANCE SPREAD LOPSIDED"); fails++; }
process.exit(fails ? 1 : 0);
