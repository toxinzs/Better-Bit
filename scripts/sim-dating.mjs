// Dating: single adults live twenty years, meeting people every way there is and going on every kind of date.
// node --import ./scripts/register-ts.mjs scripts/sim-dating.mjs 150
import { createCharacter, ageUp, resolveEvent, runPersonAction } from "./../src/engine/lifeEngine.ts";
import { createInitialWorldState } from "./../src/engine/worldState.ts";
import { nextDecisionEvent } from "./../src/engine/decisionQueue.ts";
import { newPerson } from "./../src/engine/people.ts";
import { makeProspect, approachProspect, blindDateEvent, setUpByFriend, friendsToIntroduce, meetSomeoneEvent, courting, isCourting } from "./../src/engine/dating.ts";
import "./../src/data/arcs/index.ts";

const N = Number(process.argv[2] ?? 120);
let exceptions = 0, fails = 0;
const chk = (o, path, out) => { if (typeof o === "number" && !Number.isFinite(o)) out.push(path); else if (o && typeof o === "object") for (const k of Object.keys(o)) chk(o[k], path + "." + k, out); };
const bad = (t) => typeof t === "string" && (/undefined|NaN|\[object|\{he\}|\{she\}|\{him\}|\{his\}|\{He\}|\{They\}/.test(t));
const T = { lives: 0, started: 0, dates: 0, official: 0, ended: 0, engaged: 0, askedExcl: 0, popups: 0, badText: 0, paths: {}, arcs: {} };

function drive(c, w, ev) {
  let g = 0;
  while (ev && g++ < 30) {
    T.popups++;
    if (bad(ev.text?.(c))) { T.badText++; if (T.badText < 4) console.log("BAD TEXT:", ev.text(c)); }
    const o = (ev.choices ?? []).map((ch, idx) => ({ ch, idx })).filter((x) => !x.ch.disabled);
    if (!o.length) break;
    const pick = o[Math.floor(Math.random() * o.length)];
    T.paths[ev.id.replace(/\d+$/, "").slice(0, 14) + ":" + pick.ch.label.slice(0, 22)] = 1;
    let next;
    try { next = resolveEvent(c, w, ev, pick.idx); } catch (e) { throw e; }
    const txt = pick.ch.resultText?.(c);
    if (bad(txt)) { T.badText++; if (T.badText < 4) console.log("BAD RESULT:", txt); }
    ev = next;
  }
}

for (let i = 0; i < N; i++) {
  const c = createCharacter("P", "Test", i % 2 ? "female" : "male", i % 3 ? "us" : "uk");
  const w = createInitialWorldState();
  c.age = 18 + (i % 9); c.money = 40000; c.yearLog = [];
  c.relationships = c.relationships.filter((r) => r.type !== "partner");
  // some friends, a coworker, a classmate to ask out
  for (const [type, age] of [["friend", c.age], ["friend", c.age + 2], ["coworker", c.age + 1], ["classmate", c.age]]) { const r = newPerson(c, { type, age }); r.level = 60; c.relationships.push(r); }
  T.lives++;
  try {
    let stopAt = null;
    for (let y = 0; y < 22 && c.alive; y++) {
      const ev0 = [];
      const before = courting(c).length;
      if (!c.relationships.some((r) => r.type === "partner" && r.alive)) {
        const k = Math.floor(Math.random() * 6);
        if (k === 0) ev0.push(approachProspect(c, makeProspect(c)));
        if (k === 1) ev0.push(blindDateEvent(c));
        if (k === 2) { const f = friendsToIntroduce(c)[0]; if (f) ev0.push(setUpByFriend(c, f)); }
        if (k === 3) ev0.push(meetSomeoneEvent(c, "chance", "At a party,"));
        if (k === 4) { const t = c.relationships.find((r) => ["friend", "coworker", "classmate"].includes(r.type) && r.alive && !r.courtship); if (t) runPersonAction(c, w, t.id, "askOut"); }
        for (const e of ev0) if (e) drive(c, w, e);
        T.started += Math.max(0, courting(c).length - before);
        // go on dates with who you're seeing; ask to be exclusive when it opens
        for (const r of courting(c)) {
          for (let d = 0; d < 3; d++) {
            const ev = runPersonAction(c, w, r.id, "goOut");
            if (ev) { drive(c, w, ev); T.dates++; }
          }
          const ex = runPersonAction(c, w, r.id, "askExclusive");
          if (c.yearLog.some((l) => /exclusive/i.test(l))) T.askedExcl++;
          if (Math.random() < 0.06 && r.courtship) runPersonAction(c, w, r.id, "endCourt");
        }
      } else {
        const p = c.relationships.find((r) => r.type === "partner" && r.alive);
        p.level = Math.max(p.level, 70);
        if (Math.random() < 0.3) { const ev = runPersonAction(c, w, p.id, "propose"); if (ev) { drive(c, w, ev); T.proposals = (T.proposals ?? 0) + 1; } }
      }
      if (c.relationships.some((r) => r.type === "partner" && r.alive)) T.official++;
      const res = ageUp(c, w); if (!c.alive) break;
      drive(c, w, res.pendingEvent ?? nextDecisionEvent(c, w));
      for (const l of c.yearLog) if (bad(l)) { T.badText++; if (T.badText < 4) console.log("BAD LOG:", l); }
      c.notices = [];
      const b = []; chk(c, "c", b); if (b.length) throw new Error("NaN at " + b[0]);
      if (c.relationships.some((r) => r.type === "partner" && (r.engaged || r.married))) { if (stopAt === null) { T.engaged++; stopAt = y + 8; } }
      if (stopAt !== null && y >= stopAt) break;
    }
    if (c.relationships.some((r) => r.type === "partner" && r.married)) T.married = (T.married ?? 0) + 1;
    for (const a of c.arcs ?? []) T.arcs[a.key] = (T.arcs[a.key] ?? 0) + 1;
    T.ended += c.relationships.filter((r) => r.type === "ex" || r.type === "friend" && r.history?.some?.((h) => /fizzled|wasn't working|stopped replying/.test(h.text ?? ""))).length;
  } catch (e) { exceptions++; if (exceptions < 4) console.log("THROW", e.message, (e.stack.split("\n")[1] ?? "").trim()); }
}
console.log(`lives ${T.lives}, exceptions ${exceptions}, courtships started ${T.started}, dates ${T.dates}, life-years as partner ${T.official}, lives that got engaged/married ${T.engaged}, popups ${T.popups}, married ${T.married ?? 0}, proposals by action ${T.proposals ?? 0}, bad text ${T.badText}`);
console.log("date-scene paths seen:", Object.keys(T.paths).length, "| arcs:", JSON.stringify(T.arcs));
if (exceptions) fails++;
if (T.badText) fails++;
if (T.started < N) { console.log("TOO FEW COURTSHIPS"); fails++; }
if (T.dates < N) { console.log("TOO FEW DATES"); fails++; }
if ((T.proposals ?? 0) < 5) { console.log("PROPOSE ACTION NEVER RAN"); fails++; }
process.exit(fails ? 1 : 0);
