// Ambitions (v2.21). node --import ./scripts/register-ts.mjs scripts/sim-ambitions.mjs 200
import { createCharacter, ageUp, resolveEvent } from "./../src/engine/lifeEngine.ts";
import { createInitialWorldState } from "./../src/engine/worldState.ts";
import { nextDecisionEvent, queueDecision } from "./../src/engine/decisionQueue.ts";
import { AMBITIONS, chooseAmbition, dropAmbition, donate, tickAmbition, suggestions } from "./../src/engine/ambitions.ts";

const N = Number(process.argv[2] ?? 200);
const REGIONS = ["us", "uk", "nigeria", "japan", "brazil", "canada", "australia", "germany", "france", "india", "mexico", "southkorea"];
let fails = 0;
const ok = (cond, msg) => { if (!cond) { console.log("FAIL:", msg); fails++; } };
const chk = (o, path, out) => { if (typeof o === "number" && !Number.isFinite(o)) out.push(path); else if (o && typeof o === "object") for (const k of Object.keys(o)) chk(o[k], path + "." + k, out); };
const world = createInitialWorldState();
const adult = () => { const c = createCharacter("A", "Test", "female", "us"); c.age = 30; c.money = 20000; c.yearLog = []; c.fullLog = []; return c; };

// every ambition: choose, then satisfy stages one by one and watch it advance and finish
for (const def of AMBITIONS) {
  const c = adult(); ok(chooseAmbition(c, def.key) && c.ambition?.key === def.key, def.key + " can be chosen");
  tickAmbition(c, world);
  const s0 = c.ambition?.stage ?? 0;
  ok(s0 < def.stages.length, def.key + " is not instantly complete");
  const bad = []; chk(c, "c", bad); ok(bad.length === 0, def.key + " finite");
}
{
  // a rich tycoon sails through stages in order
  const c = adult(); c.business = { type: "x", name: "B", since: 20, reserve: 0, employees: 3, rep: 50, level: 3, lastRevenue: 1, lastProfit: 1, totalProfit: 1, badYears: 0, sideline: false };
  c.wealthHistory = [{ age: 29, nw: 2_000_000 }]; chooseAmbition(c, "tycoon"); tickAmbition(c, world);
  ok(c.ambition.stage === 3, "tycoon passes start, million, level 3 together: stage " + c.ambition.stage);
  ok((c.memories ?? []).some((m) => m.kind.startsWith("amb_tycoon")), "stages leave memories");
  c.wealthHistory = [{ age: 30, nw: 90_000_000 }];
  c.empire = { holdings: [{ id: "h1", type: "x", name: "H", since: 30, level: 1, reserve: 0, lastRevenue: 0, lastProfit: 0, rep: 50, badYears: 0, employees: 1, managerId: undefined }, { id: "h2", type: "x", name: "H2", since: 30, level: 1, reserve: 0, lastRevenue: 0, lastProfit: 0, rep: 50, badYears: 0, employees: 1 }], sold: [] };
  tickAmbition(c, world);
  ok(!c.ambition && (c.ambitionsDone ?? []).includes("tycoon"), "tycoon completes");
}
{
  const c = adult(); chooseAmbition(c, "philanthropist"); ok(donate(c, 5000) && c.givingTotal === 5000, "donate");
  ok(!donate(c, 999999), "cannot donate what you don't have");
  tickAmbition(c, world); ok(c.ambition.stage === 1, "giving $5k clears the first stage");
  dropAmbition(c); ok(!c.ambition, "drop");
}
{
  const c = adult(); c.worry = 80; ok(suggestions(c, world)[0].key === "comeback", "a worried person is steered to Back on My Feet");
}
{
  const c = adult(); c.age = 21; tickAmbition(c, world); ok((c.decisions ?? []).some((d) => d.kind === "amOffer"), "offer at 21");
  const ev = nextDecisionEvent(c, world); ok(!!ev && ev.choices.length >= 2, "offer has choices");
  for (let i = 0; i < ev.choices.length; i++) { const x = structuredClone(c); const e2 = nextDecisionEvent(x, world); e2.choices[i].effect(x, world); ok((x.decisions ?? []).length === 0, "offer choice " + i + " finishes"); if (i < ev.choices.length - 1) ok(!!x.ambition, "choice " + i + " sets an ambition"); }
}
// both ends of the ladder: every decision, every choice
for (const kind of ["rlTip", "rlHangers", "rlScam", "rlSecurity", "rlBoard", "pvNeighbour", "pvTraining", "pvPawn", "pvShark", "pvKindness"]) {
  const probe = adult(); probe.money = 900000; probe.wealthHistory = [{ age: 29, nw: 3_000_000 }];
  probe.relationships.push({ id: "k1", name: "Kin Test", type: "sibling", alive: true, level: 60, bornOffset: 0, gender: "male" });
  queueDecision(probe, { kind });
  const ev = nextDecisionEvent(probe, world);
  if (!ev) { console.log("NO EVENT", kind); fails++; continue; }
  try { ev.text(probe, world); } catch (e) { console.log("TEXT THROW", kind, e.message); fails++; }
  for (let i = 0; i < ev.choices.length; i++) for (let rep = 0; rep < 30; rep++) {
    const c = structuredClone(probe); const e2 = nextDecisionEvent(c, world);
    try {
      const ch = e2.choices[i]; if (ch.disabled) break;
      ch.effect(c, world); const t = ch.resultText?.(c, world);
      if (typeof t !== "string" || !t) { console.log("EMPTY RESULT", kind, i); fails++; break; }
      const bad = []; chk(c, "c", bad); if (bad.length) { console.log("NaN", kind, i, bad[0]); fails++; }
      if ((c.decisions ?? []).length) { console.log("DECISION NOT FINISHED", kind, i); fails++; break; }
    } catch (e) { console.log("THROW", kind, i, e.message, (e.stack.split("\n")[1] ?? "").trim()); fails++; break; }
  }
}
console.log(fails ? `direct tests: ${fails} failures` : "direct tests: clean");

