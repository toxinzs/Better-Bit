// The underworld (v2.23). node --import ./scripts/register-ts.mjs scripts/sim-underworld.mjs 150
import { createCharacter, ageUp, resolveEvent } from "./../src/engine/lifeEngine.ts";
import { createInitialWorldState } from "./../src/engine/worldState.ts";
import { nextDecisionEvent, queueDecision } from "./../src/engine/decisionQueue.ts";
import { newPerson } from "./../src/engine/people.ts";
import { crimeById, CRIMES } from "./../src/data/crimes.ts";
import { commitCrime, crimeOdds, crimeBlock, buildArrestEvent } from "./../src/engine/crime.ts";
import { ug, heatWord, repWord } from "./../src/engine/ugState.ts";
import { layLow, goStraight, buyFront, launder, launderOptions, suspicion, tickUnderworld, PROCEEDS, FRONT_DEFS } from "./../src/engine/underworld.ts";
import { recruit, recruitPool, dismiss, setCut, startScore, scoreBlock, SCORES, activeCrew, crewLimit, tickCrew } from "./../src/engine/crew.ts";
import { startPrison, tickPrison, releaseFromPrison, tickReentry, reentryBlocksJob } from "./../src/engine/prison.ts";

const N = Number(process.argv[2] ?? 150);
let fails = 0;
const ok = (cond, msg) => { if (!cond) { console.log("FAIL:", msg); fails++; } };
const chk = (o, path, out) => { if (typeof o === "number" && !Number.isFinite(o)) out.push(path); else if (o && typeof o === "object") for (const k of Object.keys(o)) chk(o[k], path + "." + k, out); };
const world = createInitialWorldState();
const clone = (c) => JSON.parse(JSON.stringify(c));
const adult = () => { const c = createCharacter("Rex", "Vale", "male", "us", undefined, { birthCity: "us-austin" }); c.age = 30; c.money = 40000; c.yearLog = []; c.fullLog = []; c.job = { title: "Clerk", salary: 36000, kind: "fulltime", years: 3, company: { name: "Acme" }, perf: 60 }; return c; };

// drive a chained event to its end, choosing at random among enabled options (or a given index)
const seen = [];
function play(c, ev, idx) {
  let guard = 0;
  while (ev && guard++ < 25) {
    seen.push(ev.text(c, world));
    const opts = (ev.choices ?? []).map((ch, i) => ({ ch, i })).filter((o) => !o.ch.disabled);
    if (!opts.length) break;
    const o = idx != null && opts.find((x) => x.i === idx) ? opts.find((x) => x.i === idx) : opts[Math.floor(Math.random() * opts.length)];
    ev = resolveEvent(c, world, ev, o.i);
  }
}
const finite = (c, tag) => { const bad = []; chk(c, "c", bad); ok(bad.length === 0, tag + " has non-finite numbers: " + bad.slice(0, 3).join()); };

// ---------------- odds, words, gates
{
  const c = adult();
  const crime = crimeById("burglary");
  const a = crimeOdds(c, crime, world).chance;
  ug(c).heat = 80;
  ok(crimeOdds(c, crime, world).chance < a, "heat lowers your odds");
  ug(c).heat = 0; ug(c).rep = 60;
  ok(crimeOdds(c, crime, world).chance > a, "rep raises your odds");
  ok(heatWord(0) === "Cold" && heatWord(85) === "Wanted" && repWord(90) === "Feared", "heat and rep words");
  ok(crimeBlock(c, crimeById("extort")) === null, "extortion open with rep");
  ug(c).rep = 0; ok(!!crimeBlock(c, crimeById("extort")), "extortion needs a name");
  const c2 = adult(); c2.job = null; ok(!!crimeBlock(c2, crimeById("embezzle")), "embezzling needs a job");
  const c3 = adult(); c3.stats.smarts = 30; ok(!!crimeBlock(c3, crimeById("hack")), "hacking needs smarts");
  ug(c).lowUntil = c.age + 2; ok(!!crimeBlock(c, crime), "no crimes while lying low");
}

