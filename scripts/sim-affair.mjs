// Being unfaithful, and being cheated on: making a move while partnered (friends, coworkers, bosses, professors),
// the secret, being found out or confessing, how the partner reacts, work/school fallout, and a partner who strays.
// node --import ./scripts/register-ts.mjs scripts/sim-affair.mjs 150
import { createCharacter, ageUp, resolveEvent, runPersonAction, actionsFor } from "./../src/engine/lifeEngine.ts";
import { createInitialWorldState } from "./../src/engine/worldState.ts";
import { nextDecisionEvent } from "./../src/engine/decisionQueue.ts";
import { newPerson } from "./../src/engine/people.ts";
import { canMakeMove, moveChance } from "./../src/engine/casual.ts";
import "./../src/data/arcs/index.ts";

const N = Number(process.argv[2] ?? 150);
let exceptions = 0, fails = 0;
const chk = (o, path, out) => { if (typeof o === "number" && !Number.isFinite(o)) out.push(path); else if (o && typeof o === "object") for (const k of Object.keys(o)) chk(o[k], path + "." + k, out); };
const bad = (t) => typeof t === "string" && /undefined|NaN|\[object|\{he\}|\{she\}|\{him\}|\{his\}|\{He\}|\{They\}|\$\{/.test(t);
const T = { lives: 0, tried: 0, yes: 0, no: 0, byKind: {}, found: 0, confessed: 0, stayed: 0, probation: 0, left: 0, strayed: 0, strayFound: 0, fired: 0, profGone: 0, pressure: 0, badText: 0, popups: 0, teenLeak: 0, preg: 0 };
const kinds = ["friend", "coworker", "boss", "professor", "classmate"];

function drive(c, w, ev, tag, pickFn) {
  let g = 0;
  while (ev && g++ < 30) {
    T.popups++;
    const txt0 = ev.text?.(c);
    if (bad(txt0)) { T.badText++; console.log("BAD TEXT:", txt0); }
    if (/^afcaught/.test(ev.id)) T.found++;
    const o = (ev.choices ?? []).map((ch, idx) => ({ ch, idx })).filter((x) => !x.ch.disabled);
    if (!o.length) break;
    const pick = pickFn ? pickFn(o, ev) : o[Math.floor(Math.random() * o.length)];
    const next = resolveEvent(c, w, ev, pick.idx);
    const txt = pick.ch.resultText?.(c, w);
    if (bad(txt)) { T.badText++; console.log("BAD RESULT:", txt); }
    if (/afcaught/.test(ev.id) && txt) { if (/clock on it/.test(txt)) T.probation++; else if (/not leaving|still together/.test(txt)) T.stayed++; else if (/divorced|are over|ended/.test(txt)) T.left++; }
    ev = next;
  }
}

// teen safety: a 17-year-old can never make a move, whoever they're with
{
  const c = createCharacter("P", "T", "female", "us"); c.age = 17;
  const r = newPerson(c, { type: "friend", age: 17 }); r.level = 80; c.relationships.push(r);
  const p = newPerson(c, { type: "teacher", age: 40, name: "Dr. Quill" }); c.relationships.push(p); c.educationStage = "high";
  for (const x of [r, p]) { const why = canMakeMove(c, x); if (why !== "n/a") { T.teenLeak++; console.log("TEEN LEAK", x.type, why); } }
  const adult = createCharacter("P", "T", "female", "us"); adult.age = 19; adult.educationStage = "high";
  const q = newPerson(adult, { type: "teacher", age: 40, name: "Mr. Hale" }); adult.relationships.push(q);
  if (canMakeMove(adult, q) !== "n/a") { T.teenLeak++; console.log("SCHOOL TEACHER ALLOWED"); }
  const minor = newPerson(adult, { type: "friend", age: 16 }); adult.relationships.push(minor);
  if (canMakeMove(adult, minor) !== "n/a") { T.teenLeak++; console.log("MINOR ALLOWED"); }
}

// fallout, checked directly: a boss and a professor, found out
{
  const { discoveryEvent } = await import("./../src/engine/affair.ts");
  let fired = 0, scandal = 0, profGone = 0;
  for (let k = 0; k < 120; k++) {
    const c = createCharacter("P", "T", "female", "us"); const w = createInitialWorldState();
    c.age = 24; c.educationStage = "college"; c.gpa = 3.4;
    c.job = { title: "Clerk", salary: 40000, kind: "fulltime", years: 2, company: { name: "Acme" }, perf: 60, rapport: 60 };
    const mate = newPerson(c, { type: "partner", age: 25 }); mate.level = 70; c.relationships.push(mate);
    const boss = newPerson(c, { type: "coworker", age: 35, fields: { boss: true, job: "Manager" } }); boss.affair = { since: 24, last: 24, times: 2, ongoing: false }; c.relationships.push(boss);
    const prof = newPerson(c, { type: "teacher", age: 45, name: "Dr. Vale" }); prof.affair = { since: 24, last: 24, times: 1 }; c.relationships.push(prof);
    const rap0 = c.job.rapport;
    for (const o of [boss, prof]) {
      const ev = discoveryEvent(c, mate, o, "caught");
      resolveEvent(c, w, ev, 0);
      if (bad(ev.choices[0].resultText?.(c, w))) { T.badText++; }
    }
    if (!c.job) fired++; else if (c.job.rapport < rap0) scandal++;
    if (!c.relationships.includes(prof) && c.gpa < 3.4) profGone++;
    if (!mate.type) throw new Error("mate");
  }
  console.log(`fallout check: boss scandal ${scandal}, fired ${fired}, professor removed + marks hit ${profGone} (of 120)`);
  if (scandal + fired < 100 || profGone < 120) { console.log("FALLOUT MISSING"); fails++; }
}

for (let i = 0; i < N; i++) {
  const c = createCharacter("P", "Test", i % 2 ? "female" : "male", "us");
  const w = createInitialWorldState();
  c.age = 20 + (i % 12); c.money = 40000; c.yearLog = []; c.educationStage = i % 3 === 0 ? "college" : "graduated"; if (i % 3 !== 0) c.job = { title: "Clerk", salary: 40000, kind: "fulltime", years: 2, company: { name: "Acme" }, perf: 60, rapport: 55 };
  c.stats.looks = 40 + (i * 7) % 55;
  c.relationships = c.relationships.filter((r) => r.type !== "partner");
  const mate = newPerson(c, { type: "partner", age: c.age + 1 }); mate.level = 70; mate.married = i % 2 === 0; c.relationships.push(mate);
  const people = [];
  const mk = (kind) => {
    if (kind === "boss") return newPerson(c, { type: "coworker", age: c.age + 8, fields: { boss: true, job: "Manager" } });
    if (kind === "professor") return newPerson(c, { type: "teacher", age: 44, name: "Dr. Vale" });
    return newPerson(c, { type: kind, age: c.age + (people.length % 3) - 1 });
  };
  for (const k of kinds) { const r = mk(k); r.level = 55 + people.length * 5; c.relationships.push(r); people.push(r); T.byKind[k] = T.byKind[k] ?? { tried: 0, yes: 0 }; r._k = k; }
  T.lives++;
  try {
    for (let y = 0; y < 14 && c.alive; y++) {
      const m = c.relationships.find((r) => r.type === "partner" && r.alive);
      if (m) {
        for (const r of people) {
          if (!r.alive || r.type === "partner" || r.type === "ex" || !c.relationships.includes(r)) continue;
          if (Math.random() > 0.5) continue;
          const ev = runPersonAction(c, w, r.id, "makeMove");
          if (!ev) continue;
          T.tried++; T.byKind[r._k].tried++;
          const before = (r.intimate ?? 0); const hadPreg = !!c.pregnancy;
          drive(c, w, ev, "move");
          if ((r.intimate ?? 0) > before) { T.yes++; T.byKind[r._k].yes++; } else T.no++;
          if (c.pregnancy && !hadPreg) T.preg++;
        }
        // sometimes confess
        const conf = actionsFor(c, m).find((a) => a.key === "confess" && a.state === "available");
        if (conf && Math.random() < 0.3) { const ev = runPersonAction(c, w, m.id, "confess"); if (ev) { T.confessed++; drive(c, w, ev, "confess"); } }
      }
      const res = ageUp(c, w); if (!c.alive) break;
      drive(c, w, res.pendingEvent ?? nextDecisionEvent(c, w), "year");
      for (const l of c.yearLog) if (bad(l)) { T.badText++; console.log("BAD LOG:", l); }
      c.notices = [];
      const b = []; chk(c, "c", b); if (b.length) throw new Error("NaN at " + b[0]);
    }
    const mm = c.relationships.find((r) => r.strayed); if (mm) T.strayed++;
    if (c.firedAge !== undefined) T.fired++;
    if (!c.relationships.includes(people.find((p) => p._k === "professor")) && c.educationStage === "college") T.profGone++;
  } catch (e) { exceptions++; if (exceptions < 4) console.log("THROW", e.message, e.stack.split("\n").slice(1,6).join(" | ")); }
}
console.log(`lives ${T.lives}, exceptions ${exceptions}, moves tried ${T.tried} (yes ${T.yes}, no ${T.no}), by kind ${JSON.stringify(T.byKind)}`);
console.log(`discovery scenes ${T.found} (stayed ${T.stayed}, probation ${T.probation}, left ${T.left}), confessions ${T.confessed}, partner strayed ${T.strayed}, fired ${T.fired}, professor removed ${T.profGone}, pregnancies ${T.preg}, popups ${T.popups}, bad text ${T.badText}, teen leaks ${T.teenLeak}`);
if (exceptions) fails++;
if (T.badText) fails++;
if (T.teenLeak) fails++;
if (T.yes < 20 || T.no < 20) { console.log("MOVES NEVER VARY"); fails++; }
if (T.found < 10) { console.log("NOBODY EVER FOUND OUT"); fails++; }
if (T.stayed + T.probation + T.left < 8) { console.log("NO REACTIONS"); fails++; }
process.exit(fails ? 1 : 0);
