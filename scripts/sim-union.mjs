// A partnership over the years: closeness, spark and strain; what gets raised and what breaks; separation,
// reconciliation and divorce; and whether what you DO makes any difference.
// node --import ./scripts/register-ts.mjs scripts/sim-union.mjs 120
import { createCharacter, ageUp, resolveEvent, runPersonAction, actionsFor } from "./../src/engine/lifeEngine.ts";
import { createInitialWorldState } from "./../src/engine/worldState.ts";
import { nextDecisionEvent } from "./../src/engine/decisionQueue.ts";
import { newPerson } from "./../src/engine/people.ts";
import "./../src/data/arcs/index.ts";

const N = Number(process.argv[2] ?? 120);
let exceptions = 0, fails = 0;
const chk = (o, path, out) => { if (typeof o === "number" && !Number.isFinite(o)) out.push(path); else if (o && typeof o === "object") for (const k of Object.keys(o)) chk(o[k], path + "." + k, out); };
const bad = (t) => typeof t === "string" && /undefined|NaN|\[object|\{he\}|\{she\}|\{him\}|\{his\}|\{He\}|\{They\}|\{n\}|\$\{/.test(t);
const ENDS = {};
const S = { badText: 0, popups: 0, kinds: {}, sep: 0, reconciled: 0, divorced: 0, teen: 0, lives: 0, stale: 0 };
const POLICIES = ["attentive", "passive", "random", "careless"];
const R = Object.fromEntries(POLICIES.map((p) => [p, { n: 0, intact: 0, divorced: 0, sep: 0, close: 0, spark: 0, issues: 0 }]));

const LAST = { k: "" };
function drive(c, w, ev, policy) {
  let g = 0;
  while (ev && g++ < 30) {
    S.popups++;
    LAST.k = ev.id ?? ""; globalThis.__lastEv = LAST.k;
    const kind = (ev.id ?? "").replace(/-?\d.*$/, "").replace(/[^a-z]/gi, "").slice(0, 14);
    S.kinds[kind] = (S.kinds[kind] ?? 0) + 1;
    const t0 = ev.text?.(c, w); if (bad(t0)) { S.badText++; console.log("BAD TEXT:", t0); }
    const o = (ev.choices ?? []).map((ch, idx) => ({ ch, idx })).filter((x) => !x.ch.disabled);
    if (!o.length) break;
    const good = o.filter((x) => x.ch.tone === "good");
    const pick = policy === "attentive" || policy === "passive" ? (good[0] ?? o[0]) : policy === "careless" ? o[o.length - 1] : o[Math.floor(Math.random() * o.length)];
    const next = resolveEvent(c, w, ev, pick.idx);
    const t = pick.ch.resultText?.(c, w); if (bad(t)) { S.badText++; console.log("BAD RESULT:", t); }
    ev = next;
  }
}

// a teen can never have a union
{
  const c = createCharacter("P", "T", "female", "us"); c.age = 16;
  const r = newPerson(c, { type: "partner", age: 16 }); r.level = 80; c.relationships.push(r);
  const w = createInitialWorldState();
  ageUp(c, w);
  if (r.union) { S.teen++; console.log("TEEN UNION"); }
}

for (let i = 0; i < N; i++) {
  const policy = process.env.POLICY ?? POLICIES[i % 4];
  const c = createCharacter("P", "Test", i % 2 ? "female" : "male", "us");
  const w = createInitialWorldState();
  c.age = 27 + (i % 6); c.money = 60000; c.yearLog = []; c.educationStage = "graduated";
  c.job = { title: "Clerk", salary: 52000, kind: "fulltime", years: 3, company: { name: "Acme" }, perf: 60, rapport: 55, hours: i % 4 === 0 ? 55 : 42 };
  c.relationships = c.relationships.filter((r) => r.type !== "partner");
  const mate = newPerson(c, { type: "partner", age: c.age + 1 }); mate.level = 66; mate.married = true; mate.met = c.age - 4; mate.job = "Nurse"; c.relationships.push(mate);
  const kn = i % 3;
  for (let k = 0; k < kn; k++) { const kid = newPerson(c, { type: "child", age: 1 + k * 2 }); kid.coParent = mate.id; c.relationships.push(kid); }
  S.lives++;
  try {
    for (let y = 0; y < 22 && c.alive; y++) {
      const m = c.relationships.find((r) => r.type === "partner" && r.alive);
      if (!m) break;
      if (policy === "attentive" || (policy === "random" && Math.random() < 0.4)) {
        const want = policy === "attentive" ? ["talk", "goOut", "stateOfUs", "spendTime", "getaway", "counselling", "comeHome", "makeLove"] : ["talk", "goOut", "spendTime", "stateOfUs", "askSpace", "getaway", "counselling", "comeHome"];
        for (const k of want) {
          if (policy === "random" && Math.random() < 0.5) continue;
          const a = actionsFor(c, m).find((x) => x.key === k && x.state === "available");
          if (!a) continue;
          if (k === "getaway" && c.money < 4000) continue;
          const ev = runPersonAction(c, w, m.id, k);
          drive(c, w, ev, policy);
          if (c.money < 0) c.money = 0;
        }
      }
      c.money = Math.max(c.money, 15000);
      const res = ageUp(c, w); if (!c.alive) break;
      drive(c, w, res.pendingEvent ?? nextDecisionEvent(c, w), policy);
      for (let q = 0; q < 6; q++) { const nx = nextDecisionEvent(c, w); if (!nx) break; drive(c, w, nx, policy); }
      for (const l of c.yearLog) if (bad(l)) { S.badText++; console.log("BAD LOG:", l); }
      c.notices = [];
      const b = []; chk(c, "c", b); if (b.length) throw new Error("NaN at " + b[0]);
      for (const x of c.relationships) if (x.union && x.type !== "partner") { S.stale++; if (S.stale < 3) console.log("STALE", x.type, x.name, JSON.stringify(x.union).slice(0,120), "last", LAST.k); }
      { const gone = c.relationships.find((r) => r.id === mate.id && r.type === "ex"); if (gone && !ENDS[mate.id]) { ENDS[mate.id] = 1; const key = LAST.k.replace(/\d.*$/, "") + "|" + (c.yearLog.find((l) => /divorc|over for years/.test(l)) ? "log" : "-"); ENDS[key] = (ENDS[key] ?? 0) + 1; } }
      const mm = c.relationships.find((r) => r.type === "partner" && r.alive);
      if (mm?.union) {
        const u = mm.union;
        for (const k of ["close", "spark", "strain"]) if (!(u[k] >= 0 && u[k] <= 100)) throw new Error(`${k} out of range ${u[k]}`);
        if (u.sep && !mm.married) throw new Error("separated but not married");
      }
    }
    const end = c.relationships.find((r) => r.type === "partner" && r.alive);
    const exs = c.relationships.some((r) => r.type === "ex" && r.id === mate.id);
    const rec = R[policy]; rec.n++;
    if (end && end.id === mate.id && end.married) { rec.intact++; if (end.union) { rec.close += end.union.close; rec.spark += end.union.spark; rec.issues += end.union.issues.length; if (end.union.sep) rec.sep++; } }
    if (exs) rec.divorced++;
  } catch (e) { exceptions++; if (exceptions < 4) console.log("THROW", e.message, e.stack.split("\n").slice(1, 6).join(" | ")); }
}
for (const p of POLICIES) { const r = R[p]; console.log(`${p.padEnd(10)} lives ${r.n}, still married ${r.intact} (${Math.round((100 * r.intact) / Math.max(1, r.n))}%), divorced ${r.divorced}, still apart ${r.sep}, avg close ${(r.close / Math.max(1, r.intact)).toFixed(0)}, spark ${(r.spark / Math.max(1, r.intact)).toFixed(0)}, open issues ${(r.issues / Math.max(1, r.intact)).toFixed(1)}`); }
console.log(`popups ${S.popups}, kinds ${JSON.stringify(S.kinds)}`);
console.log("how it ended", JSON.stringify(Object.fromEntries(Object.entries(ENDS).filter(([k]) => k.includes("|")))));
console.log(`bad text ${S.badText}, teen unions ${S.teen}, stale unions ${S.stale}, exceptions ${exceptions}`);
if (exceptions) fails++;
if (S.badText) fails++;
if (S.teen) fails++;
if (N >= 90) {
  const att = R.attentive.intact / Math.max(1, R.attentive.n), neg = R.passive.intact / Math.max(1, R.passive.n);
  if (att - neg < 0.12) { console.log(`DOING THE WORK DOESN'T MATTER ENOUGH: attentive ${att.toFixed(2)} vs passive ${neg.toFixed(2)}`); fails++; }
  for (const p of POLICIES) { const f = R[p].intact / Math.max(1, R[p].n); if (p !== "careless" && (f < 0.04 || f > 0.985)) { console.log(`${p}: ${f.toFixed(2)} intact is not a believable spread`); fails++; } }
  for (const k of ["untalk", "unfight"]) if (!Object.keys(S.kinds).some((x) => x.startsWith(k))) { console.log("NEVER SAW", k); fails++; }
}
process.exit(fails ? 1 : 0);