// ---------------- committing crimes: dirty money, heat, rep, an arrest chain
{
  let wins = 0, busts = 0, dirtyOk = true, heatOk = true;
  for (let i = 0; i < 300; i++) {
    const c = adult(); c.stats.smarts = 90;
    const m0 = c.money;
    const ev = commitCrime(c, "burglary", world);
    if (!ev) { wins++; if (!(ug(c).dirty > 0 && c.money > m0 && ug(c).dirty <= c.money)) dirtyOk = false; if (ug(c).heat <= 0) heatOk = false; }
    else { busts++; ok(ug(c).arrests >= 1, "an arrest is counted"); ok(ev.choices.length >= 2, "arrest has choices"); }
  }
  ok(wins > 40 && busts > 40, `both outcomes occur: ${wins}/${busts}`);
  ok(dirtyOk, "a successful crime puts cash into the dirty pile");
  ok(heatOk, "a successful crime adds heat");
  const c = adult(); c.stats.smarts = 99; let got = 0;
  for (let i = 0; i < 60 && got === 0; i++) { const m = c.money; if (!commitCrime(c, "embezzle", world)) got = c.money - m; }
  ok(got > 0 && got <= 36000 * 0.5, "embezzlement is a share of salary: " + got);
}

// ---------------- the arrest chain: bail, plea, priors, informing, running
{
  const crime = crimeById("robbery");
  const c = adult(); c.money = 100000;
  const ev = buildArrestEvent(crime, c);
  ok(ev.choices.length === 2 && /Post bail/.test(ev.choices[0].label), "arrest offers bail then custody");
  const m0 = c.money;
  const plea = resolveEvent(c, world, ev, 0);
  ok(c.money < m0, "bail costs money");
  ok(!!plea && plea.choices.length >= 2, "bail leads to a plea decision");
  ok(plea.choices.some((x) => /Skip town/.test(x.label)), "skip town offered once bailed on a serious charge");
  ok(!plea.choices.some((x) => /Give up your crew/.test(x.label)), "no informing without accomplices");
  resolveEvent(c, world, plea, 0);
  ok(c.inJail && c.prison && c.jailYearsLeft > 0 && c.criminalRecord, "pleading guilty puts you inside with a record");
  ok(ug(c).priors === 1 && c.job === null, "a prior is counted and the job is gone");
  finite(c, "after sentencing");

  // priors lengthen the sentence
  let plain = 0, repeat = 0;
  for (let i = 0; i < 80; i++) { const a = adult(); a.money = 1e6; const e = buildArrestEvent(crime, a); const p = resolveEvent(a, world, e, 0); resolveEvent(a, world, p, 0); plain += a.jailYearsTotal; const b = adult(); b.money = 1e6; ug(b).priors = 4; const e2 = buildArrestEvent(crime, b); const p2 = resolveEvent(b, world, e2, 0); resolveEvent(b, world, p2, 0); repeat += b.jailYearsTotal; }
  ok(repeat > plain * 1.2, `repeat offenders do longer time: ${plain} vs ${repeat}`);

  // informing
  const d = adult(); d.money = 1e6; ug(d).rep = 40;
  recruitPool(d); ug(d).rep = 60;
  const mem = recruitPool(d)[0]; recruit(d, mem.id);
  const e = buildArrestEvent(crime, d, { accomplices: [ug(d).crew[0]] });
  const p = resolveEvent(d, world, e, 0);
  const coop = p.choices.findIndex((x) => /Give up your crew/.test(x.label));
  ok(coop >= 0, "informing offered with accomplices");
  const before = d.under.rep;
  resolveEvent(d, world, p, coop);
  ok(ug(d).informant && ug(d).crew.length === 0 && ug(d).rep < before, "informing ends the crew and costs your name");
  ok(d.jailYearsTotal <= Math.ceil(crime.sentenceMaxYears * 0.4), "informing cuts the sentence");

  // running
  const f = adult(); f.money = 1e6;
  const e3 = buildArrestEvent(crime, f); const p3 = resolveEvent(f, world, e3, 0);
  const skip = p3.choices.findIndex((x) => /Skip town/.test(x.label));
  resolveEvent(f, world, p3, skip);
  ok(!!ug(f).fugitive && !f.inJail && f.job === null && ug(f).heat >= 70, "skipping town makes you a fugitive");
  // the fugitive is eventually caught, with extra time
  let caught = false;
  for (let y = 0; y < 60 && !caught; y++) { f.age++; tickUnderworld(f, world); const ev2 = nextDecisionEvent(f, world); if (ev2) { caught = true; play(f, ev2, 0); } }
  ok(caught && !ug(f).fugitive, "a fugitive is brought in sooner or later");
  finite(f, "fugitive");

  // custody without bail costs happiness, maybe the job
  const g = adult(); g.money = 100; const e4 = buildArrestEvent(crime, g);
  ok(e4.choices[0].disabled, "can't post bail without the money");
}

