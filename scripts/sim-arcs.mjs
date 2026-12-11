// Arcs (depth phase 2): every stage and choice runs clean, and whole lives reach their anchors.
// node --import ./scripts/register-ts.mjs scripts/sim-arcs.mjs 300
import { createCharacter, ageUp, resolveEvent } from "./../src/engine/lifeEngine.ts";
import { createInitialWorldState } from "./../src/engine/worldState.ts";
import { nextDecisionEvent, queueDecision } from "./../src/engine/decisionQueue.ts";
import { newPerson } from "./../src/engine/people.ts";
import { arcDefs } from "./../src/engine/arcs.ts";
import { personaOf } from "./../src/engine/persona.ts";
import "./../src/data/arcs/index.ts";

const REGIONS = ["us", "uk", "nigeria", "japan", "brazil", "canada", "australia", "germany", "france", "india", "mexico", "southkorea"];
const N = Number(process.argv[2] ?? 300);
const world = createInitialWorldState();
let fails = 0;
const chk = (o, path, out) => { if (typeof o === "number" && !Number.isFinite(o)) out.push(path); else if (o && typeof o === "object") for (const k of Object.keys(o)) chk(o[k], path + "." + k, out); };

// ---------- 1. persona is stable and complete ----------
{
  const r = { id: "friend-abc", type: "friend", traits: ["warm", "frugal"] };
  const a = personaOf(r), b = personaOf({ ...r });
  if (JSON.stringify(a) !== JSON.stringify(b)) { console.log("PERSONA NOT STABLE"); fails++; }
  const seen = new Set();
  for (let i = 0; i < 200; i++) { const p = personaOf({ id: "x" + i, type: "friend", traits: [] }); seen.add(p.values.join("/") + p.temper); if (!p.want || !p.fear || !p.past || !p.quirk || !p.secret || p.values[0] === p.values[1]) { console.log("PERSONA GAP", i, JSON.stringify(p)); fails++; break; } }
  console.log(`persona: stable, complete, ${seen.size} distinct value/temper combinations in 200 people`);
}

