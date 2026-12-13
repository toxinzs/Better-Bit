// Grandparenting: lives that reach 45 with grown kids, played passively vs attentively.
// node --import ./scripts/register-ts.mjs scripts/sim-grandkids.mjs 120
import { createCharacter, ageUp, resolveEvent } from "./../src/engine/lifeEngine.ts";
import { createInitialWorldState } from "./../src/engine/worldState.ts";
import { nextDecisionEvent } from "./../src/engine/decisionQueue.ts";
import { newPerson, ageOf } from "./../src/engine/people.ts";
import { runPersonAction, actionsFor } from "./../src/engine/interactions.ts";
import { grandkidsOf, grandNotes, grandLine, keptApart } from "./../src/engine/grandkids.ts";
import "./../src/data/arcs/index.ts";

const N = Number(process.argv[2] ?? 120);
const bad = (t) => typeof t === "string" && /undefined|NaN|\[object|\{he\}|\{she\}|\{him\}|\{his\}|\{n\}|\$\{/.test(t);
const chk = (o, path, out) => { if (typeof o === "number" && !Number.isFinite(o)) out.push(path); else if (o && typeof o === "object") for (const k of Object.keys(o)) chk(o[k], path + "." + k, out); };
const S = { kinds: {}, bad: 0, exceptions: 0, fails: 0 };
const R = { passive: { n: 0, born: 0, bond: [], withGk: 0, hap: 0, hy: 0 }, attentive: { n: 0, born: 0, bond: [], withGk: 0, hap: 0, hy: 0 } };
const med = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)] ?? 0; };

function drive(c, w, ev, mode) {
  let g = 0;
  while (ev && g++ < 30) {
    if (typeof ev.id !== "string") { S.bad++; console.log("NO ID", JSON.stringify(ev).slice(0, 100)); break; }
    const k = ev.id.split("-")[0];
    if (k.startsWith("gk")) S.kinds[k] = (S.kinds[k] ?? 0) + 1;
    const t0 = ev.text?.(c, w); if (bad(t0)) { S.bad++; console.log("BAD TEXT:", ev.id, t0); }
    const o = (ev.choices ?? []).map((ch, idx) => ({ ch, idx })).filter((x) => !x.ch.disabled);
    if (!o.length) break;
    const good = o.filter((x) => x.ch.tone === "good");
    const pick = mode === "attentive" ? (good[0] ?? o[0]) : o[o.length - 1];
    const next = resolveEvent(c, w, ev, pick.idx);
    const t = pick.ch.resultText?.(c, w); if (bad(t)) { S.bad++; console.log("BAD RESULT:", ev.id, t); }
    if (typeof t === "string" && t.length > 0 && t.length < 25 && k.startsWith("gk")) console.log("SHORT RESULT", ev.id, t);
    ev = next;
  }
}

for (let i = 0; i < N; i++) {
  const mode = i % 2 ? "attentive" : "passive"; const rec = R[mode]; rec.n++;
  const c = createCharacter("P", "Test", i % 2 ? "female" : "male", "us"); const w = createInitialWorldState();
  c.age = 44; c.money = 200000; c.yearLog = [];
  c.job = { title: "Manager", baseTitle: "Manager", field: "Office & Admin", salary: 90000, kind: "fulltime", minAge: 18, hours: 40, rung: 0, perf: 60, rapport: 50, since: 30 };
  const m = newPerson(c, { type: "partner", age: 45 }); m.level = 70; m.married = true; c.relationships.push(m);
  for (const a of [21, 23, 25]) { const k = newPerson(c, { type: "child", age: a }); k.level = 65; k.coParent = m.id; k.married = i % 3 !== 2; k.kid = { smarts: 50, discipline: 50, resent: 0, partnered: true, home: "away", path: "work" }; c.relationships.push(k); }
  try {
    for (let y = 0; y < 45 && c.alive; y++) {
      const res = ageUp(c, w); if (!c.alive) break;
      drive(c, w, res.pendingEvent ?? nextDecisionEvent(c, w), mode);
      for (let q = 0; q < 8; q++) { const nx = nextDecisionEvent(c, w); if (!nx) break; drive(c, w, nx, mode); }
      if (mode === "attentive") {
        for (const g of grandkidsOf(c)) {
          for (const key of ["grandDay", "grandStory"]) {
            const act = actionsFor(c, g).find((x) => x.key === key);
            if (act && act.state === "available") { try { const e = runPersonAction(c, w, g.id, key); if (e) drive(c, w, e, mode); } catch (e) { S.exceptions++; console.log("THROW action", e.message); } }
          }
        }
      }
      for (const l of c.yearLog) if (bad(l)) { S.bad++; console.log("BAD LOG:", l); }
      c.notices = [];
      const b = []; chk(c, "c", b); if (b.length) throw new Error("NaN at " + b[0]);
      for (const g of grandkidsOf(c)) { const n = grandNotes(c, g); const l = grandLine(c, g); if (bad(n.join(" ")) || bad(l)) { S.bad++; console.log("BAD NOTE", n, l); } }
    }
    const gk = grandkidsOf(c);
    if (gk.length) { rec.withGk++; for (const g of gk) rec.bond.push(g.level); }
    rec.born += c.relationships.filter((r) => r.type === "grandchild").length;
  } catch (e) { S.exceptions++; if (S.exceptions < 4) console.log("THROW", e.message, (e.stack ?? "").split("\n").slice(1, 5).join(" | ")); }
}
// a child who dies leaves their children to you
{
  const c = createCharacter("P", "Test", "female", "us"); const w = createInitialWorldState();
  c.age = 68; c.money = 90000; c.yearLog = [];
  const k = newPerson(c, { type: "child", age: 40 }); k.level = 70; k.married = true; c.relationships.push(k);
  const g = newPerson(c, { type: "grandchild", age: 6 }); g.level = 55; g.coParent = k.id; c.relationships.push(g);
  k.alive = false; k.diedAge = 41;
  let seen = false;
  for (let y = 0; y < 8 && !seen; y++) { const res = ageUp(c, w); let ev = res.pendingEvent ?? nextDecisionEvent(c, w), gg = 0; while (ev && gg++ < 6) { if (String(ev.id).startsWith("gkorphan")) { seen = true; const before = g.level; resolveEvent(c, w, ev, 0); console.log(`orphan scene seen, bond ${before} -> ${g.level}`); break; } const o = (ev.choices ?? []).findIndex((x) => !x.disabled); ev = o >= 0 ? resolveEvent(c, w, ev, o) : null; } }
  if (!seen) { console.log("ORPHAN SCENE NEVER CAME"); S.fails++; }
}
for (const k of ["passive", "attentive"]) { const r = R[k]; console.log(`${k}: ${r.n} lives, ${r.withGk} with living grandchildren at the end, ${(r.born / r.n).toFixed(1)} grandchildren born per life, median bond ${med(r.bond)}`); }
console.log("scenes:", JSON.stringify(S.kinds));
console.log(`bad text ${S.bad}, exceptions ${S.exceptions}`);
if (S.exceptions || S.bad) S.fails++;
if (N >= 80) {
  for (const k of ["gkborn", "gkstay", "gklearn", "gksick", "gkday", "gkconfide"]) if (!S.kinds[k]) { console.log("NEVER SAW", k); S.fails++; }
  if (med(R.attentive.bond) <= med(R.passive.bond)) { console.log("BEING THERE DOESN'T BUILD A BOND"); S.fails++; }
}
process.exit(S.fails ? 1 : 0);