// ---------------- laundering, fronts, suspicion
{
  const c = adult(); c.money = 600000; ug(c).dirty = 60000;
  const s0 = suspicion(c);
  ok(s0 > 25, "a pile of dirty cash is suspicious: " + s0);
  ok(launderOptions(c).find((o) => o.key === "front").room === 0, "no front, no capacity");
  ok(!buyFront(c, "carwash").ok === false, "can buy a front");
  const cap = ug(c).fronts[0].capacity;
  const r = launder(c, "front", 1e9);
  ok(r.ok && ug(c).dirty === 60000 - Math.min(60000, cap), "washing is limited by capacity");
  ok(c.money < 600000 - FRONT_DEFS[0].cost + 1, "washing costs a fee");
  ok(!launder(c, "front", 1000).ok, "no room left this year");
  ok(suspicion(c) < s0, "washing lowers suspicion");
  const m = c.money; launder(c, "gamble", 10000); ok(c.money === m - 3000 && ug(c).dirty < 60000, "gambling costs 30%");
  ug(c).dirty = 50; tickUnderworld(c, world); ok(ug(c).washedThisYear === 0, "the washing counter resets");
  const y = adult(); y.age = 19; ok(!buyFront(y, "carwash").ok, "must be 21 for a front");
}

// ---------------- crew: pool, recruit, limits, cuts, dismissal
{
  const c = adult(); ug(c).rep = 30;
  const pool = recruitPool(c);
  ok(pool.length >= 3 && recruitPool(c)[0].id === pool[0].id, "pool is stable within a year");
  ok(crewLimit(c) === 3, "limit grows with rep");
  recruit(c, pool[0].id); recruit(c, pool[1].id); recruit(c, pool[2].id);
  ok(ug(c).crew.length === 3 && !recruit(c, pool[3]?.id ?? "x").ok, "crew size is capped");
  const id = ug(c).crew[0].id, cut0 = ug(c).crew[0].cut;
  setCut(c, id, 5); ok(ug(c).crew[0].cut === cut0 + 5, "cuts can be raised");
  dismiss(c, id); ok(ug(c).crew.length === 2, "dismissal works");
  const inf = adult(); ug(inf).informant = true; ok(!recruit(inf, recruitPool(inf)[0].id).ok, "an informant can't recruit");
}

