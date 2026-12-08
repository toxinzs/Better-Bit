// People who remember (v2.14): full-life sim + a direct test of every initiative decision.
// node --import ./scripts/register-ts.mjs scripts/sim-people.mjs 300
import { createCharacter, ageUp, resolveEvent } from "./../src/engine/lifeEngine.ts";
import { createInitialWorldState } from "./../src/engine/worldState.ts";
import { nextDecisionEvent, queueDecision } from "./../src/engine/decisionQueue.ts";
import { newPerson } from "./../src/engine/people.ts";
import { tell } from "./../src/engine/personMemory.ts";
import "./../src/engine/initiative.ts";

const REGIONS = ["us","uk","nigeria","japan","brazil","canada","australia","germany","france","india","mexico","southkorea"];
const N = Number(process.argv[2] ?? 300);
const world = createInitialWorldState();
let fails = 0;
const chk = (o, path, out) => { if (typeof o === "number" && !Number.isFinite(o)) out.push(path); else if (o && typeof o === "object") for (const k of Object.keys(o)) chk(o[k], path + "." + k, out); };

// ---------- 1. every decision, every choice, straight ----------
function base() {
  const c = createCharacter("P", "Test", "female", "us");
  c.age = 36; c.money = 60000; c.yearLog = []; c.network = 20;
  c.job = { title: "Analyst", salary: 50000, minAge: 18, kind: "fulltime", field: "Finance & Business", perf: 60, rapport: 55, rung: 1, since: 30 };
  const f = newPerson(c, { type: "friend", age: 36 }); f.name = "Dee Friend"; f.level = 60; f.traits = ["competitive", "adventurous"];
  c.relationships.push(f);
  return { c, f };
}
const setups = {
  pCollect: (c, f) => { f.ledger = -900; tell(f, 33, "owing", "You borrowed $900.", -0.5); },
  pDeadbeat: (c, f) => { f.ledger = 1200; tell(f, 30, "lent", "You lent them $1,200.", 0.5); },
  pGrudge: (c, f) => { tell(f, 30, "turned_down", "You turned them down.", -2); },
  pGrudgeMissed: (c, f) => { tell(f, 30, "missed", "You weren't there for their wedding.", -2); },
  pGoalAsk: (c, f) => { f.goal = { kind: "business", since: 35, years: 3, text: "open a café" }; },
  pGoalAskSoft: (c, f) => { f.goal = { kind: "degree", since: 35, years: 3, text: "go back to school" }; },
  pRival: (c, f) => { f.rival = { since: 36, why: "They've been telling people your business." }; },
  pScheme0: (c, f) => {}, pScheme1: (c, f) => {}, pScheme2: (c, f) => {}, pScheme3: (c, f) => {},
  pIntro0: (c, f) => {}, pIntro1: (c, f) => { f.favor = 70; },
};
for (const [name, setup] of Object.entries(setups)) {
  const kind = name.replace(/\d$/, "").replace("Missed", "").replace("Soft", "");
  const data = name.startsWith("pScheme") ? { scheme: Number(name.slice(-1)) } : name.startsWith("pIntro") ? { kind: Number(name.slice(-1)) } : undefined;
  const probe = base(); setup(probe.c, probe.f);
  queueDecision(probe.c, { kind, relId: probe.f.id, data });
  const ev = nextDecisionEvent(probe.c, world);
  if (!ev) { console.log("NO EVENT", name); fails++; continue; }
  try { ev.text(probe.c, world); } catch (e) { console.log("TEXT THROW", name, e.message); fails++; }
  for (let i = 0; i < ev.choices.length; i++) for (let rep = 0; rep < 30; rep++) {
    const c = structuredClone(probe.c);
    const e2 = nextDecisionEvent(c, world);
    try {
      const ch = e2.choices[i];
      if (ch.disabled) break;
      ch.effect(c, world); const t = ch.resultText?.(c, world);
      if (typeof t !== "string" || !t) { console.log("EMPTY RESULT", name, i); fails++; break; }
      const bad = []; chk(c, "c", bad); if (bad.length) { console.log("NaN", name, i, bad[0]); fails++; }
      if ((c.decisions ?? []).length) { console.log("DECISION NOT FINISHED", name, i); fails++; break; }
    } catch (e) { console.log("THROW", name, i, e.message, (e.stack.split("\n")[1] ?? "").trim()); fails++; break; }
  }
}
console.log(fails ? `direct test: ${fails} failures` : "direct test: every initiative decision and choice ran clean");

// ---------- 2. whole lives ----------
const fired = {}; const mems = {}; const goals = {};
let exceptions = 0, lives = 0, years = 0, adultYears = 0, rivalLives = 0, estranged = 0, withMem = 0;
const errs = new Map();
for (let i = 0; i < N; i++) {
  const c = createCharacter("T" + i, "P", ["male", "female"][i % 2], REGIONS[i % 12]);
  const w = createInitialWorldState();
  lives++;
  try {
    for (let y = 0; y < 100 && c.alive; y++) {
      const res = ageUp(c, w);
      years++; if (c.age >= 18) adultYears++;
      if (!c.alive) break;
      let ev = res.pendingEvent ?? nextDecisionEvent(c, w);
      let g = 0;
      while (ev && g++ < 20) {
        const m = /^(pcollect|pdeadbeat|pgrudge|pgoal|prival|pscheme|pintro)-/.exec(ev.id ?? "");
        if (m) fired[m[1]] = (fired[m[1]] ?? 0) + 1;
        const opts = (ev.choices ?? []).map((ch, idx) => ({ ch, idx })).filter((x) => !x.ch.disabled);
        if (!opts.length) break;
        ev = resolveEvent(c, w, ev, opts[Math.floor(Math.random() * opts.length)].idx);
      }
      c.notices = [];
      const bad = []; chk(c, "c", bad); if (bad.length) throw new Error("NaN at " + bad[0]);
    }
  } catch (e) { exceptions++; const k = e.message + " @ " + (e.stack.split("\n")[1] ?? "").trim(); errs.set(k, (errs.get(k) ?? 0) + 1); }
  let any = false;
  for (const r of c.relationships) {
    for (const m of r.mem ?? []) { mems[m.kind] = (mems[m.kind] ?? 0) + 1; any = true; }
    if (r.goal) goals[r.goal.kind] = (goals[r.goal.kind] ?? 0) + 1;
    if (r.rival) rivalLives++;
    if (r.status === "estranged") estranged++;
  }
  if (any) withMem++;
}
const total = Object.values(fired).reduce((a, b) => a + b, 0);
console.log(`lives ${lives}, exceptions ${exceptions}, initiatives per life ${(total / lives).toFixed(1)} (${(100 * total / adultYears).toFixed(0)}% of adult years), lives with a person-memory ${(100 * withMem / lives).toFixed(0)}%`);
console.log("fired:", Object.entries(fired).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}:${v}`).join(" "));
console.log("person memories:", Object.entries(mems).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}:${v}`).join(" "));
console.log("goals left at the end:", JSON.stringify(goals), "| active rivals at end:", rivalLives, "| estranged:", estranged);
for (const [k, v] of errs) console.log("ERR", v, k);
if (fails || exceptions) process.exitCode = 1;
