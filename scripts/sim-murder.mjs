// The murder system: adults only both ways, a real chain of choices, and a long tail of consequences.
// node --import ./scripts/register-ts.mjs scripts/sim-murder.mjs 300
import { createCharacter, ageUp, resolveEvent } from "./../src/engine/lifeEngine.ts";
import { createInitialWorldState } from "./../src/engine/worldState.ts";
import { runPersonAction, actionsFor } from "./../src/engine/interactions.ts";
import { ageOf } from "./../src/engine/people.ts";
import { nextDecisionEvent } from "./../src/engine/decisionQueue.ts";
import "./../src/data/arcs/index.ts";

const N = Number(process.argv[2] ?? 300);
const bad = (t) => typeof t === "string" && /undefined|NaN|\[object|\{he\}|\{she\}|\{him\}|\{his\}|\{He\}|\{They\}|\{n\}|\$\{/.test(t);
let fails = 0; const chk = (ok, m) => { if (!ok) { fails++; console.log("FAIL", m); } };
let badText = 0, exceptions = 0;
const stats = { tried: 0, walked: 0, failedAttempt: 0, killed: 0, caughtNow: 0, openCase: 0, detective: 0, arrested: 0, confessed: 0 };

// 1. age gates: a child can't, and nobody under 18 can be the target
{
  const kid = createCharacter("K", "K", "male", "us"); kid.age = 15;
  for (const r of kid.relationships) { const a = actionsFor(kid, r).map((x) => x.key); chk(!a.includes("murder"), "a 15-year-old has no kill option"); }
  const adult = createCharacter("A", "A", "male", "us"); adult.age = 30;
  for (const r of adult.relationships) {
    const has = actionsFor(adult, r).some((x) => x.key === "murder");
    if (r.type === "child" || ageOf(adult, r) < 18) chk(!has, `no kill option on a minor/child (${r.type}, ${ageOf(adult, r)})`);
  }
}

const drive = (c, w, ev, pickFn) => {
  let g = 0; const seenIds = [];
  while (ev && g++ < 30) {
    seenIds.push(String(ev.id).replace(/-[a-z0-9]{6,}$/, ""));
    const t0 = ev.text?.(c, w); if (bad(t0)) { badText++; console.log("BAD TEXT", ev.id, String(t0).slice(0, 120)); }
    const o = (ev.choices ?? []).map((ch, idx) => ({ ch, idx })).filter((x) => !x.ch.disabled);
    if (!o.length) break;
    const idx = pickFn(ev, o);
    ev = resolveEvent(c, w, ev, idx);
    const t1 = ev?.text?.(c, w); if (bad(t1)) { badText++; console.log("BAD RESULT", ev?.id, String(t1).slice(0, 120)); }
  }
  return seenIds;
};

for (let i = 0; i < N; i++) {
  const c = createCharacter("P", "Test", i % 2 ? "female" : "male", "us");
  const w = createInitialWorldState();
  try {
    while (c.age < 24 && c.alive) { const r = ageUp(c, w); c.notices = []; if (r.pendingEvent) drive(c, w, r.pendingEvent, (ev, o) => o[0].idx); }
    if (!c.alive || c.age < 18) continue;
    c.money = 100000; c.stats.smarts = 70;
    const target = c.relationships.find((r) => r.alive && r.type !== "child" && ageOf(c, r) >= 18 && r.type !== "ex");
    if (!target) continue;
    stats.tried++;
    const ev = runPersonAction(c, w, target.id, "murder");
    if (!ev) console.log("no popup for age", c.age, "theirAge", ageOf(c, target), "jail", c.inJail, target.type, target.status, target.blocked, actionsFor(c, target).find((x) => x.key === "murder"));
    chk(!!ev, "kill action opens a popup");
    const mode = i % 5;
    const ids = drive(c, w, ev, (e, o) => {
      const id = String(e.id);
      if (id.startsWith("murder-sure")) return mode === 0 ? o[o.length - 2].idx : o[0].idx; // walk away on mode 0
      if (id.startsWith("murder-how")) { const pickable = o.filter((x) => !/Stop/.test(x.ch.label)); return pickable[(i >> 1) % pickable.length].idx; }
      if (id.startsWith("murder-after")) return o[Math.min(o.length - 1, i % o.length)].idx;
      return o[0].idx;
    });
    if (mode === 0) { stats.walked++; chk(target.alive, "walking away leaves them alive"); continue; }
    if (!target.alive) { stats.killed++; chk(target.causeOfDeath === "murdered", "victim marked murdered"); }
    else stats.failedAttempt++;
    if (c.under?.arrests > 0) stats.arrested++;
    if (c.homicide?.cases?.length) stats.openCase++;
    // the long tail: run years and answer any detective
    for (let y = 0; y < 14 && c.alive; y++) {
      const r = ageUp(c, w); c.notices = [];
      let e = r.pendingEvent, g = 0;
      while (e && g++ < 6) {
        if (/detective/.test(String(e.id))) stats.detective++;
        const t = e.text?.(c, w); if (bad(t)) { badText++; console.log("BAD TAIL", e.id, String(t).slice(0, 100)); }
        const o = (e.choices ?? []).map((ch, idx) => ({ ch, idx })).filter((x) => !x.ch.disabled);
        if (!o.length) break;
        e = resolveEvent(c, w, e, o[Math.floor(Math.random() * o.length)].idx);
      }
    }
  } catch (e) { exceptions++; if (exceptions < 4) console.log("THROW", e.message, (e.stack ?? "").split("\n").slice(1, 5).join(" | ")); }
}
console.log(JSON.stringify(stats), `bad text ${badText}, exceptions ${exceptions}`);
chk(exceptions === 0, "no exceptions"); chk(badText === 0, "no bad text");
chk(stats.killed > 0, "some killings happen"); chk(stats.openCase > 0, "some cases stay open"); chk(stats.detective > 0, "detectives return in some lives");
chk(stats.arrested > 0, "some killers are arrested");
console.log(fails ? `FAILED ${fails}` : "sim-murder: OK");
process.exit(fails ? 1 : 0);