// ---------------- big scores
{
  const c = adult(); ug(c).rep = 80; c.stats.smarts = 80;
  ok(!!scoreBlock(c, SCORES[0]), "no score without a crew");
  const need = (role) => ({ id: "x" + Math.random(), name: "Pat " + role, role, skill: 70, loyalty: 70, cut: 15, since: 30 });
  ug(c).crew = [need("driver"), need("muscle"), need("hacker"), need("lookout")];
  ok(scoreBlock(c, SCORES[0]) === null && scoreBlock(c, SCORES[3]) === null, "a full crew unlocks the vault");
  const thin = adult(); ug(thin).rep = 80; ug(thin).crew = [need("driver"), need("lookout"), need("fixer"), need("muscle")];
  ok(/hacker/.test(scoreBlock(thin, SCORES[3]) ?? ""), "the vault needs a hacker");
  let wins = 0, busts = 0, partial = 0;
  for (const def of SCORES) {
    for (let i = 0; i < 80; i++) {
      const a = adult(); ug(a).rep = 80; a.stats.smarts = 80; a.money = 5e5;
      ug(a).crew = [need("driver"), need("muscle"), need("hacker"), need("lookout")];
      const ev = startScore(a, world, def.key);
      ok(!!ev && ev.choices.length === 3, "plan has three approaches");
      const m0 = a.money; const j0 = ug(a).scores;
      play(a, ev);
      if (a.inJail) busts++; else if (ug(a).scores > j0) wins++; else partial++;
      ok(!!ug(a).jobAge, "one score a year is tracked");
      ok(startScore(a, world, def.key) === null, "can't pull two in a year");
      finite(a, "score " + def.key);
      void m0;
    }
  }
  ok(wins > 40 && busts > 20, `scores can succeed and fail: ${wins} wins / ${busts} busts / ${partial} other`);
}

// ---------------- prison life, parole, release, reentry
{
  const c = adult(); c.money = 20000;
  c.relationships.push(newPerson(c, { type: "partner", age: 29, id: "pp", level: 60 }));
  startPrison(c, 6, { harm: 3 }, false);
  ok(c.inJail && c.prison.kind === "state" && c.prison.violent && c.jailYearsLeft === 6, "state prison for six years");
  ok(c.relationships.find((r) => r.id === "pp").level < 60, "the partner feels it straight away");
  ok((c.decisions ?? []).some((d) => d.kind === "jlGang"), "the first decision is who you stand with");
  let released = false, paroled = false, years = 0;
  for (let y = 0; y < 12 && c.inJail; y++) {
    const ev = nextDecisionEvent(c, world); if (ev) play(c, ev);
    c.age++; years++; tickPrison(c, world);
    if (!c.inJail) break;
    const e = nextDecisionEvent(c, world);
    if (e && /parole hearing/.test(e.text(c, world))) paroled = true;
    if (e) play(c, e);
  }
  released = !c.inJail;
  ok(released && years <= 7, "the sentence ends: " + years + " years");
  ok(c.reentry && c.reentry.until > c.age, "release starts a reentry period");
  ok(c.money >= 0, "released with the cash they give you");
  finite(c, "after release");
  const rx = nextDecisionEvent(c, world);
  if (rx) play(c, rx);
  ok(seen.some((t) => /gate shuts/.test(t)), "release leads to the first-day decision");
  ok(reentryBlocksJob(c), "employers hold back for now");
  for (let y = 0; y < 8 && c.reentry; y++) { c.age++; tickReentry(c); }
  ok(!c.reentry, "reentry ends: " + JSON.stringify(c.reentry));
  void paroled;
}
// every prison decision, every choice
{
  const kinds = ["jlGang", "jlFight", "jlProgram", "jlContra", "jlInform", "jlLetter", "jlParole", "rxFirst"];
  for (const kind of kinds) {
    for (const gang of ["none", "member"]) {
      let n = 0;
      for (let k = 0; k < 6; k++) {
        const base = adult(); base.money = 5e4; base.relationships.push(newPerson(base, { type: "mother", age: 58, id: "mm", level: 70 }));
        startPrison(base, 8, { harm: 1 }, false); base.decisions = []; base.prison.gang = gang; ug(base).priors = 1;
        if (kind === "rxFirst") { base.inJail = false; base.prison = undefined; ug(base).rep = 30; }
        queueDecision(base, { kind });
        const ev0 = nextDecisionEvent(base, world);
        if (!ev0) continue;
        for (let i = 0; i < ev0.choices.length; i++) {
          const c2 = clone(base); const ev = nextDecisionEvent(c2, world);
          if (ev.choices[i].disabled) continue;
          play(c2, ev, i); n++;
          ok((c2.decisions ?? []).every((d) => d.kind !== kind), `${kind}[${i}] finishes its decision`);
          finite(c2, `${kind}[${i}]`);
        }
      }
      if (gang === "none") ok(n > 0, kind + " builds and resolves");
    }
  }
  // an informant's first night is different
  const i = adult(); startPrison(i, 4, { harm: 0 }, false); ug(i).informant = true; i.decisions = []; queueDecision(i, { kind: "jlGang" });
  const ev = nextDecisionEvent(i, world); ok(ev.choices.length === 2 && /protective/i.test(ev.choices[0].label), "an informant gets a different first night");
}

