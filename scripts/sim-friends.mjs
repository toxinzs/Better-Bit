// A life's worth of friends: the circle, what their lives bring to your door, loneliness, and whether what
// you DO about it (host people, go and meet people, show up) makes a difference.
// node --import ./scripts/register-ts.mjs scripts/sim-friends.mjs 120
import { createCharacter, ageUp, resolveEvent } from "./../src/engine/lifeEngine.ts";
import { createInitialWorldState } from "./../src/engine/worldState.ts";
import { nextDecisionEvent } from "./../src/engine/decisionQueue.ts";
import { newPerson } from "./../src/engine/people.ts";
import { hostGathering, makeFriends } from "./../src/engine/friendLife.ts";
import { solid, pals, roleOfFriend, groupsOf, circleWord, lonelyWord, ensureCircle } from "./../src/engine/friends.ts";
import "./../src/data/arcs/index.ts";

const N = Number(process.argv[2] ?? 120);
let exceptions = 0, fails = 0;
const chk = (o, path, out) => { if (typeof o === "number" && !Number.isFinite(o)) out.push(path); else if (o && typeof o === "object") for (const k of Object.keys(o)) chk(o[k], path + "." + k, out); };
const bad = (t) => typeof t === "string" && /undefined|NaN|\[object|\{he\}|\{she\}|\{him\}|\{his\}|\{He\}|\{They\}|\{n\}|\$\{/.test(t);
const KINDS = ["frwedding", "frbaby", "frdivorce", "frjob", "frcrisis", "frmove", "frflake", "frenvy", "frside", "frwarn", "frcover", "frreunion", "frsplit", "frlonely", "frreconnect", "frlifeline", "frhost", "frmake"];
const S = { popups: 0, kinds: {}, badText: 0, lives: 0, minorScenes: 0, roles: {}, groups: 0, best: 0, bestLost: 0, maxLonely: 0 };
const POLICIES = ["tender", "passive", "random", "careless"];
const R = Object.fromEntries(POLICIES.map((p) => [p, { n: 0, solid: 0, lonely: 0, years: 0, best: 0, circle60: 0, scenes: 0 }]));

function drive(c, w, ev, policy) {
  let g = 0;
  while (ev && g++ < 30) {
    S.popups++;
    const kind = KINDS.find((k) => (ev.id ?? "").startsWith(k)) ?? "other";
    if (kind !== "other") { S.kinds[kind] = (S.kinds[kind] ?? 0) + 1; if (c.age < 18) S.minorScenes++; }
    const t0 = ev.text?.(c, w); if (bad(t0)) { S.badText++; console.log("BAD TEXT:", kind, t0); }
    const o = (ev.choices ?? []).map((ch, idx) => ({ ch, idx })).filter((x) => !x.ch.disabled);
    if (!o.length) break;
    const good = o.filter((x) => x.ch.tone === "good");
    const pick = policy === "tender" ? (good[0] ?? o[0]) : policy === "passive" ? o[o.length > 1 ? 1 : 0] : policy === "careless" ? o[o.length - 1] : o[Math.floor(Math.random() * o.length)];
    const next = resolveEvent(c, w, ev, pick.idx);
    const t = pick.ch.resultText?.(c, w); if (bad(t)) { S.badText++; console.log("BAD RESULT:", kind, t); }
    ev = next;
  }
}

for (let i = 0; i < N; i++) {
  const policy = process.env.POLICY ?? POLICIES[i % 4];
  const c = createCharacter("P", "Test", i % 2 ? "female" : "male", "us");
  const w = createInitialWorldState();
  c.age = 19 + (i % 4); c.money = 9000; c.yearLog = []; c.educationStage = "graduated";
  c.personality = { ...(c.personality ?? {}), e: [25, 50, 75, 40][i % 4] };
  c.job = { title: "Analyst", baseTitle: "Analyst", field: "Office & Admin", salary: 42000, kind: "fulltime", minAge: 18, hours: 40, rung: 0, perf: 60, rapport: 50, since: c.age };
  for (let k = 0; k < 2 + (i % 4); k++) { const f = newPerson(c, { type: "friend", age: c.age + (k % 3) - 1, level: 52 + k * 7 }); f.met = c.age - 4 - k; c.relationships.push(f); }
  if (i % 3 === 0) { c.relationships = c.relationships.filter((r) => r.type !== "partner"); const m = newPerson(c, { type: "partner", age: c.age + 1 }); m.level = 66; m.met = c.age - 2; m.married = i % 6 === 0; c.relationships.push(m); }
  S.lives++;
  const rec = R[policy]; rec.n++;
  let years = 0, sumSolid = 0, sumLonely = 0;
  try {
    for (let y = 0; y < 52 && c.alive && c.age < 75; y++) {
      if (c.money < 5000) c.money = 5000;
      if (!c.job && c.age < 62) c.job = { title: "Analyst", baseTitle: "Analyst", field: "Office & Admin", salary: 40000, kind: "fulltime", minAge: 18, hours: 40, rung: 0, perf: 55, rapport: 50, since: c.age };
      const res = ageUp(c, w); if (!c.alive) break;
      drive(c, w, res.pendingEvent ?? nextDecisionEvent(c, w), policy);
      for (let q = 0; q < 8; q++) { const nx = nextDecisionEvent(c, w); if (!nx) break; drive(c, w, nx, policy); }
      if (policy === "tender" && c.age >= 20) {
        if (y % 2 === 0) { const ev = hostGathering(c); if (ev) drive(c, w, ev, policy); }
        if (solid(c).length < 4) { const ev = makeFriends(c); if (ev) drive(c, w, ev, policy); }
      }
      for (const l of c.yearLog) if (bad(l)) { S.badText++; console.log("BAD LOG:", l); }
      c.notices = [];
      const b = []; chk(c, "c", b); if (b.length) throw new Error("NaN at " + b[0]);
      for (const r of c.relationships) { if (!(r.level >= 0 && r.level <= 100)) throw new Error(`level ${r.level}`); if (r.type === "friend" && r.pal && r.pal.life && !(r.pal.life.kids >= 0)) throw new Error("kids"); }
      const soc = ensureCircle(c);
      if (c.age >= 18) { years++; sumSolid += solid(c).length; sumLonely += soc.lonely > 0 ? 1 : 0; if (soc.lonely > S.maxLonely) S.maxLonely = soc.lonely; }
      if (c.age >= 30 && groupsOf(c).length) S.groups++;
    }
    for (const r of pals(c)) S.roles[roleOfFriend(r)] = (S.roles[roleOfFriend(r)] ?? 0) + 1;
    rec.years += years; rec.solid += sumSolid / Math.max(1, years); rec.lonely += sumLonely / Math.max(1, years);
    if (c.circle?.best) { rec.best++; S.best++; }
    rec.circle60 += solid(c).length;
    S.bestLost += (c.memories ?? []).filter((m) => m.kind === "lost_best_friend" || m.kind === "lost_a_best_friend").length;
  } catch (e) { exceptions++; if (exceptions < 4) console.log("THROW", e.message, e.stack.split("\n").slice(1, 6).join(" | ")); }
}
for (const p of POLICIES) { const r = R[p]; const n = Math.max(1, r.n); console.log(`${p.padEnd(9)} lives ${r.n}: avg close friends ${(r.solid / n).toFixed(1)} (${circleWord(Math.round(r.solid / n))}), years lonely ${(100 * r.lonely / n).toFixed(0)}%, best friend at the end ${r.best}/${r.n}, circle at the end ${(r.circle60 / n).toFixed(1)}`); }
console.log(`popups ${S.popups}, kinds ${JSON.stringify(S.kinds)}`);
console.log(`roles ${JSON.stringify(S.roles)}, group-years ${S.groups}, best friends ${S.best}, best lost ${S.bestLost}, max lonely run ${S.maxLonely} (${lonelyWord(S.maxLonely)})`);
console.log(`bad text ${S.badText}, scenes under 18: ${S.minorScenes}, exceptions ${exceptions}`);
if (exceptions) fails++;
if (S.badText) fails++;
if (S.minorScenes) fails++;
if (N >= 90) {
  const t = R.tender, p = R.passive;
  if (t.solid / Math.max(1, t.n) <= p.solid / Math.max(1, p.n) + 0.4) { console.log(`TENDING FRIENDSHIPS DOESN'T MATTER: ${(t.solid / t.n).toFixed(1)} vs ${(p.solid / p.n).toFixed(1)}`); fails++; }
  for (const k of ["frwedding", "frbaby", "frdivorce", "frcrisis", "frreunion", "frlonely"]) if (!S.kinds[k]) { console.log("NEVER SAW", k); fails++; }
}
process.exit(fails ? 1 : 0);
