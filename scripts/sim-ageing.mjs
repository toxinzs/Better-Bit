// Growing old: whole lives lived to the end, with a parent who needs care and kids who do or don't show up.
// node --import ./scripts/register-ts.mjs scripts/sim-ageing.mjs 120
import { createCharacter, ageUp, resolveEvent } from "./../src/engine/lifeEngine.ts";
import { createInitialWorldState } from "./../src/engine/worldState.ts";
import { nextDecisionEvent } from "./../src/engine/decisionQueue.ts";
import { newPerson } from "./../src/engine/people.ts";
import { adoptChild } from "./../src/engine/family.ts";
import { ensureAgeing, careCost, medsCost, frailtyWord } from "./../src/engine/ageing.ts";
import "./../src/data/arcs/index.ts";

const N = Number(process.argv[2] ?? 120);
let exceptions = 0, fails = 0;
const chk = (o, path, out) => { if (typeof o === "number" && !Number.isFinite(o)) out.push(path); else if (o && typeof o === "object") for (const k of Object.keys(o)) chk(o[k], path + "." + k, out); };
const bad = (t) => typeof t === "string" && /undefined|NaN|\[object|\{he\}|\{she\}|\{him\}|\{his\}|\{He\}|\{They\}|\{n\}|\$\{/.test(t);
const S = { lives: 0, kinds: {}, bad: 0, scenes: 0, living: {}, deaths: [], ageAt: {}, stage3: 0, remission: 0, parentCare: {}, lifeScenes: [] };
const POLICIES = ["careful", "passive", "random", "careless"];
const R = Object.fromEntries(POLICIES.map((p) => [p, { n: 0, deaths: [], care: 0, scenes: 0 }]));

function drive(c, w, ev, policy) {
  let g = 0;
  while (ev && g++ < 30) {
    if (typeof ev.id !== "string") { console.log("NO ID", JSON.stringify(ev)); S.bad++; break; }
    const k = ev.id.split("-")[0];
    if (k.startsWith("hl")) { S.kinds[k] = (S.kinds[k] ?? 0) + 1; S.scenes++; R[policy].scenes++; }
    const t0 = ev.text?.(c, w); if (bad(t0)) { S.bad++; console.log("BAD TEXT:", ev.id, t0); }
    const o = (ev.choices ?? []).map((ch, idx) => ({ ch, idx })).filter((x) => !x.ch.disabled);
    if (!o.length) break;
    const good = o.filter((x) => x.ch.tone === "good");
    const pick = policy === "careful" ? (good[0] ?? o[0]) : policy === "passive" ? o[o.length > 1 ? 1 : 0] : policy === "careless" ? o[o.length - 1] : o[Math.floor(Math.random() * o.length)];
    const next = resolveEvent(c, w, ev, pick.idx);
    const t = pick.ch.resultText?.(c, w); if (bad(t)) { S.bad++; console.log("BAD RESULT:", ev.id, t); }
    ev = next;
  }
}

for (let i = 0; i < N; i++) {
  const policy = POLICIES[i % 4];
  const c = createCharacter("P", "Test", i % 2 ? "female" : "male", "us");
  const w = createInitialWorldState();
  c.age = 30 + (i % 8); c.money = 40000; c.yearLog = []; c.educationStage = "graduated";
  c.job = { title: "Analyst", baseTitle: "Analyst", field: "Office & Admin", salary: 62000, kind: "fulltime", minAge: 18, hours: 40, rung: 0, perf: 60, rapport: 50, since: c.age };
  const m = newPerson(c, { type: "partner", age: c.age + 1 }); m.level = 70; m.met = c.age - 5; m.married = true; c.relationships.push(m);
  for (let k = 0; k < 1 + (i % 3); k++) adoptChild(c, "infant", m);
  S.lives++; const rec = R[policy]; rec.n++;
  let careYears = 0, last = "own";
  try {
    for (let y = 0; y < 75 && c.alive; y++) {
      if (c.money < 3000 && c.age < 62) c.money = 3000;
      if (!c.job && c.age < 62) c.job = { title: "Analyst", baseTitle: "Analyst", field: "Office & Admin", salary: 55000, kind: "fulltime", minAge: 18, hours: 40, rung: 0, perf: 55, rapport: 50, since: c.age };
      const res = ageUp(c, w); if (!c.alive) break;
      drive(c, w, res.pendingEvent ?? nextDecisionEvent(c, w), policy);
      for (let q = 0; q < 8; q++) { const nx = nextDecisionEvent(c, w); if (!nx) break; drive(c, w, nx, policy); }
      for (const l of c.yearLog) if (bad(l)) { S.bad++; console.log("BAD LOG:", l); }
      c.notices = [];
      const b = []; chk(c, "c", b); if (b.length) throw new Error("NaN at " + b[0]);
      const a = ensureAgeing(c);
      if (!(a.frailty >= 0 && a.frailty <= 100)) throw new Error("frailty " + a.frailty);
      if (a.living !== "own") careYears++;
      if (a.living !== last) { S.living[a.living] = (S.living[a.living] ?? 0) + 1; last = a.living; }
      for (const x of c.conditions ?? []) if (x.stage === 3) S.stage3++;
      for (const r of c.relationships) if (r.care) S.parentCare[r.care.where] = (S.parentCare[r.care.where] ?? 0) + 1;
      const cost = careCost(c) + medsCost(c); if (cost > 400000) throw new Error("care cost " + cost);
    }
    rec.deaths.push(c.age); S.deaths.push(c.age); S.causes ??= {}; S.causes[c.causeOfDeath ?? '?'] = (S.causes[c.causeOfDeath ?? '?'] ?? 0) + 1; rec.care += careYears;
    S.ageAt[Math.floor(c.age / 10) * 10] = (S.ageAt[Math.floor(c.age / 10) * 10] ?? 0) + 1;
  } catch (e) { exceptions++; if (exceptions < 4) console.log("THROW", e.message, e.stack.split("\n").slice(1, 6).join(" | ")); }
}
const med = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)] ?? 0; };
for (const p of POLICIES) { const r = R[p]; console.log(`${p.padEnd(9)} lives ${r.n}: median death ${med(r.deaths)}, years in care/help ${(r.care / Math.max(1, r.n)).toFixed(1)}, hl scenes ${(r.scenes / Math.max(1, r.n)).toFixed(1)}`); }
console.log(`overall median death ${med(S.deaths)}  by decade ${JSON.stringify(S.ageAt)}`);
console.log(`scenes ${S.scenes}, kinds ${JSON.stringify(S.kinds)}`);
console.log(`living moves ${JSON.stringify(S.living)}, parent care ${JSON.stringify(S.parentCare)}, advanced-condition years ${S.stage3}`);
console.log("causes", JSON.stringify(S.causes));
console.log(`bad text ${S.bad}, exceptions ${exceptions}`);
if (exceptions || S.bad) fails++;
if (N >= 90) for (const k of ["hlscreen", "hlfall", "hlhelp", "hlparent", "hllast"]) if (!S.kinds[k]) { console.log("NEVER SAW", k); fails++; }
process.exit(fails ? 1 : 0);