const stats = { lives: 0, exceptions: 0, chosen: 0, stages: 0, completed: 0 };
const errs = new Map();
for (let i = 0; i < N; i++) {
  const c = createCharacter("S" + i, "P", ["male", "female"][i % 2], REGIONS[i % 12]);
  const w = createInitialWorldState(); stats.lives++;
  try {
    for (let y = 0; y < 90 && c.alive; y++) {
      const before = c.ambition?.stage ?? 0;
      const res = ageUp(c, w);
      if (!c.alive) break;
      let ev = res.pendingEvent ?? nextDecisionEvent(c, w);
      let g = 0;
      while (ev && g++ < 20) {
        const opts = (ev.choices ?? []).map((ch, idx) => ({ ch, idx })).filter((x) => !x.ch.disabled);
        if (!opts.length) break;
        if (/^amoffer/.test(ev.id ?? "")) stats.chosen++;
        ev = resolveEvent(c, w, ev, opts[Math.floor(Math.random() * opts.length)].idx);
      }
      c.notices = [];
      if (c.age === 22 && !c.job) c.job = { title: "Clerk", salary: 28000 + (i % 6) * 14000, kind: "fulltime", years: 0, company: { name: "Acme" }, perf: 60 };
      if (c.ambition && c.age % 3 === 0) donate(c, Math.floor(c.money * 0.2));
      if ((c.ambition?.stage ?? 0) > before) stats.stages++;
      const bad = []; chk(c, "c", bad); if (bad.length) throw new Error("NaN at " + bad[0]);
    }
    stats.completed += (c.ambitionsDone ?? []).length;
  } catch (e) { stats.exceptions++; const k = e.message + " @ " + (e.stack.split("\n")[1] ?? "").trim(); errs.set(k, (errs.get(k) ?? 0) + 1); }
}
console.log(stats); for (const [k, v] of errs) console.log(v, "x", k);
console.log(stats.exceptions || fails ? "FAILURES" : "ALL CLEAN");