// ---------------- every underworld / crew decision, every choice
{
  const kinds = ["ugRaid", "ugWealth", "ugRival", "ugGuilt", "ugFamily", "ugCut", "ugBetray", "ugTrouble", "ugOffer", "ugOrder", "ugRetaliate", "ugCaught"];
  const m = (role) => ({ id: "cm1", name: "Dre Mason", role, skill: 60, loyalty: 25, cut: 12, since: 29 });
  for (const kind of kinds) {
    let n = 0;
    for (let k = 0; k < 10; k++) {
      const base = adult(); base.money = 120000;
      base.relationships.push(newPerson(base, { type: "partner", age: 29, id: "pp", level: 60 }), newPerson(base, { type: "friend", age: 28, id: "ff", level: 60 }));
      Object.assign(ug(base), { dirty: 60000, heat: 70, rep: 55, guilt: 60, lastCrime: "robbery", crew: [m("driver")], fugitive: kind === "ugCaught" ? { since: 28, crimeId: "robbery" } : undefined, syndicate: kind === "ugOrder" ? { name: "The Harbour Collective", since: 28, standing: 10 } : undefined, informant: kind === "ugRetaliate", snitchedAge: 27 });
      base.under.fronts.push({ type: "bar", name: "The Anchor", since: 28, capacity: 90000 });
      base.decisions = [];
      queueDecision(base, { kind, relId: "pp", data: { id: "cm1", crimeId: "robbery" } });
      const ev0 = nextDecisionEvent(base, world);
      if (!ev0) continue;
      for (let i = 0; i < ev0.choices.length; i++) {
        const c2 = clone(base); const ev = nextDecisionEvent(c2, world);
        if (ev.choices[i].disabled) continue;
        play(c2, ev, i); n++;
        ok((c2.decisions ?? []).every((d) => d.kind !== kind), `${kind}[${i}] finishes its decision`);
        finite(c2, `${kind}[${i}]`);
      }
    }
    ok(n > 0, kind + " builds and resolves");
  }
}

// ---------------- laying low and going straight
{
  const c = adult(); ug(c).heat = 70; ug(c).rep = 40; ug(c).crew = [{ id: "a", name: "A B", role: "driver", skill: 50, loyalty: 60, cut: 12, since: 29 }];
  ok(layLow(c).ok && ug(c).lowUntil === c.age + 2, "lay low for two years");
  const h = ug(c).heat; c.age++; tickUnderworld(c, world); ok(ug(c).heat <= h - 20, "laying low cools you down fast: " + h + " -> " + ug(c).heat);
  ok(goStraight(c).ok && ug(c).crew.length === 0 && ug(c).cleanSince === c.age, "going straight clears the crew");
  const f = adult(); ug(f).fugitive = { since: 29 }; ok(!goStraight(f).ok, "can't go straight with a warrant out");
  const s = adult(); s.money = 500; ug(s).syndicate = { name: "X", since: 28, standing: 5 }; ok(!goStraight(s).ok, "leaving a syndicate costs money");
}

