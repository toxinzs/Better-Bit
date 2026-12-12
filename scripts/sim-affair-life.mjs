// Living an affair: once a fling becomes an ongoing affair it has a status and its own actions
// (meet in secret, sneak a date, message, cover tracks, where is this going, end it), heat and risk, close calls,
// the partner asking, and being exposed by the other person.
// node --import ./scripts/register-ts.mjs scripts/sim-affair-life.mjs 150
import { createCharacter, ageUp, resolveEvent, runPersonAction, actionsFor } from "./../src/engine/lifeEngine.ts";
import { createInitialWorldState } from "./../src/engine/worldState.ts";
import { nextDecisionEvent } from "./../src/engine/decisionQueue.ts";
import { newPerson } from "./../src/engine/people.ts";
import { startAffair, activeAffair, heatOf, riskOf } from "./../src/engine/affair.ts";
import "./../src/data/arcs/index.ts";

const N = Number(process.argv[2] ?? 150);
let exceptions = 0, fails = 0;
const chk = (o, path, out) => { if (typeof o === "number" && !Number.isFinite(o)) out.push(path); else if (o && typeof o === "object") for (const k of Object.keys(o)) chk(o[k], path + "." + k, out); };
const bad = (t) => typeof t === "string" && /undefined|NaN|\[object|\{he\}|\{she\}|\{him\}|\{his\}|\{He\}|\{They\}|\$\{/.test(t);
const T = { lives: 0, acts: {}, popups: 0, badText: 0, closeCalls: 0, asked: 0, found: 0, exposedByThem: 0, promised: 0, loved: 0, paused: 0, ended: 0, preg: 0, locked: 0, makeMoveWhileActive: 0, notActiveOffered: 0, teen: 0 };

function drive(c, w, ev) {
  let g = 0;
  while (ev && g++ < 30) {
    T.popups++;
    const t0 = ev.text?.(c); if (bad(t0)) { T.badText++; console.log("BAD TEXT:", t0); }
    if (/^afclose/.test(ev.id)) T.closeCalls++;
    if (/^afask/.test(ev.id)) T.asked++;
    if (/^afcaught/.test(ev.id)) T.found++;
    const o = (ev.choices ?? []).map((ch, idx) => ({ ch, idx })).filter((x) => !x.ch.disabled);
    if (!o.length) break;
    const pick = o[Math.floor(Math.random() * o.length)];
    const next = resolveEvent(c, w, ev, pick.idx);
    const t = pick.ch.resultText?.(c, w); if (bad(t)) { T.badText++; console.log("BAD RESULT:", t); }
    ev = next;
  }
}

// only offered while an affair is active; a teen / single person never sees it
{
  const c = createCharacter("P", "T", "female", "us"); c.age = 30;
  const r = newPerson(c, { type: "friend", age: 30 }); r.level = 70; c.relationships.push(r);
  const keys = ["meetSecret", "sneakDate", "textThem", "coverTracks", "affairTalk", "endAffair"];
  for (const a of actionsFor(c, r)) if (keys.includes(a.key) && a.state !== "n/a" && a.state !== undefined && !/n\/a/.test(String(a.reason ?? ""))) { T.notActiveOffered++; }
}

for (let i = 0; i < N; i++) {
  const c = createCharacter("P", "Test", i % 2 ? "female" : "male", "us");
  const w = createInitialWorldState();
  c.age = 22 + (i % 14); c.money = 60000; c.yearLog = []; c.educationStage = "graduated";
  c.job = { title: "Clerk", salary: 40000, kind: "fulltime", years: 2, company: { name: "Acme" }, perf: 60, rapport: 55 };
  c.relationships = c.relationships.filter((r) => r.type !== "partner");
  const mate = newPerson(c, { type: "partner", age: c.age + 1 }); mate.level = 70; mate.married = i % 2 === 0; c.relationships.push(mate);
  const kind = ["friend", "coworker", "friend", "boss"][i % 4];
  const other = kind === "boss" ? newPerson(c, { type: "coworker", age: c.age + 8, fields: { boss: true, job: "Manager" } }) : newPerson(c, { type: kind, age: c.age });
  other.level = 70; c.relationships.push(other);
  startAffair(c, other);
  T.lives++;
  try {
    if (!activeAffair(c, other)) throw new Error("not active after start");
    for (let y = 0; y < 10 && c.alive; y++) {
      const m = c.relationships.find((r) => r.type === "partner" && r.alive);
      if (!m || !activeAffair(c, other)) break;
      const acts = actionsFor(c, other);
      const open = acts.filter((a) => ["meetSecret", "sneakDate", "textThem", "coverTracks", "affairTalk", "endAffair"].includes(a.key));
      if (!open.length) throw new Error("no affair actions on an active affair");
      if (acts.find((a) => a.key === "makeMove" && a.state === "available")) T.makeMoveWhileActive++;
      for (const a of open) {
        if (a.state === "locked") T.locked++;
        if (a.state !== "available") continue;
        if (a.key === "endAffair" && Math.random() > 0.15) continue;
        if (Math.random() > 0.55) continue;
        const had = !!c.pregnancy;
        const ev = runPersonAction(c, w, other.id, a.key);
        T.acts[a.key] = (T.acts[a.key] ?? 0) + 1;
        drive(c, w, ev);
        if (c.pregnancy && !had) T.preg++;
        if (!activeAffair(c, other)) break;
      }
      if (other.affair?.promised) T.promised++;
      if (other.affair?.loved) T.loved++;
      if (other.affair?.paused) T.paused++;
      if (!activeAffair(c, other)) { T.ended++; if (other.affair?.known) T.exposedByThem++; }
      const h = heatOf(other), k = riskOf(other); if (!(h >= 0 && h <= 100 && k >= 0 && k <= 100)) throw new Error(`heat/risk out of range ${h}/${k}`);
      const res = ageUp(c, w); if (!c.alive) break;
      drive(c, w, res.pendingEvent ?? nextDecisionEvent(c, w));
      for (let q = 0; q < 4; q++) { const nx = nextDecisionEvent(c, w); if (!nx) break; drive(c, w, nx); }
      for (const l of c.yearLog) if (bad(l)) { T.badText++; console.log("BAD LOG:", l); }
      c.notices = [];
      const b = []; chk(c, "c", b); if (b.length) throw new Error("NaN at " + b[0]);
    }
  } catch (e) { exceptions++; if (exceptions < 4) console.log("THROW", e.message, e.stack.split("\n").slice(1, 6).join(" | ")); }
}
console.log(`lives ${T.lives}, exceptions ${exceptions}, actions ${JSON.stringify(T.acts)}, close calls ${T.closeCalls}, partner asked ${T.asked}, found out ${T.found}, ended ${T.ended} (known ${T.exposedByThem}), promised ${T.promised}, loved ${T.loved}, paused ${T.paused}, pregnancies ${T.preg}, popups ${T.popups}, bad text ${T.badText}`);
if (exceptions) fails++;
if (T.badText) fails++;
if (T.makeMoveWhileActive) { console.log("MAKE A MOVE STILL OFFERED"); fails++; }
if (T.notActiveOffered) { console.log("AFFAIR ACTIONS OFFERED WITHOUT AN AFFAIR"); fails++; }
if (N >= 100) {
  for (const k of ["meetSecret", "sneakDate", "textThem", "coverTracks", "affairTalk"]) if (!T.acts[k]) { console.log("NEVER RAN", k); fails++; }
  if (!T.closeCalls) { console.log("NO CLOSE CALLS"); fails++; }
  if (!T.asked) { console.log("PARTNER NEVER ASKED"); fails++; }
  if (!T.found) { console.log("NEVER FOUND OUT"); fails++; }
}
process.exit(fails ? 1 : 0);
