// Interactions overhaul: every tailored scene x persona, every new action, and whole lives that talk to people.
// node --import ./scripts/register-ts.mjs scripts/sim-talk.mjs 200
import { createCharacter, ageUp, resolveEvent } from "./../src/engine/lifeEngine.ts";
import { createInitialWorldState } from "./../src/engine/worldState.ts";
import { nextDecisionEvent } from "./../src/engine/decisionQueue.ts";
import { newPerson } from "./../src/engine/people.ts";
import { actionsFor, runPersonAction } from "./../src/engine/interactions.ts";
import { TAILORED_SCENES } from "./../src/data/conversations/tailored.ts";
import { buildTalkEvent, pickScene } from "./../src/engine/conversations.ts";
import { tell } from "./../src/engine/personMemory.ts";
import { situationOf } from "./../src/engine/situation.ts";
import { fitOf } from "./../src/engine/styles.ts";
import { knows } from "./../src/engine/knowing.ts";
import "./../src/data/arcs/index.ts";

const REGIONS = ["us","uk","nigeria","japan","brazil","canada","australia","germany","france","india","mexico","southkorea"];
const N = Number(process.argv[2] ?? 200);
const world = createInitialWorldState();
let fails = 0;
const chk = (o, path, out) => { if (typeof o === "number" && !Number.isFinite(o)) out.push(path); else if (o && typeof o === "object") for (const k of Object.keys(o)) chk(o[k], path + "." + k, out); };
const bad = (t) => !t || /undefined|\{n\}|\{he\}|\{him\}|\{his\}|\[object|NaN/.test(t);

const TRAITSETS = [["warm"], ["grumpy", "competitive"], ["private"], ["frugal", "loyal"], ["adventurous", "funny"], ["romantic", "stubborn"], ["generous", "anxious"], ["dramatic"], ["curious", "patient"], ["flirty"]];
const TYPES = ["friend", "sibling", "mother", "father", "partner", "coworker", "child", "classmate", "ex"];

function base(type, traits, extra = {}) {
  const c = createCharacter("P", "Test", "female", "us");
  c.age = 34; c.money = 30000; c.yearLog = []; c.stress = 70;
  c.job = { title: "Analyst", salary: 50000, minAge: 18, kind: "fulltime", field: "Finance & Business", perf: 60, rapport: 55, rung: 1, since: 30 };
  const age = type === "mother" || type === "father" ? 62 : type === "child" ? 12 : 34;
  const r = newPerson(c, { type, age }); r.name = "Sam Test"; r.traits = traits; r.level = 62; r.met = c.age - 12;
  Object.assign(r, extra);
  c.relationships.push(r);
  return { c, r };
}

// ---------- 1. every tailored scene, every choice, many personas, forced into the situation it needs ----------
const force = {
  ill: (c, r) => { r.health = 30; }, old: (c, r) => { r.bornOffset = c.age - 78; }, young: (c, r) => { r.bornOffset = c.age - 12; },
  jobless: (c, r) => { r.job = "Unemployed"; }, owesYou: (c, r) => { r.ledger = 500; }, youOwe: (c, r) => { r.ledger = -500; },
  grudge: (c, r) => tell(r, 30, "turned_down", "You turned them down.", -3), missed: (c, r) => tell(r, 30, "missed", "You weren't there for their wedding.", -2),
  rival: (c, r) => { r.rival = { since: 30, why: "x" }; }, close: (c, r) => { r.level = 80; }, distant: (c, r) => { r.level = 20; },
  newlyMet: (c, r) => { r.met = c.age; }, longKnown: (c, r) => { r.met = c.age - 15; }, married: (c, r) => { r.married = true; },
  youBroke: (c) => { c.money = 100; }, youRich: (c) => { c.money = 900000; }, youJobless: (c) => { c.job = undefined; }, youStressed: (c) => { c.stress = 90; }, youSick: (c) => { c.stats.health = 20; },
};
let sceneRuns = 0;
for (const sc of TAILORED_SCENES) {
  for (const traits of TRAITSETS) {
    for (const type of sc.who.map((w) => (w === "parent" ? "mother" : w))) {
      const { c, r } = base(type, traits);
      for (const t of sc.need ?? []) force[t]?.(c, r);
      if (sc.mem) for (const k of sc.mem) tell(r, 30, k, "You weren't there.", -2);
      // find if a persona-gated scene fits this person; if it doesn't, that's fine, skip
      r.seen = [];
      let ev = null;
      for (let t = 0; t < 60 && !ev; t++) { r.seen = []; const picked = pickScene(c, r); if (picked?.id === sc.id) { r.seen = []; ev = buildTalkEvent(c, r, 0); } }
      if (!ev) continue;
      const text = ev.text(c, world);
      if (bad(text)) { console.log("BAD TEXT", sc.id, text.slice(0, 80)); fails++; }
      for (let i = 0; i < ev.choices.length; i++) {
        const c2 = structuredClone(c); const r2 = c2.relationships[0];
        const e2 = buildTalkEvent(c2, r2, 0); if (!e2 || e2.choices.length !== ev.choices.length) continue;
        const ch = e2.choices[i]; if (ch.disabled) continue;
        try { ch.effect(c2, world); sceneRuns++; const t = ch.resultText?.(c2, world); if (bad(t)) { console.log("BAD RESULT", sc.id, i, (t ?? "").slice(0, 100)); fails++; } const b = []; chk(c2, "c", b); if (b.length) { console.log("NaN", sc.id, i, b[0]); fails++; } }
        catch (e) { console.log("THROW", sc.id, i, e.message); fails++; }
      }
    }
  }
}
console.log(fails ? `scenes: ${fails} failures` : `scenes: ${TAILORED_SCENES.length} tailored scenes, ${sceneRuns} choice runs, all clean`);

// ---------- 2. the new actions, on every kind of person ----------
const NEW = ["askLife", "confide", "reminisce", "apologise", "spendTime", "talk", "askAdvice", "doFavor", "askFavor", "gift", "goOut"];
let actionRuns = 0, offered = {};
for (const type of TYPES) for (const traits of TRAITSETS) {
  for (const key of NEW) {
    const { c, r } = base(type, traits);
    r.history = [{ age: 20, text: "You took the blame for something they did." }, { age: 25, text: "You told them what that time meant." }];
    tell(r, 30, "turned_down", "You turned them down.", -3);
    r.ledger = -400; r.known = ["values", "quirk"]; c.money = 5000;
    const list = actionsFor(c, r); const a = list.find((x) => x.key === key);
    if (!a || a.state === "locked") continue;
    offered[key] = (offered[key] ?? 0) + 1;
    let ev;
    try { ev = runPersonAction(c, world, r.id, key); } catch (e) { console.log("THROW", type, key, e.message, (e.stack.split("\n")[1] ?? "").trim()); fails++; continue; }
    if (!ev) { if (!c.yearLog.length) { console.log("NOTHING HAPPENED", type, key); fails++; } continue; }
    const text = ev.text(c, world); if (bad(text)) { console.log("BAD TEXT", type, key, text.slice(0, 80)); fails++; }
    for (let i = 0; i < ev.choices.length; i++) for (let rep = 0; rep < 8; rep++) {
      const c2 = structuredClone(c); const r2 = c2.relationships[0];
      const e2 = runPersonAction(c2, world, r2.id, key); if (!e2) break;
      const ch = e2.choices[i]; if (!ch || ch.disabled || ch.label === "Never mind") break;
      try { ch.effect(c2, world); actionRuns++; const t = ch.resultText?.(c2, world); if (bad(t)) { console.log("BAD RESULT", type, key, i, (t ?? "").slice(0, 100)); fails++; break; } const b = []; chk(c2, "c", b); if (b.length) { console.log("NaN", type, key, i, b[0]); fails++; } }
      catch (e) { console.log("THROW", type, key, i, e.message); fails++; break; }
    }
  }
}
console.log(fails ? `actions: ${fails} failures` : `actions: ${actionRuns} runs clean; offered ${Object.entries(offered).map(([k, v]) => k + ":" + v).join(" ")}`);

// ---------- 3. persona changes the outcome ----------
{
  const a = base("friend", ["competitive"]).r, b = base("friend", ["warm", "generous"]).r;
  const diffs = ["honest", "joke", "comfort", "advice", "practical", "deflect", "money", "listen", "tease"].filter((s) => fitOf(a, s) !== fitOf(b, s));
  console.log(`styles: a proud friend and a warm one react differently to ${diffs.length} of 9 ways of answering (${diffs.join(", ")})`);
  if (diffs.length < 3) { console.log("PERSONAS BARELY DIFFER"); fails++; }
}

// ---------- 4. whole lives that talk to people ----------
let exceptions = 0, lives = 0, talks = 0, tailoredTalks = 0, learnedLives = 0, apologies = 0;
const errs = new Map(); const seenIds = {};
for (let i = 0; i < N; i++) {
  const c = createCharacter("T" + i, "P", ["male", "female"][i % 2], REGIONS[i % 12]);
  const w = createInitialWorldState(); lives++;
  try {
    for (let y = 0; y < 90 && c.alive; y++) {
      const res = ageUp(c, w); if (!c.alive) break;
      let ev = res.pendingEvent ?? nextDecisionEvent(c, w); let g = 0;
      const answer = () => { while (ev && g++ < 20) { const o = (ev.choices ?? []).map((ch, idx) => ({ ch, idx })).filter((x) => !x.ch.disabled); if (!o.length) break; ev = resolveEvent(c, w, ev, o[Math.floor(Math.random() * o.length)].idx); } };
      answer();
      if (c.age >= 12) for (const r of c.relationships.filter((x) => x.alive && !x.hidden).slice(0, 4)) {
        for (const key of ["talk", "spendTime", "askLife", "confide", "reminisce", "apologise", "askAdvice", "doFavor", "askFavor", "gift", "goOut"]) {
          if (Math.random() < 0.5) continue;
          const a = actionsFor(c, r).find((x) => x.key === key); if (!a || a.state !== "available") continue;
          const ev2 = runPersonAction(c, w, r.id, key);
          if (key === "talk" && ev2) { talks++; const sid = r.seen?.[r.seen.length - 1]; if (sid) { seenIds[sid] = (seenIds[sid] ?? 0) + 1; if (sid.startsWith("t-")) tailoredTalks++; } }
          if (key === "apologise" && ev2) apologies++;
          ev = ev2; g = 0; answer();
        }
      }
      c.notices = []; const b = []; chk(c, "c", b); if (b.length) throw new Error("NaN at " + b[0]);
    }
  } catch (e) { exceptions++; const k = e.message + " @ " + (e.stack.split("\n")[1] ?? "").trim(); errs.set(k, (errs.get(k) ?? 0) + 1); }
  if (c.relationships.some((r) => (r.known ?? []).length > 0)) learnedLives++;
}
const used = Object.keys(seenIds).filter((k) => k.startsWith("t-")).length;
console.log(`lives ${lives}, exceptions ${exceptions}, talks ${talks}, tailored ${(100 * tailoredTalks / Math.max(1, talks)).toFixed(0)}% (${used} of ${TAILORED_SCENES.length} tailored scenes came up), lives where you learned someone ${(100 * learnedLives / lives).toFixed(0)}%, apologies ${apologies}`);
for (const [k, v] of errs) console.log("ERR", v, k);
if (fails || exceptions) process.exitCode = 1;
