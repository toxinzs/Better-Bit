// Making a move on someone who isn't your partner: friends, coworkers, people you're seeing. Attraction, the night,
// the morning after, a pregnancy that isn't a couple's, and the years after.
// node --import ./scripts/register-ts.mjs scripts/sim-casual.mjs 150
import { createCharacter, ageUp, resolveEvent, runPersonAction } from "./../src/engine/lifeEngine.ts";
import { createInitialWorldState } from "./../src/engine/worldState.ts";
import { nextDecisionEvent } from "./../src/engine/decisionQueue.ts";
import { newPerson } from "./../src/engine/people.ts";
import { startCourtship } from "./../src/engine/dating.ts";
import { attraction, seesYou } from "./../src/engine/attraction.ts";
import { moveChance } from "./../src/engine/casual.ts";
import "./../src/data/arcs/index.ts";

const N = Number(process.argv[2] ?? 150);
let exceptions = 0, fails = 0;
const chk = (o, path, out) => { if (typeof o === "number" && !Number.isFinite(o)) out.push(path); else if (o && typeof o === "object") for (const k of Object.keys(o)) chk(o[k], path + "." + k, out); };
const bad = (t) => typeof t === "string" && /undefined|NaN|\[object|\{he\}|\{she\}|\{him\}|\{his\}|\{He\}|\{They\}/.test(t);
const T = { lives: 0, tried: 0, yes: 0, no: 0, pregnant: 0, babies: 0, casual: 0, couples: 0, coparent: {}, secret: 0, found: 0, badText: 0, popups: 0 };

function drive(c, w, ev, tag) {
  let g = 0;
  while (ev && g++ < 30) {
    T.popups++;
    if (bad(ev.text?.(c))) { T.badText++; console.log("BAD TEXT:", ev.text(c)); }
    if (/cpreg|tell|whatnow/.test(ev.id)) T[tag + "_" + ev.id.replace(/-.*/, "")] = (T[tag + "_" + ev.id.replace(/-.*/, "")] ?? 0) + 1;
    const o = (ev.choices ?? []).map((ch, idx) => ({ ch, idx })).filter((x) => !x.ch.disabled);
    if (!o.length) break;
    const pick = o[Math.floor(Math.random() * o.length)];
    const next = resolveEvent(c, w, ev, pick.idx);
    const txt = pick.ch.resultText?.(c);
    if (bad(txt)) { T.badText++; console.log("BAD RESULT:", txt); }
    ev = next;
  }
}

// does attraction track what you bring? (looks 25 vs 85, same people)
{
  const lo = [], hi = [];
  for (let i = 0; i < 300; i++) {
    const c = createCharacter("P", "T", i % 2 ? "female" : "male", "us"); c.age = 26;
    const r = newPerson(c, { type: "friend", age: 26 }); r.level = 60;
    c.stats.looks = 25; lo.push(attraction(c, r));
    c.stats.looks = 85; hi.push(attraction(c, r));
  }
  const m = (a) => Math.round(a.reduce((x, y) => x + y, 0) / a.length);
  console.log(`attraction by looks: 25 -> ${m(lo)}, 85 -> ${m(hi)}; ${seesYou(m(lo))} vs ${seesYou(m(hi))}`);
  if (m(hi) - m(lo) < 8) { console.log("LOOKS BARELY MATTER"); fails++; }
}

for (let i = 0; i < N; i++) {
  const c = createCharacter("P", "Test", i % 2 ? "female" : "male", "us");
  const w = createInitialWorldState();
  c.age = 22 + (i % 10); c.money = 30000; c.yearLog = [];
  c.stats.looks = 30 + (i * 7) % 60;
  c.relationships = c.relationships.filter((r) => r.type !== "partner");
  const people = [];
  for (const type of ["friend", "friend", "friend", "coworker"]) { const r = newPerson(c, { type, age: c.age + (people.length % 3) - 1 }); r.level = 55 + people.length * 8; c.relationships.push(r); people.push(r); }
  const sees = newPerson(c, { type: "friend", age: c.age }); sees.level = 65; c.relationships.push(sees); startCourtship(c, sees, "out"); sees.courtship.dates = 2; sees.courtship.spark = 62; people.push(sees);
  T.lives++;
  try {
    for (let y = 0; y < 14 && c.alive; y++) {
      if (!c.relationships.some((r) => r.type === "partner" && r.alive)) {
        for (const r of people) {
          if (!r.alive || r.type === "partner") continue;
          const ev = runPersonAction(c, w, r.id, "makeMove");
          if (!ev) continue;
          T.tried++;
          const before = (r.intimate ?? 0);
          const hadPreg = !!c.pregnancy;
          drive(c, w, ev, "move");
          if ((r.intimate ?? 0) > before) T.yes++; else T.no++;
          if (c.pregnancy && !hadPreg) { T.pregnant++; if (r.unaware) T.secret++; }
          if (r.casual) T.casual = 1 + T.casual;
        }
      }
      const res = ageUp(c, w); if (!c.alive) break;
      drive(c, w, res.pendingEvent ?? nextDecisionEvent(c, w), "year");
      for (const l of c.yearLog) if (bad(l)) { T.badText++; console.log("BAD LOG:", l); }
      c.notices = [];
      const b = []; chk(c, "c", b); if (b.length) throw new Error("NaN at " + b[0]);
    }
    for (const r of c.relationships) {
      if (r.type === "partner" && (r.intimate ?? 0) >= 0 && people.includes(r)) T.couples++;
      if (r.coParenting) T.coparent[r.coParenting.mode] = (T.coparent[r.coParenting.mode] ?? 0) + 1;
    }
    T.babies += c.relationships.filter((r) => r.type === "child" && r.coParent && people.some((p) => p.id === r.coParent)).length;
  } catch (e) { exceptions++; if (exceptions < 4) console.log("THROW", e.message, (e.stack.split("\n")[1] ?? "").trim()); }
}
console.log(`lives ${T.lives}, exceptions ${exceptions}, moves tried ${T.tried} (yes ${T.yes}, no ${T.no}), pregnancies ${T.pregnant} (kept secret ${T.secret}), babies with a non-partner parent ${T.babies}, became couples ${T.couples}, casual flags ${T.casual}, popups ${T.popups}, bad text ${T.badText}`);
console.log("co-parenting modes:", JSON.stringify(T.coparent), "| pregnancy scenes:", JSON.stringify(Object.fromEntries(Object.entries(T).filter(([k]) => /_cpreg|_tell|_whatnow/.test(k)))));
if (exceptions) fails++;
if (T.badText) fails++;
if (T.yes < 20 || T.no < 20) { console.log("MOVES NEVER VARY"); fails++; }
if (T.pregnant < 3) { console.log("NO PREGNANCIES EVER"); fails++; }
process.exit(fails ? 1 : 0);
