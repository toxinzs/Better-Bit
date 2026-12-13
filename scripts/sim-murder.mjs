// The murder system: adults only both ways, a real chain of choices, and a long tail of consequences.
// node --import ./scripts/register-ts.mjs scripts/sim-murder.mjs 300
import { createCharacter, ageUp, resolveEvent } from "./../src/engine/lifeEngine.ts";
import { createInitialWorldState } from "./../src/engine/worldState.ts";
import { runPersonAction, actionsFor } from "./../src/engine/interactions.ts";
import { ageOf } from "./../src/engine/people.ts";
import { tragicFight } from "./../src/engine/murder.ts";
import "./../src/data/arcs/index.ts";

const N = Number(process.argv[2] ?? 300);
const bad = (t) => typeof t === "string" && /undefined|NaN|\[object|\{he\}|\{she\}|\{him\}|\{his\}|\{He\}|\{They\}|\{n\}|\$\{/.test(t);
let fails = 0; const chk = (ok, m) => { if (!ok) { fails++; console.log("FAIL", m); } };
let badText = 0, exceptions = 0;
const stats = { tried: 0, walked: 0, failedAttempt: 0, killed: 0, caughtNow: 0, openCase: 0, detective: 0, arrested: 0, confessed: 0 };

// 1. age gates: from 13 a young person can turn on an adult; nobody can ever do it to a child or anyone under 18
{
  const kid = createCharacter("K", "K", "male", "us"); kid.age = 15;
  for (const r of kid.relationships) {
    const has = actionsFor(kid, r).some((x) => x.key === "murder");
    if (r.type === "child" || ageOf(kid, r) < 18) chk(!has, `a 15-year-old cannot target a minor (${r.type}, ${ageOf(kid, r)})`);
    else chk(has, `a 15-year-old can turn on an adult (${r.type})`);
  }
  const small = createCharacter("S", "S", "male", "us"); small.age = 11;
  for (const r of small.relationships) chk(!actionsFor(small, r).some((x) => x.key === "murder"), "under 13 has no option at all");
  const adult = createCharacter("A", "A", "male", "us"); adult.age = 30;
  for (const r of adult.relationships) {
    const has = actionsFor(adult, r).some((x) => x.key === "murder");
    if (r.type === "child" || ageOf(adult, r) < 18) chk(!has, `no kill option on a minor/child (${r.type}, ${ageOf(adult, r)})`);
  }
  // a young person has no gun and no hitman
  const w0 = createInitialWorldState(); kid.money = 500000;
  const adultRel = kid.relationships.find((r) => r.alive && r.type !== "child" && ageOf(kid, r) >= 18);
  const e1 = runPersonAction(kid, w0, adultRel.id, "murder");
  const e2 = resolveEvent(kid, w0, e1, 0);
  const dis = (e2.choices ?? []).filter((c) => c.disabled).map((c) => c.label);
  chk(dis.includes("Use a gun") && dis.includes("Hire a professional"), "a 15-year-old can't get a gun or hire a hitman");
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

// 3. the hitman is a person: terms, scams, a second job, blackmail, an insurance payout on a partner
{
  let deals = 0, jobs = 0, blackmail = 0, payouts = 0, flips = 0, partnerKills = 0;
  for (let i = 0; i < 160; i++) {
    const c = createCharacter("H", "Test", i % 2 ? "female" : "male", "us"); const w = createInitialWorldState();
    try {
      while (c.age < 30 && c.alive) { const r = ageUp(c, w); c.notices = []; if (r.pendingEvent) drive(c, w, r.pendingEvent, (ev, o) => o[0].idx); }
      if (!c.alive) continue;
      c.money = 1000000;
      const mate = c.relationships.find((r) => r.alive && r.type === "friend" && ageOf(c, r) >= 18);
      if (mate && i % 2 === 0) mate.type = "partner";
      const partner = c.relationships.find((r) => r.alive && r.type === "partner");
      const target = (i % 2 === 0 && partner) || c.relationships.find((r) => r.alive && r.type !== "child" && ageOf(c, r) >= 18 && r.type !== "ex" && r.type !== "partner");
      if (!target) continue;
      for (let job = 0; job < 2; job++) {
        const tg = job === 0 ? target : c.relationships.find((r) => r.alive && r.type !== "child" && ageOf(c, r) >= 18 && r.type !== "ex" && r.id !== target.id);
        if (!tg) break;
        const ev = runPersonAction(c, w, tg.id, "murder");
        drive(c, w, ev, (e, o) => {
          const id = String(e.id);
          if (id.startsWith("murder-sure")) return o[0].idx;
          if (id.startsWith("murder-how")) return o.find((x) => /professional/.test(x.ch.label))?.idx ?? o[0].idx;
          if (id.startsWith("hitman-deal")) { deals++; return o[(i + job) % 2].idx; }
          if (id.startsWith("murder-after")) return o[0].idx; // leave and say nothing
          return o[0].idx;
        });
        if (!tg.alive && c.homicide?.hitman) jobs++;
        if (tg.type === "partner" && !tg.alive) partnerKills++;
      }
      payouts += (c.homicide?.cases ?? []).filter((k) => k.payout).length;
      for (let y = 0; y < 15 && c.alive && c.homicide?.hitman && !c.homicide.hitman.gone; y++) {
        const r = ageUp(c, w); c.notices = [];
        let e = r.pendingEvent, g = 0;
        while (e && g++ < 6) {
          const id = String(e.id); if (id.startsWith("md-blackmail")) blackmail++; if (id.startsWith("md-flips")) flips++;
          const tx = e.text?.(c, w); if (bad(tx)) { badText++; console.log("BAD HITMAN", id, String(tx).slice(0, 100)); }
          const o = (e.choices ?? []).map((ch, idx) => ({ ch, idx })).filter((x) => !x.ch.disabled);
          if (!o.length) break;
          e = resolveEvent(c, w, e, o[Math.floor(Math.random() * o.length)].idx);
        }
      }
    } catch (e) { exceptions++; if (exceptions < 4) console.log("THROW", e.message, (e.stack ?? "").split("\n").slice(1, 5).join(" | ")); }
  }
  console.log(`hitman: deals ${deals}, jobs done ${jobs}, blackmail calls ${blackmail}, flips ${flips}, partner kills ${partnerKills}, insurance payouts ${payouts}`);
  chk(deals > 0, "the hitman deal popup appears"); chk(jobs > 0, "hired jobs get done"); chk(blackmail > 0, "a hitman blackmails you in some lives");
  chk(partnerKills === 0 || payouts > 0, "a partner's insurance pays out in some lives");
}

// 4. fights between young people can, very rarely, end in tragedy
{
  let tragedies = 0, n = 0;
  for (let i = 0; i < 6000; i++) {
    const c = createCharacter("F", "Test", "male", "us"); c.age = 14;
    const foe = c.relationships.find((r) => r.alive && r.type !== "child");
    if (!foe) continue; n++;
    const ev = tragicFight(c, foe);
    if (ev) { tragedies++; chk(!foe.alive, "the other kid died in a tragic fight"); }
  }
  console.log(`fight tragedies: ${tragedies} of ${n} fights`);
  chk(tragedies > 0 && tragedies / Math.max(1, n) < 0.03, "tragic fights are rare but possible");
}

// 5. a teenager who does it faces a juvenile court, and a record that is sealed at 18
{
  let killed = 0, arrested = 0, sealed = 0;
  for (let i = 0; i < 120; i++) {
    const c = createCharacter("T", "Test", i % 2 ? "female" : "male", "us"); const w = createInitialWorldState();
    try {
      while (c.age < 15 && c.alive) { const r = ageUp(c, w); c.notices = []; if (r.pendingEvent) drive(c, w, r.pendingEvent, (ev, o) => o[0].idx); }
      if (!c.alive) continue;
      c.stats.smarts = 70;
      const target = c.relationships.find((r) => r.alive && r.type !== "child" && ageOf(c, r) >= 18);
      if (!target) continue;
      const ev = runPersonAction(c, w, target.id, "murder");
      drive(c, w, ev, (e, o) => { const id = String(e.id); if (id.startsWith("murder-how")) return o.find((x) => /Poison|accident|rage|knife/.test(x.ch.label))?.idx ?? o[0].idx; return o[0].idx; });
      if (!target.alive) killed++;
      if (c.criminalRecord || c.inJail) { arrested++; if (c.isJuvenileRecord !== false) sealed++; }
    } catch (e) { exceptions++; if (exceptions < 4) console.log("THROW", e.message, (e.stack ?? "").split("\n").slice(1, 5).join(" | ")); }
  }
  console.log(`teens: killed ${killed}, arrested ${arrested}, juvenile ${sealed}`);
  chk(killed > 0, "a teenager can go through with it against an adult");
}
console.log(JSON.stringify(stats), `bad text ${badText}, exceptions ${exceptions}`);
chk(exceptions === 0, "no exceptions"); chk(badText === 0, "no bad text");
chk(stats.killed > 0, "some killings happen"); chk(stats.openCase > 0, "some cases stay open"); chk(stats.detective > 0, "detectives return in some lives");
chk(stats.arrested > 0, "some killers are arrested");
console.log(fails ? `FAILED ${fails}` : "sim-murder: OK");
process.exit(fails ? 1 : 0);
