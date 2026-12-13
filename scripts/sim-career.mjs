// A working life over the years: the place (boss, mentor, rival, how you feel, burnout, hours), the
// stories it puts in front of you, what they do to the people at home, and whether what you DO about it matters.
// node --import ./scripts/register-ts.mjs scripts/sim-career.mjs 120
import { createCharacter, ageUp, resolveEvent } from "./../src/engine/lifeEngine.ts";
import { createInitialWorldState } from "./../src/engine/worldState.ts";
import { nextDecisionEvent } from "./../src/engine/decisionQueue.ts";
import { newPerson, refreshCoworkers } from "./../src/engine/people.ts";
import { companyFor } from "./../src/data/companies.ts";
import { takeTimeOff, flexEvent } from "./../src/engine/workLife.ts";
import { ensureWorkplace, weeklyHours, bossOf, satWord } from "./../src/engine/workplace.ts";
import "./../src/data/arcs/index.ts";

const N = Number(process.argv[2] ?? 120);
let exceptions = 0, fails = 0;
const chk = (o, path, out) => { if (typeof o === "number" && !Number.isFinite(o)) out.push(path); else if (o && typeof o === "object") for (const k of Object.keys(o)) chk(o[k], path + "." + k, out); };
const bad = (t) => typeof t === "string" && /undefined|NaN|\[object|\{he\}|\{she\}|\{him\}|\{his\}|\{He\}|\{They\}|\{n\}|\$\{/.test(t);
const S = { sat: [], burnHi: 0, workerYears: 0, badText: 0, popups: 0, kinds: {}, badLink: 0, teen: 0, lives: 0, leave: 0 };
const POLICIES = ["attentive", "passive", "random", "careless"];
const R = Object.fromEntries(POLICIES.map((p) => [p, { n: 0, burn: 0, sat: 0, rung: 0, salary: 0, fired: 0, laid: 0, burnouts: 0, walked: 0, switched: 0, years: 0, rep: 0, married: 0 }]));
const FIELDS = ["Office & Admin", "Tech", "Healthcare", "Retail & Service", "Finance & Business", "Public Service", "Logistics", "Education & Care"];

function drive(c, w, ev, policy) {
  let g = 0;
  while (ev && g++ < 30) {
    S.popups++;
    const kind = ["wkpromo", "wkcontest", "wkoffer", "wkrestless", "wkburnout", "wkwarning", "wkleave", "wkboss", "wkmentor", "wkrival", "wkclash", "wkreorg", "wkreview", "wkflex"].find((k) => (ev.id ?? "").startsWith(k)) ?? "other";
    S.kinds[kind] = (S.kinds[kind] ?? 0) + 1;
    const t0 = ev.text?.(c, w); if (bad(t0)) { S.badText++; console.log("BAD TEXT:", kind, t0); }
    const o = (ev.choices ?? []).map((ch, idx) => ({ ch, idx })).filter((x) => !x.ch.disabled);
    if (!o.length) break;
    const good = o.filter((x) => x.ch.tone === "good");
    const pick = policy === "attentive" ? (good[0] ?? o[0]) : policy === "passive" ? o[0] : policy === "careless" ? o[o.length - 1] : o[Math.floor(Math.random() * o.length)];
    const next = resolveEvent(c, w, ev, pick.idx);
    const t = pick.ch.resultText?.(c, w); if (bad(t)) { S.badText++; console.log("BAD RESULT:", kind, t); }
    ev = next;
  }
}

// a teen has no workplace
{
  const c = createCharacter("P", "T", "female", "us"); c.age = 16; c.job = { title: "Cashier", salary: 12000, kind: "parttime", minAge: 16 };
  const w = createInitialWorldState(); ageUp(c, w);
  if (c.job?.wp) { S.teen++; console.log("TEEN WORKPLACE"); }
}

for (let i = 0; i < N; i++) {
  const policy = process.env.POLICY ?? POLICIES[i % 4];
  const c = createCharacter("P", "Test", i % 2 ? "female" : "male", "us");
  const w = createInitialWorldState();
  const field = FIELDS[i % FIELDS.length];
  c.age = 23 + (i % 5); c.money = 8000; c.yearLog = []; c.educationStage = "graduated";
  c.job = { title: "Analyst", baseTitle: "Analyst", field, salary: 42000, kind: "fulltime", minAge: 18, hours: i % 3 === 0 ? 50 : 40, rung: 0, perf: 60, rapport: 50, since: c.age, company: companyFor(field, "us", `sim${i}`, "Analyst") };
  c.jobHistory = [{ title: "Analyst", company: c.job.company.name, from: c.age, to: -1 }];
  refreshCoworkers(c);
  if (i % 2 === 0) {
    c.relationships = c.relationships.filter((r) => r.type !== "partner");
    const mate = newPerson(c, { type: "partner", age: c.age + 1 }); mate.level = 68; mate.married = i % 4 === 0; mate.met = c.age - 3; c.relationships.push(mate);
    if (i % 4 === 0) { const kid = newPerson(c, { type: "child", age: 3 }); kid.coParent = mate.id; c.relationships.push(kid); }
  }
  S.lives++;
  const rec = R[policy]; rec.n++;
  let worked = 0, sumBurn = 0, sumSat = 0;
  try {
    for (let y = 0; y < 34 && c.alive && c.age < 62; y++) {
      if (policy === "attentive" && c.job) {
        const wk = c.work;
        if (wk && wk.burn >= 50) takeTimeOff(c, w);
        if (wk && wk.burn >= 60) c.workMode = "steady";
        const wp = ensureWorkplace(c);
        if (wp && wp.sat < 45 && weeklyHours(c) >= 46 && !wp.flex) { const ev = flexEvent(c); if (ev) drive(c, w, ev, "attentive"); }
      }
      if (c.money < 4000) c.money = 4000;
      if (!c.job && !c.retired && c.age < 60) {
        // look for work again
        c.job = { title: "Analyst", baseTitle: "Analyst", field, salary: 38000, kind: "fulltime", minAge: 18, hours: 40, rung: 0, perf: 55, rapport: 50, since: c.age, company: companyFor(field, "us", `sim${i}-${c.age}`, "Analyst") };
        c.unemp = null; (c.jobHistory ??= []).push({ title: "Analyst", company: c.job.company.name, from: c.age, to: -1 }); refreshCoworkers(c);
      }
      const res = ageUp(c, w); if (!c.alive) break;
      drive(c, w, res.pendingEvent ?? nextDecisionEvent(c, w), policy);
      for (let q = 0; q < 8; q++) { const nx = nextDecisionEvent(c, w); if (!nx) break; drive(c, w, nx, policy); }
      for (const l of c.yearLog) {
        if (bad(l)) { S.badText++; console.log("BAD LOG:", l); }
        if (/You were dismissed/.test(l)) rec.fired++;
        if (/redundancies and your role/.test(l)) rec.laid++;
        if (/^You moved to /.test(l)) rec.switched++;
      }
      c.notices = [];
      const b = []; chk(c, "c", b); if (b.length) throw new Error("NaN at " + b[0]);
      const wk = c.work;
      if (wk) { for (const k of ["rep", "burn"]) if (!(wk[k] >= 0 && wk[k] <= 100)) throw new Error(`${k} out of range ${wk[k]}`); }
      if (c.job?.kind === "fulltime" && c.job.wp) {
        const wp = c.job.wp; worked++; sumBurn += wk.burn; sumSat += wp.sat; S.workerYears++; S.sat.push(wp.sat); if (wk.burn >= 70) S.burnHi++;
        if (!(wp.sat >= 0 && wp.sat <= 100)) throw new Error(`sat out of range ${wp.sat}`);
        const bs = bossOf(c);
        if (wp.boss && !c.relationships.some((r) => r.id === wp.boss && r.alive)) { S.badLink++; if (S.badLink < 4) console.log("BAD BOSS LINK"); }
        if (bs === undefined && c.relationships.some((r) => r.type === "coworker" && r.alive)) { /* a workplace with colleagues but no boss is allowed after the boss leaves */ }
      }
      if (c.work?.leave) S.leave++;
    }
    rec.years += worked;
    if (worked) { rec.burn += sumBurn / worked; rec.sat += sumSat / worked; }
    rec.rung += c.job?.rung ?? 0;
    rec.salary += c.job?.salary ?? 0;
    rec.rep += c.work?.rep ?? 50;
    rec.burnouts += (c.memories ?? []).filter((m) => m.kind === "burnout").length;
    rec.walked += (c.memories ?? []).filter((m) => m.kind === "walked_out").length;
    if (c.relationships.some((r) => r.type === "partner" && r.alive && r.married)) rec.married++;
  } catch (e) { exceptions++; if (exceptions < 4) console.log("THROW", e.message, e.stack.split("\n").slice(1, 6).join(" | ")); }
}
for (const p of POLICIES) {
  const r = R[p]; const n = Math.max(1, r.n);
  console.log(`${p.padEnd(10)} lives ${r.n}: avg burn ${(r.burn / n).toFixed(0)}, sat ${(r.sat / n).toFixed(0)} (${satWord(r.sat / n)}), rung ${(r.rung / n).toFixed(1)}, salary ${Math.round(r.salary / n)}, rep ${(r.rep / n).toFixed(0)}, fired ${r.fired}, laid off ${r.laid}, burnouts ${r.burnouts}, walked out ${r.walked}, switched ${r.switched}`);
}
S.sat.sort((a, b) => a - b); const q = (p) => Math.round(S.sat[Math.floor(S.sat.length * p)] ?? 0);
console.log(`worker-years ${S.workerYears}: sat p10 ${q(0.1)} p25 ${q(0.25)} p50 ${q(0.5)} p75 ${q(0.75)} p90 ${q(0.9)}; burn>=70 in ${Math.round(100 * S.burnHi / Math.max(1, S.workerYears))}% of years`);
console.log(`popups ${S.popups}, kinds ${JSON.stringify(S.kinds)}`);
console.log(`bad text ${S.badText}, bad boss links ${S.badLink}, teen workplaces ${S.teen}, leave-years ${S.leave}, exceptions ${exceptions}`);
if (exceptions) fails++;
if (S.badText) fails++;
if (S.teen) fails++;
if (S.badLink) fails++;
if (N >= 90) {
  const a = R.attentive, p = R.passive;
  if (a.burn / Math.max(1, a.n) >= p.burn / Math.max(1, p.n) - 3) { console.log(`LOOKING AFTER YOURSELF DOESN'T MATTER: burn attentive ${(a.burn / a.n).toFixed(0)} vs passive ${(p.burn / p.n).toFixed(0)}`); fails++; }
  for (const k of ["wkpromo", "wkboss", "wkoffer", "wkclash"]) if (!Object.keys(S.kinds).some((x) => x.startsWith(k))) { console.log("NEVER SAW", k); fails++; }
}
process.exit(fails ? 1 : 0);
