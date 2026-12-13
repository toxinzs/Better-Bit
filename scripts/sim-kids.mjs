// Kids as people: a parent's life lived through their children's whole childhoods and into their adulthood.
// node --import ./scripts/register-ts.mjs scripts/sim-kids.mjs 120
import { createCharacter, ageUp, resolveEvent } from "./../src/engine/lifeEngine.ts";
import { createInitialWorldState } from "./../src/engine/worldState.ts";
import { nextDecisionEvent } from "./../src/engine/decisionQueue.ts";
import { newPerson } from "./../src/engine/people.ts";
import { adoptChild } from "./../src/engine/family.ts";
import { kidsOf, minorsOf, grownOf, upkeepOf, parentKind, ensureKid, attention, talkKid, cheerKid, dayOut } from "./../src/engine/kidLife.ts";
import "./../src/data/arcs/index.ts";

const N = Number(process.argv[2] ?? 120);
let exceptions = 0, fails = 0;
const chk = (o, path, out) => { if (typeof o === "number" && !Number.isFinite(o)) out.push(path); else if (o && typeof o === "object") for (const k of Object.keys(o)) chk(o[k], path + "." + k, out); };
const bad = (t) => typeof t === "string" && /undefined|NaN|\[object|\{he\}|\{she\}|\{him\}|\{his\}|\{He\}|\{They\}|\{n\}|\$\{/.test(t);
const S = { popups: 0, kinds: {}, badText: 0, lives: 0, kdYoung: 0, kdTotal: 0, upkeepMax: 0, broke: 0, left: 0, back: 0, estranged: 0, estrP: {}, leftP: {}, kinds2: {}, perLife: 0 };
const POLICIES = ["present", "passive", "random", "careless"];
const R = Object.fromEntries(POLICIES.map((p) => [p, { n: 0, mood: 0, seen: 0, school: 0, kids: 0, scenes: 0 }]));

function drive(c, w, ev, policy) {
  let g = 0;
  while (ev && g++ < 30) {
    S.popups++; if (typeof ev.id !== "string") { console.log("NO ID prev", globalThis.__prev, JSON.stringify(ev), "queue", JSON.stringify((c.decisions ?? []).map((d) => d.kind))); S.badText++; }
    const isKd = (ev.id ?? "").startsWith("kd");
    if (isKd) { const k = ev.id.split("-")[0]; S.kinds[k] = (S.kinds[k] ?? 0) + 1; S.kdTotal++; }
    const t0 = ev.text?.(c, w); if (bad(t0)) { S.badText++; console.log("BAD TEXT:", ev.id, t0); }
    const o = (ev.choices ?? []).map((ch, idx) => ({ ch, idx })).filter((x) => !x.ch.disabled);
    if (!o.length) break;
    const good = o.filter((x) => x.ch.tone === "good");
    const pick = policy === "present" ? (good[0] ?? o[0]) : policy === "passive" ? o[o.length > 1 ? 1 : 0] : policy === "careless" ? o[o.length - 1] : o[Math.floor(Math.random() * o.length)];
    const next = resolveEvent(c, w, ev, pick.idx);
    const t = pick.ch.resultText?.(c, w); if (bad(t)) { S.badText++; console.log("BAD RESULT:", ev.id, t); }
    globalThis.__prev = ev.id; ev = next;
  }
}

for (let i = 0; i < N; i++) {
  const policy = POLICIES[i % 4];
  const c = createCharacter("P", "Test", i % 2 ? "female" : "male", "us");
  const w = createInitialWorldState();
  c.age = 27 + (i % 6); c.money = 20000; c.yearLog = []; c.educationStage = "graduated";
  c.job = { title: "Analyst", baseTitle: "Analyst", field: "Office & Admin", salary: 52000, kind: "fulltime", minAge: 18, hours: 40, rung: 0, perf: 60, rapport: 50, since: c.age };
  const m = newPerson(c, { type: "partner", age: c.age + 1 }); m.level = 72; m.met = c.age - 4; m.married = true; c.relationships.push(m);
  const nk = process.env.NOKIDS ? 0 : 1 + (i % 3); for (let k = 0; k < nk; k++) adoptChild(c, "infant", m);
  S.lives++; const rec = R[policy]; rec.n++;
  let lifeScenes = 0;
  try {
    for (let y = 0; y < 45 && c.alive; y++) {
      if (c.money < 3000) { c.money = 3000; S.broke++; }
      if (!c.job && c.age < 62) c.job = { title: "Analyst", baseTitle: "Analyst", field: "Office & Admin", salary: 50000, kind: "fulltime", minAge: 18, hours: 40, rung: 0, perf: 55, rapport: 50, since: c.age };
      const res = ageUp(c, w); if (!c.alive) break;
      const before = S.kdTotal;
      drive(c, w, res.pendingEvent ?? nextDecisionEvent(c, w), policy);
      for (let q = 0; q < 8; q++) { const nx = nextDecisionEvent(c, w); if (!nx) break; drive(c, w, nx, policy); }
      lifeScenes += S.kdTotal - before;
      if (policy === "present" && c.alive) for (const r of minorsOf(c)) { try { const a = Math.floor(c.age); talkKid(c, r, 0); cheerKid(c, r); dayOut(c, r); } catch (e) { throw e; } }
      for (const l of c.yearLog) if (bad(l)) { S.badText++; console.log("BAD LOG:", l); }
      c.notices = [];
      const b = []; chk(c, "c", b); if (b.length) throw new Error("NaN at " + b[0]);
      for (const r of kidsOf(c)) { const k = ensureKid(r); for (const f of ["mood", "seen", "school", "friends"]) if (!(k[f] >= 0 && k[f] <= 100)) throw new Error(`kid ${f} ${k[f]}`); }
      const up = upkeepOf(c); if (up > S.upkeepMax) S.upkeepMax = up;
      if (up > (c.job?.salary ?? 50000) * 0.9) throw new Error(`upkeep ${up} too high for salary`);
    }
    for (const r of kidsOf(c)) { const k = ensureKid(r); rec.mood += k.mood; rec.seen += k.seen; rec.school += k.school; rec.kids++; if (k.home === "away") S.left++; if ((k.rift ?? 0) >= 6) { S.estranged++; S.estrP[policy] = (S.estrP[policy] ?? 0) + 1; } if (k.home === "back") S.back++; }
    rec.scenes += lifeScenes; S.perLife += lifeScenes;
  } catch (e) { exceptions++; if (exceptions < 4) console.log("THROW", e.message, e.stack.split("\n").slice(1, 6).join(" | ")); }
}
for (const p of POLICIES) { const r = R[p]; const n = Math.max(1, r.kids); console.log(`${p.padEnd(9)} lives ${r.n}: kids at the end ${r.kids}, mood ${(r.mood / n).toFixed(0)}, seen ${(r.seen / n).toFixed(0)}, school ${(r.school / n).toFixed(0)}, kid scenes per life ${(r.scenes / Math.max(1, r.n)).toFixed(1)}`); }
console.log(`popups ${S.popups}, kd scenes ${S.kdTotal} (${(S.perLife / S.lives).toFixed(1)}/life), kinds ${JSON.stringify(S.kinds)}`);
console.log('estranged by policy', JSON.stringify(S.estrP));
console.log(`left home ${S.left}, back home ${S.back}, estranged ${S.estranged}, max upkeep $${S.upkeepMax}, broke bailouts ${S.broke}`);
console.log(`bad text ${S.badText}, exceptions ${exceptions}`);
if (exceptions) fails++;
if (S.badText) fails++;
if (N >= 90) {
  const a = R.present, b = R.careless;
  if (a.mood / Math.max(1, a.kids) <= b.mood / Math.max(1, b.kids) + 3) { console.log("BEING THERE DOESN'T MATTER"); fails++; }
  for (const k of ["kdnights", "kdschool", "kdgift", "kdhard", "kdleave", "kdpath", "kdback", "kdmeet", "kdrift", "kdsit", "kdsick", "kdlicense"]) if (!S.kinds[k]) { console.log("NEVER SAW", k); fails++; }
}
process.exit(fails ? 1 : 0);
