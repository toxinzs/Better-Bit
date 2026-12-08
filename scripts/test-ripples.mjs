// Every consequence event: build a character whose past makes it due, check it is eligible, run every
// choice, and check nothing throws, nothing goes NaN, and an echo memory is written.
import { createCharacter, ageUp, resolveEvent } from "./../src/engine/lifeEngine.ts";
import { createInitialWorldState } from "./../src/engine/worldState.ts";
import { remember } from "./../src/engine/memory.ts";
import { RIPPLE_EVENTS } from "./../src/data/events/ripples.ts";
import { newPerson } from "./../src/engine/people.ts";

const world = createInitialWorldState();
function base(age = 40) {
  const c = createCharacter("R", "Test", "female", "us");
  c.age = age; c.money = 90000; c.yearLog = []; c.diploma = "none";
  c.job = { title: "Analyst", salary: 50000, minAge: 18, kind: "fulltime", field: "Finance & Business", perf: 60, rapport: 55, rung: 1, since: age - 3 };
  c.creditScore = 600;
  for (const t of ["partner", "child", "mother", "friend"]) c.relationships.push(newPerson(c, { type: t, age: t === "child" ? 19 : t === "friend" ? age : age + 2 }));
  const p = c.relationships.find((r) => r.type === "partner"); p.married = true;
  const f = c.relationships.find((r) => r.type === "friend"); f.name = "Dee Friend";
  return c;
}
const setups = {
  "ripple-diploma-door": (c) => remember(c, "dropped_out", "Dropped out of school.", "School"),
  "ripple-dropout-classmate": (c) => remember(c, "dropped_out", "Dropped out of school.", "School"),
  "ripple-expelled-apology": (c) => remember(c, "expelled", "Expelled.", "School"),
  "ripple-fired-boss": (c) => remember(c, "fired", "Fired.", "Work"),
  "ripple-laidoff-call": (c) => remember(c, "laid_off", "Laid off.", "Work"),
  "ripple-quit-bridge": (c) => remember(c, "quit_job", "Quit.", "Work", { unique: false }),
  "ripple-business-investor": (c) => remember(c, "business_failed", "Business failed.", "Work"),
  "ripple-first-boss": (c) => remember(c, "first_job", "Started.", "Work"),
  "ripple-record-check": (c) => { c.criminalRecord = true; remember(c, "criminal_record", "Record.", "Trouble"); },
  "ripple-record-mentor": (c) => remember(c, "served_time", "Served time.", "Trouble"),
  "ripple-prison-friend": (c) => remember(c, "served_time", "Served time.", "Trouble"),
  "ripple-bankrupt-credit": (c) => remember(c, "bankruptcy", "Bankrupt.", "Money"),
  "ripple-bankrupt-ghost": (c) => remember(c, "bankruptcy", "Bankrupt.", "Money"),
  "ripple-lent-repaid": (c) => remember(c, "lent_money", "Lent Dee money.", "Money", { who: "Dee Friend", unique: false }),
  "ripple-lottery-hangers": (c) => remember(c, "lottery", "Won.", "Money"),
  "ripple-lottery-regret": (c) => remember(c, "lottery", "Won.", "Money"),
  "ripple-cheat-secret": (c) => remember(c, "cheated_free", "Cheated.", "Love"),
  "ripple-divorce-child": (c) => remember(c, "divorced", "Divorced Sam.", "Love", { who: "Sam" }),
  "ripple-wedding-anniversary": (c) => remember(c, "married", "Married.", "Love"),
  "ripple-young-parent": (c) => remember(c, "young_parent", "Young parent.", "Family"),
  "ripple-recovered-sponsor": (c) => remember(c, "recovered", "Clean.", "Health"),
  "ripple-addicted-trigger": (c) => remember(c, "addicted", "Hooked.", "Health"),
  "ripple-overdose-anniversary": (c) => { remember(c, "overdose", "OD.", "Health"); remember(c, "recovered", "Clean.", "Health"); },
  "ripple-scandal-old": (c) => { remember(c, "scandal", "Scandal.", "Fame"); c.social = { channels: [], fame: 30, image: 0, privacy: 50, burnout: 0, team: {}, deals: [], inbox: [], feed: [], earned: 0, bestYear: 0, lastEarned: 0, lastTax: 0, startAge: 20, actions: { age: 0, n: {} }, topFollowers: 1 }; },
  "ripple-deported-letter": (c) => remember(c, "deported", "Deported.", "World"),
  "ripple-expunged-fresh": (c) => remember(c, "expunged", "Expunged.", "Trouble"),
};
let fails = 0, ok = 0;
const chk = (o, path, out) => { if (typeof o === "number" && !Number.isFinite(o)) out.push(path); else if (o && typeof o === "object") for (const k of Object.keys(o)) chk(o[k], path + "." + k, out); };
for (const ev of RIPPLE_EVENTS) {
  const setup = setups[ev.id];
  if (!setup) { console.log("NO SETUP", ev.id); fails++; continue; }
  const probe = base(ev.id === "ripple-young-parent" ? 38 : 40);
  setup(probe);
  // age the memory into its window
  for (const m of probe.memories) m.age = probe.age - (ev.id === "ripple-lottery-hangers" ? 3 : ev.id === "ripple-wedding-anniversary" ? 12 : ev.id === "ripple-addicted-trigger" ? 4 : ev.id === "ripple-first-boss" ? 16 : ev.id === "ripple-bankrupt-ghost" ? 5 : ev.id === "ripple-prison-friend" ? 5 : 12);
  if (ev.id === "ripple-young-parent") { for (const m of probe.memories) m.age = probe.age - 20; }
  if (probe.age < ev.minAge || probe.age > ev.maxAge) { console.log("AGE WINDOW", ev.id); fails++; continue; }
  let eligible = false; try { eligible = !ev.condition || ev.condition(probe, world); } catch (e) { console.log("COND THROW", ev.id, e.message); fails++; continue; }
  if (!eligible) { console.log("NOT ELIGIBLE", ev.id); fails++; continue; }
  try { ev.text(probe, world); } catch (e) { console.log("TEXT THROW", ev.id, e.message); fails++; }
  for (let i = 0; i < ev.choices.length; i++) for (let rep = 0; rep < 8; rep++) {
    const c = structuredClone(probe); setup === null;
    try {
      const m0 = (c.memories ?? []).length;
      ev.choices[i].effect(c, world); ev.choices[i].resultText?.(c, world);
      const bad = []; chk(c, "c", bad); if (bad.length) { console.log("NaN", ev.id, i, bad[0]); fails++; }
      if (rep === 0 && (c.memories ?? []).length <= m0 && !/Let it go|Bin it|Say no|Politely|Not ready|You're not strong|Spend the day|Hope it|Stay where|Turn it down|Change the subject|Walk|Send a quick|That chapter|Hold the line|Say nothing|Let yourself/.test(ev.choices[i].label)) { console.log("no echo:", ev.id, "/", ev.choices[i].label); }
      ok++;
    } catch (e) { console.log("CHOICE THROW", ev.id, i, e.message, (e.stack.split("\n")[1] ?? "").trim()); fails++; }
  }
}
// does the engine actually bring a due consequence back? (how many years until a diploma problem shows up)
let hits = 0, total = 0, yearsTo = [];
for (let t = 0; t < 120; t++) {
  const c = base(30); remember(c, "dropped_out", "Dropped out.", "School"); c.memories[0].age = 15;
  c.job = null; // not employed: only the classmate and diploma events
  for (let y = 0; y < 25 && c.alive; y++) {
    const r = ageUp(c, world); total++;
    if (r.pendingEvent?.id?.startsWith("ripple-")) { hits++; yearsTo.push(y + 1); break; }
    if (r.pendingEvent) { try { resolveEvent(c, world, r.pendingEvent, 0); } catch {} }
    c.notices = [];
  }
}
yearsTo.sort((a, b) => a - b);
console.log(`ripples ok ${ok}, fails ${fails}; a due consequence showed up in ${hits}/120 lives (median ${yearsTo[Math.floor(yearsTo.length / 2)]} years)`);