// ---------------- whole criminal lives
let lives = 0, jailed = 0, scores = 0, released = 0, fugitives = 0, errors = 0, deaths = 0, syn = 0, informed = 0, flips = 0;
for (let i = 0; i < N; i++) {
  try {
    const c = createCharacter("L" + i, "Crook", i % 2 ? "male" : "female", ["us", "uk", "brazil", "nigeria"][i % 4], undefined, { birthCity: i % 4 ? undefined : "us-austin" });
    lives++;
    const w = createInitialWorldState();
    const wasJailed = { v: false };
    for (let y = 0; y < 85 && c.alive; y++) {
      const res = ageUp(c, w);
      if (!c.alive) { deaths++; break; }
      let ev = res.pendingEvent ?? nextDecisionEvent(c, w), g = 0;
      while (ev && g++ < 25) {
        const opts = (ev.choices ?? []).map((ch, idx) => ({ ch, idx })).filter((o) => !o.ch.disabled);
        if (!opts.length) break;
        ev = resolveEvent(c, w, ev, opts[Math.floor(Math.random() * opts.length)].idx);
      }
      c.notices = [];
      if (c.age === 22 && !c.job) c.job = { title: "Clerk", salary: 28000 + (i % 6) * 12000, kind: "fulltime", years: 0, company: { name: "Acme" }, perf: 60 };
      if (c.inJail) { wasJailed.v = true; }
      if (wasJailed.v && !c.inJail) { released++; wasJailed.v = false; }
      // a career criminal: something every year once they're 16, bigger things as the name grows
      if (c.age >= 16 && !c.inJail && Math.random() < 0.8) {
        const u = ug(c);
        if (u.crew.length < crewLimit(c) && Math.random() < 0.4) { const p = recruitPool(c)[0]; if (p) recruit(c, p.id); }
        if (c.age >= 24 && Math.random() < 0.5) {
          const def = [...SCORES].reverse().find((s) => !scoreBlock(c, s));
          if (def) { const e = startScore(c, w, def.key); if (e) { const j0 = u.scores; play(c, e); if (u.scores > j0) scores++; } }
        }
        if (!c.inJail) { const pool = CRIMES.filter((cr) => !crimeBlock(c, cr)); if (pool.length) { const e = commitCrime(c, pool[Math.floor(Math.random() * pool.length)].id, w); if (e) play(c, e); } }
        if (!c.inJail && u.dirty > 30000 && Math.random() < 0.4) { if (u.fronts.length === 0 && c.money > 200000) buyFront(c, "carwash"); launder(c, u.fronts.length ? "front" : "gamble", u.dirty); }
        if (!c.inJail && u.heat > 70 && Math.random() < 0.4) layLow(c);
        if (!c.inJail && u.heat > 40 && Math.random() < 0.02 && !u.fugitive) goStraight(c);
      }
      const bad = []; chk(c, "c", bad); if (bad.length) throw new Error("NaN at " + bad[0]);
      if (c.under) { const u = c.under; if (u.heat < 0 || u.heat > 100 || u.rep < 0 || u.rep > 100 || u.guilt < 0 || u.guilt > 100) throw new Error("meter out of range " + JSON.stringify({ h: u.heat, r: u.rep, g: u.guilt })); if (u.dirty < 0) throw new Error("negative dirty"); }
    }
    if (c.under?.arrests > 0 || c.criminalRecord) jailed++;
    if (c.under?.fugitive) fugitives++;
    if (c.under?.syndicate) syn++;
    if (c.under?.informant) informed++;
    if ((c.under?.timeServed ?? 0) > 0) flips++;
  } catch (e) { errors++; if (errors < 4) console.log("ERR", e.message, (e.stack ?? "").split("\n").slice(1, 4).join(" | ")); }
}
ok(errors === 0, "no exceptions in whole lives: " + errors);
console.log({ lives, withRecord: jailed, scoresPulled: scores, released, timeServedLives: flips, endedFugitive: fugitives, syndicate: syn, informants: informed, deaths });
console.log(fails === 0 ? "ALL CLEAN" : `${fails} FAILURES`);
process.exit(fails ? 1 : 0);