// ---------- 2. every stage, every choice, from a state that makes it eligible ----------
const ageFor = { bestFriend: 8, theTalk: 15, leavingHome: 19, realTalk: 30, unsaid: 40, reckoning: 70, fallingOut: 30, favour: 30, moveIn: 28, meetThem: 28, kidsTalk: 30, notHappening: 34, adoptionPath: 34, newParents: 30, whatAreWe: 28, proposal: 30, wedding: 30, inlawApproval: 30, holidays: 30, inlawNeed: 42 };
const typeFor = { bestFriend: "friend", theTalk: "mother", leavingHome: "father", realTalk: "partner", unsaid: "mother", reckoning: "child", fallingOut: "friend", favour: "friend", moveIn: "partner", meetThem: "partner", kidsTalk: "partner", notHappening: "partner", adoptionPath: "partner", newParents: "partner", whatAreWe: "friend", proposal: "partner", wedding: "partner", inlawApproval: "partner", holidays: "partner", inlawNeed: "partner" };
function setup(def, traits) {
  const c = createCharacter("P", "Test", "female", "us");
  c.age = ageFor[def.key]; c.money = 30000; c.yearLog = []; c.network = 10;
  const t = typeFor[def.key];
  const rAge = def.key === "unsaid" ? c.age + 30 : def.key === "bestFriend" ? 8 : def.key === "reckoning" ? 40 : c.age;
  const r = newPerson(c, { type: t, age: rAge });
  r.level = 60; r.traits = traits; r.name = "Sam Test";
  c.relationships.push(r);
  if (["notHappening", "adoptionPath", "newParents"].includes(def.key)) { c.familyPlan = { plan: def.key === "adoptionPath" ? "adopt" : "trying", since: c.age - 2, tried: 2, withId: r.id }; c.money = 40000; }
  if (def.key === "whatAreWe") r.courtship = { stage: "dating", dates: 4, spark: 70, since: c.age - 1, seen: c.age, via: "app" };
  if (def.key === "proposal") { r.level = 85; r.met = c.age - 4; }
  if (["wedding", "inlawApproval", "holidays", "inlawNeed"].includes(def.key)) { r.met = c.age - 5; r.level = 70; if (def.key === "wedding") r.engaged = true; else r.married = true; if (def.key === "inlawApproval") r.inlaws = { mother: "Ada Test", father: "Bo Test", regard: -2 }; }
  return { c, r };
}
const TRAITSETS = [["warm"], ["grumpy", "competitive"], ["private"], ["frugal", "loyal"], ["adventurous", "funny"], ["romantic", "stubborn"], ["generous", "anxious"], ["dramatic"]];
let stagesRun = 0;
for (const def of arcDefs()) {
  for (const traits of TRAITSETS) {
    for (const stageId of Object.keys(def.stages)) {
      const probe = setup(def, traits);
      probe.c.arcs = [{ key: def.key, relId: probe.r.id, stage: stageId, startedAge: probe.c.age - 3, nextAge: probe.c.age, data: { stance: "took", faded: true, promised: true, cut: true, dodged: true } }];
      queueDecision(probe.c, { kind: "arc", relId: probe.r.id, data: { key: def.key } });
      const ev = nextDecisionEvent(probe.c, world);
      if (!ev) { console.log("NO EVENT", def.key, stageId); fails++; continue; }
      let text = "";
      try { text = ev.text(probe.c, world); } catch (e) { console.log("TEXT THROW", def.key, stageId, e.message); fails++; continue; }
      if (!text || /undefined|\{n\}|\[object|NaN/.test(text)) { console.log("BAD TEXT", def.key, stageId, text.slice(0, 120)); fails++; }
      for (let i = 0; i < ev.choices.length; i++) for (let rep = 0; rep < 12; rep++) {
        const c = structuredClone(probe.c);
        const e2 = nextDecisionEvent(c, world);
        const ch = e2.choices[i];
        if (ch.disabled) break;
        try {
          ch.effect(c, world); stagesRun++;
          const t = ch.resultText?.(c, world);
          if (!t || /undefined|\{n\}|\[object|NaN/.test(t)) { console.log("BAD RESULT", def.key, stageId, i, (t ?? "").slice(0, 100)); fails++; break; }
          const bad = []; chk(c, "c", bad); if (bad.length) { console.log("NaN", def.key, stageId, i, bad[0]); fails++; }
          if ((c.decisions ?? []).length) { console.log("DECISION NOT FINISHED", def.key, stageId, i); fails++; break; }
          const a = c.arcs[0];
          if (!a.done && !a.nextAge) { console.log("ARC STUCK", def.key, stageId, i); fails++; }
        } catch (e) { console.log("THROW", def.key, stageId, i, e.message, (e.stack.split("\n")[1] ?? "").trim()); fails++; break; }
      }
    }
  }
}
console.log(fails ? `direct test: ${fails} failures` : `direct test: ${arcDefs().length} arcs, ${stagesRun} stage/choice runs, all clean`);

// ---------- 3. whole lives ----------
const anchors = arcDefs().filter((d) => d.anchor).map((d) => d.key);
const started = {}, finished = {}, outcomes = {};
let reached62 = 0, reached80 = 0, exceptions = 0, lives = 0, popups = 0, anchorLives = 0, perLifeAnchors = 0;
const missing = {};
const errs = new Map();
for (let i = 0; i < N; i++) {
  const c = createCharacter("T" + i, "P", ["male", "female"][i % 2], REGIONS[i % 12]);
  const w = createInitialWorldState();
  lives++;
  try {
    for (let y = 0; y < 100 && c.alive; y++) {
      const res = ageUp(c, w);
      if (!c.alive) break;
      let ev = res.pendingEvent ?? nextDecisionEvent(c, w);
      let g = 0;
      while (ev && g++ < 20) {
        if (/^arc-/.test(ev.id ?? "")) popups++;
        const opts = (ev.choices ?? []).map((ch, idx) => ({ ch, idx })).filter((x) => !x.ch.disabled);
        if (!opts.length) break;
        ev = resolveEvent(c, w, ev, opts[Math.floor(Math.random() * opts.length)].idx);
      }
      c.notices = [];
      const bad = []; chk(c, "c", bad); if (bad.length) throw new Error("NaN at " + bad[0]);
    }
  } catch (e) { exceptions++; const k = e.message + " @ " + (e.stack.split("\n")[1] ?? "").trim(); errs.set(k, (errs.get(k) ?? 0) + 1); }
  if (c.age >= 62) reached62++; if (c.age >= 80) reached80++;
  let got = 0;
  for (const a of c.arcs ?? []) {
    started[a.key] = (started[a.key] ?? 0) + 1;
    if (a.done) { finished[a.key] = (finished[a.key] ?? 0) + 1; const k = `${a.key}:${a.outcome}`; outcomes[k] = (outcomes[k] ?? 0) + 1; }
  }
  for (const k of anchors) { if ((c.arcs ?? []).some((a) => a.key === k)) got++; else missing[k] = (missing[k] ?? 0) + 1; }
  perLifeAnchors += got;
  if (got >= 3) anchorLives++;
}
console.log(`lives reaching 62: ${(100 * reached62 / lives).toFixed(0)}%, 80: ${(100 * reached80 / lives).toFixed(0)}% (random play, so rougher than a real life)`);
console.log(`lives ${lives}, exceptions ${exceptions}, arc popups per life ${(popups / lives).toFixed(1)}, anchors reached per life ${(perLifeAnchors / lives).toFixed(1)} of ${anchors.length}, lives with 3+ anchors ${(100 * anchorLives / lives).toFixed(0)}%`);
console.log("started:", Object.entries(started).map(([k, v]) => `${k}:${v}`).join(" "));
console.log("finished:", Object.entries(finished).map(([k, v]) => `${k}:${v}`).join(" "));
console.log("anchor never started (no one eligible, or died first):", Object.entries(missing).map(([k, v]) => `${k}:${(100 * v / lives).toFixed(0)}%`).join(" "));
console.log("how they ended:", Object.entries(outcomes).sort().map(([k, v]) => `${k}=${v}`).join(" "));
for (const [k, v] of errs) console.log("ERR", v, k);
if (fails || exceptions) process.exitCode = 1;
