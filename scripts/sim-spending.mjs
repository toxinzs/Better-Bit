// Where the money goes: a working life of spending scenes under different habits.
// node --import ./scripts/register-ts.mjs scripts/sim-spending.mjs 120
import { createCharacter, ageUp, resolveEvent } from "./../src/engine/lifeEngine.ts";
import { createInitialWorldState } from "./../src/engine/worldState.ts";
import { nextDecisionEvent } from "./../src/engine/decisionQueue.ts";
import { newPerson } from "./../src/engine/people.ts";
import { adoptChild } from "./../src/engine/family.ts";
import { ensureSpending, spendRate, habitWord } from "./../src/engine/spending.ts";
import "./../src/data/arcs/index.ts";

const N = Number(process.argv[2] ?? 120);
let exceptions = 0, fails = 0;
const chk = (o, path, out) => { if (typeof o === "number" && !Number.isFinite(o)) out.push(path); else if (o && typeof o === "object") for (const k of Object.keys(o)) chk(o[k], path + "." + k, out); };
const bad = (t) => typeof t === "string" && /undefined|NaN|\[object|\{he\}|\{she\}|\{him\}|\{his\}|\{He\}|\{They\}|\{n\}|\$\{/.test(t);
const S = { lives: 0, kinds: {}, bad: 0, scenes: 0, neg: 0 };
const POLICIES = ["saver", "balanced", "random", "spender"];
const R = Object.fromEntries(POLICIES.map((p) => [p, { n: 0, cash60: [], habit: 0, spent: 0, happy: 0, years: 0, scenes: 0, worried: 0 }]));

function drive(c, w, ev, policy) {
  let g = 0;
  while (ev && g++ < 30) {
    if (typeof ev.id !== "string") { console.log("NO ID", JSON.stringify(ev)); S.bad++; break; }
    const k = ev.id.split("-")[0];
    if (k.startsWith("sp")) { S.kinds[k] = (S.kinds[k] ?? 0) + 1; S.scenes++; R[policy].scenes++; }
    const t0 = ev.text?.(c, w); if (bad(t0)) { S.bad++; console.log("BAD TEXT:", ev.id, t0); }
    const o = (ev.choices ?? []).map((ch, idx) => ({ ch, idx })).filter((x) => !x.ch.disabled);
    if (!o.length) break;
    const good = o.filter((x) => x.ch.tone === "good");
    // saver: the sensible option; spender: the first (usually "buy it / match them"); balanced: the second
    const pick = policy === "saver" ? (good[good.length - 1] ?? o[o.length - 1]) : policy === "spender" ? o[0] : policy === "balanced" ? o[Math.min(1, o.length - 1)] : o[Math.floor(Math.random() * o.length)];
    const next = resolveEvent(c, w, ev, pick.idx);
    const t = pick.ch.resultText?.(c, w); if (bad(t)) { S.bad++; console.log("BAD RESULT:", ev.id, t); }
    ev = next;
  }
}
const med = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)] ?? 0; };

for (let i = 0; i < N; i++) {
  const policy = POLICIES[i % 4];
  const c = createCharacter("P", "Test", i % 2 ? "female" : "male", "us");
  const w = createInitialWorldState();
  c.age = 26 + (i % 4); c.money = 15000; c.yearLog = []; c.educationStage = "graduated";
  c.lifestyle = ["frugal", "normal", "comfortable", "normal"][i % 4];
  const sal = [38000, 52000, 75000, 110000][Math.floor(i / 4) % 4];
  c.job = { title: "Analyst", baseTitle: "Analyst", field: "Office & Admin", salary: sal, kind: "fulltime", minAge: 18, hours: 40, rung: 0, perf: 60, rapport: 50, since: c.age };
  if (i % 2 === 0) { const m = newPerson(c, { type: "partner", age: c.age + 1 }); m.level = 70; m.met = c.age - 4; m.married = true; c.relationships.push(m); for (let k = 0; k < (i % 3); k++) adoptChild(c, "infant", m); }
  S.lives++; const rec = R[policy]; rec.n++;
  try {
    for (let y = 0; y < 40 && c.alive && c.age < 70; y++) {
      if (!c.job && c.age < 62) c.job = { title: "Analyst", baseTitle: "Analyst", field: "Office & Admin", salary: sal * 0.9, kind: "fulltime", minAge: 18, hours: 40, rung: 0, perf: 55, rapport: 50, since: c.age };
      const res = ageUp(c, w); if (!c.alive) break;
      drive(c, w, res.pendingEvent ?? nextDecisionEvent(c, w), policy);
      for (let q = 0; q < 8; q++) { const nx = nextDecisionEvent(c, w); if (!nx) break; drive(c, w, nx, policy); }
      for (const l of c.yearLog) if (bad(l)) { S.bad++; console.log("BAD LOG:", l); }
      c.notices = [];
      const b = []; chk(c, "c", b); if (b.length) throw new Error("NaN at " + b[0]);
      const sp = ensureSpending(c);
      if (!(sp.habit >= 0 && sp.habit <= 100)) throw new Error("habit " + sp.habit);
      if (c.money < -1) S.neg++;
      rec.spent += sp.spent ?? 0; rec.happy += c.stats.happiness; rec.years++;
      if (c.age === 60) rec.cash60.push(c.money);
    }
    rec.habit += ensureSpending(c).habit;
  } catch (e) { exceptions++; if (exceptions < 4) console.log("THROW", e.message, e.stack.split("\n").slice(1, 6).join(" | ")); }
}
for (const p of POLICIES) { const r = R[p]; console.log(`${p.padEnd(9)} lives ${r.n}: habit ${(r.habit / Math.max(1, r.n)).toFixed(0)} (${habitWord(r.habit / Math.max(1, r.n))}), spent/yr $${Math.round(r.spent / Math.max(1, r.years)).toLocaleString()}, median cash at 60 $${Math.round(med(r.cash60)).toLocaleString()}, happiness ${(r.happy / Math.max(1, r.years)).toFixed(0)}, scenes/life ${(r.scenes / Math.max(1, r.n)).toFixed(1)}`); }
console.log(`scenes ${S.scenes}, kinds ${JSON.stringify(S.kinds)}, years with negative cash ${S.neg}`);
console.log(`bad text ${S.bad}, exceptions ${exceptions}`);
if (exceptions || S.bad) fails++;
if (N >= 90) {
  for (const k of ["spholiday", "spsplurge", "spkeepup", "spgive"]) if (!S.kinds[k]) { console.log("NEVER SAW", k); fails++; }
  const a = R.saver, b = R.spender;
  if (med(a.cash60) <= med(b.cash60)) { console.log("SAVING DOESN'T BUILD ANYTHING"); fails++; }
}
process.exit(fails ? 1 : 0);
