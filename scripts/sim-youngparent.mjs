// Being a parent at 18-24: family reaction, the first-year choices, the squeeze on money/school/work, other people's
// comments, and being born to young parents. node --import ./scripts/register-ts.mjs scripts/sim-youngparent.mjs 150
import { createCharacter, ageUp, resolveEvent } from "./../src/engine/lifeEngine.ts";
import { createInitialWorldState } from "./../src/engine/worldState.ts";
import { nextDecisionEvent } from "./../src/engine/decisionQueue.ts";
import { newPerson } from "./../src/engine/people.ts";
import { isYoungParent } from "./../src/engine/youngParent.ts";
import "./../src/data/arcs/index.ts";

const N = Number(process.argv[2] ?? 150);
let exceptions = 0, fails = 0;
const chk = (o, path, out) => { if (typeof o === "number" && !Number.isFinite(o)) out.push(path); else if (o && typeof o === "object") for (const k of Object.keys(o)) chk(o[k], path + "." + k, out); };
const bad = (t) => typeof t === "string" && /undefined|NaN|\[object|\{he\}|\{she\}|\{him\}|\{his\}|\{He\}|\{They\}|\$\{/.test(t);
const T = { lives: 0, parents: 0, react: { supportive: 0, quiet: 0, furious: 0, none: 0 }, support: { family: 0, partner: 0, alone: 0 }, home: 0, family: 0, cross: 0, judge: 0, left: 0, pushed: 0, costYears: 0, helpHit: 0, badText: 0, popups: 0, under18: 0 };

function drive(c, w, ev) {
  let g = 0;
  while (ev && g++ < 20) {
    T.popups++;
    if (bad(ev.text?.(c))) { T.badText++; console.log("BAD TEXT:", ev.text(c)); }
    if (/^ypfam/.test(ev.id)) T.family++;
    if (/^ypcross/.test(ev.id)) T.cross++;
    if (/^ypjudge/.test(ev.id)) T.judge++;
    const o = (ev.choices ?? []).map((ch, idx) => ({ ch, idx })).filter((x) => !x.ch.disabled);
    if (!o.length) break;
    const pick = o[Math.floor(Math.random() * o.length)];
    const next = resolveEvent(c, w, ev, pick.idx);
    const txt = pick.ch.resultText?.(c, w);
    if (bad(txt)) { T.badText++; console.log("BAD RESULT:", txt); }
    ev = next;
  }
}

// born to young parents: how often, and what changes
{
  let n = 0, young = 0, ages = [];
  for (let i = 0; i < 2000; i++) {
    const c = createCharacter("P", "T", i % 2 ? "female" : "male", "us"); n++;
    if (c.flags.includes("young-parents")) { young++; ages.push(c.relationships.find((r) => r.type === "mother").bornOffset); }
  }
  const mums = new Set(); 
  console.log(`born to young parents: ${young}/${n} (${(100 * young / n).toFixed(1)}%)`);
  if (young < 40 || young > 220) { console.log("YOUNG-PARENT RATE OFF"); fails++; }
}

for (let i = 0; i < N; i++) {
  const c = createCharacter("P", "Test", i % 2 ? "female" : "male", "us");
  const w = createInitialWorldState();
  c.age = 18 + (i % 6); c.money = 3000 + (i % 5) * 4000; c.yearLog = [];
  c.educationStage = i % 3 === 0 ? "college" : i % 3 === 1 ? "graduated" : "high";
  if (c.educationStage === "high" && c.age > 19) c.educationStage = "graduated";
  if (i % 3 === 1) c.job = { title: "Clerk", salary: 28000, kind: "fulltime", years: 1, company: { name: "Acme" }, perf: 60, rapport: 55 };
  c.relationships = c.relationships.filter((r) => r.type !== "partner");
  if (i % 2 === 0) { const m = newPerson(c, { type: "partner", age: c.age + 1 }); m.level = 70; c.relationships.push(m); }
  const mate = c.relationships.find((r) => r.type === "partner");
  // a pregnancy being kept: carried by you or the partner when there's one
  c.pregnancy = { carrier: c.gender === "female" ? "player" : mate ? "partner" : "player", carrierId: mate?.id, otherParentId: mate?.id, conceivedAge: c.age, plan: "keep" };
  if (c.pregnancy.carrier === "player" && c.gender !== "female") c.bio = "female";
  T.lives++;
  try {
    let seenParent = false, startMoney = c.money;
    for (let y = 0; y < 8 && c.alive; y++) {
      const res = ageUp(c, w); if (!c.alive) break;
      if (c.age < 23 && c.youngParent && i % 3 !== 1) c.educationStage = i % 3 === 0 ? "college" : "high"; // keep them enrolled for the check
      drive(c, w, res.pendingEvent ?? nextDecisionEvent(c, w));
      for (let k = 0; k < 4; k++) { const d = nextDecisionEvent(c, w); if (!d) break; drive(c, w, d); }
      for (const l of c.yearLog) if (bad(l)) { T.badText++; console.log("BAD LOG:", l); }
      c.notices = [];
      if (c.age < 18 && c.youngParent) T.under18++;
      if (isYoungParent(c) && c.youngParent && c.youngParent.since !== undefined) seenParent = true;
      if (c.yearLog.some((l) => /young parent is expensive/.test(l))) T.costYears++;
      const b = []; chk(c, "c", b); if (b.length) throw new Error("NaN at " + b[0]);
    }
    if (c.youngParent) { T.parents++; T.react[c.youngParent.reaction]++; T.support[c.youngParent.support]++; if (c.youngParent.home) T.home++; }
    if ((c.flags ?? []).includes("yp-left-school")) T.left++;
    if ((c.flags ?? []).includes("yp-pushed-on")) T.pushed++;
  } catch (e) { exceptions++; if (exceptions < 4) console.log("THROW", e.message, e.stack.split("\n").slice(1, 5).join(" | ")); }
}
console.log(`lives ${T.lives}, became young parents ${T.parents}, family reactions ${JSON.stringify(T.react)}, support ${JSON.stringify(T.support)}, moved home ${T.home}`);
console.log(`family scenes ${T.family}, crossroads ${T.cross} (left school/college ${T.left}, pushed on ${T.pushed}), judgment scenes ${T.judge}, costly years ${T.costYears}, popups ${T.popups}, bad text ${T.badText}, under-18 leaks ${T.under18}`);
if (exceptions) fails++;
if (T.badText) fails++;
if (T.under18) fails++;
if (T.parents < N * 0.5) { console.log("TOO FEW YOUNG PARENTS"); fails++; }
if (T.family < 10 || T.cross < 10) { console.log("SCENES NEVER FIRE"); fails++; }
if (N >= 100 && (T.react.supportive < 3 || T.react.furious < 3)) { console.log("REACTIONS DON'T VARY"); fails++; }
process.exit(fails ? 1 : 0);
