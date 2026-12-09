// The long game (v2.20): tax season, audits, retirement outlook/drawdown/nudges, family money, estates.
// node --import ./scripts/register-ts.mjs scripts/sim-planning.mjs 200
import { createCharacter, ageUp, resolveEvent, totalNetWorth } from "./../src/engine/lifeEngine.ts";
import { createInitialWorldState } from "./../src/engine/worldState.ts";
import { nextDecisionEvent, queueDecision } from "./../src/engine/decisionQueue.ts";
import { tickTaxSeason, filingOptions, retirementOutlook, tickRetirementLife, tapRetirement } from "./../src/engine/planning.ts";
import { tapFund } from "./../src/engine/finance.ts";
import { settleEstate, setWill, tickFamilyMoney } from "./../src/engine/estate.ts";
import { newPerson } from "./../src/engine/people.ts";

const N = Number(process.argv[2] ?? 200);
const REGIONS = ["us", "uk", "nigeria", "japan", "brazil", "canada", "australia", "germany", "france", "india", "mexico", "southkorea"];
let fails = 0;
const ok = (cond, msg) => { if (!cond) { console.log("FAIL:", msg); fails++; } };
const chk = (o, path, out) => { if (typeof o === "number" && !Number.isFinite(o)) out.push(path); else if (o && typeof o === "object") for (const k of Object.keys(o)) chk(o[k], path + "." + k, out); };
const world = createInitialWorldState();

function adult(age = 40, money = 30000) {
  const c = createCharacter("P", "Test", "female", "us");
  c.age = age; c.money = money; c.yearLog = []; c.fullLog = []; c.creditScore = 700;
  c.budget = { age, income: 60000, tax: 14000, rent: 12000, living: 9000, upkeep: 0 };
  c.residence = { city: "us-austin", housing: "rent", since: 28, rentKey: "onebed", rent: 12000 };
  c.job = { title: "Manager", salary: 80000, years: 5, company: { name: "X" }, kind: "fulltime" };
  return c;
}
const withRel = (c, type, age, level = 60) => { const p = newPerson(c, { type, age, level }); c.relationships.push(p); return p; };

// ---------- 1. taxes ----------
{
  const c = adult(); tickTaxSeason(c);
  ok((c.decisions ?? []).some((d) => d.kind === "txFile"), "tax season queues a filing decision");
  const o = filingOptions(c, 14000);
  ok(o.fudge > o.accountant.refund && o.accountant.refund > o.standard, "options are ordered by payoff");
  const low = adult(); low.budget.tax = 600; tickTaxSeason(low);
  ok(!(low.decisions ?? []).some((d) => d.kind === "txFile"), "tiny tax bills are just refunded");
  // a padded return can be audited
  let audited = 0;
  for (let i = 0; i < 400; i++) { const x = adult(); x.age = 41; x.audit = { age: 40, refund: 5000 }; x.budget.tax = 0; tickTaxSeason(x); if ((x.decisions ?? []).some((d) => d.kind === "txAudit")) audited++; }
  ok(audited > 40 && audited < 220, "audit odds sensible " + audited + "/400");
}

// ---------- 2. retirement ----------
{
  const c = adult(30); c.retirement = { balance: 5000, contributionRate: 0.02 };
  const o1 = retirementOutlook(c, world);
  const d = adult(30); d.retirement = { balance: 5000, contributionRate: 0.15 };
  const o2 = retirementOutlook(d, world);
  ok(o2.projected > o1.projected, "saving more projects more");
  ok(["Comfortable", "On track", "Behind", "Far behind"].includes(o1.status), "status word");
  // retirees live off the pot
  const r = adult(70, 200); r.job = null; r.retired = true; r.retirement = { balance: 90000, contributionRate: 0 };
  tapFund(r, 5000);
  ok(r.money >= 5000 && r.retirement.balance < 90000, "a retiree draws savings before missing a payment");
  const w = adult(50, 100); w.retirement = { balance: 90000, contributionRate: 0 };
  tapFund(w, 5000);
  ok(w.retirement.balance === 90000, "workers do not auto-draw their pot");
  // retirement nudge and the money running out
  let nudges = 0;
  for (let i = 0; i < 200; i++) { const x = adult(66); x.retired = false; tickRetirementLife(x, world); if ((x.decisions ?? []).some((q) => q.kind === "rtNudge")) nudges++; }
  ok(nudges > 20, "retire nudge appears near retirement age " + nudges);
  const broke = adult(75, 50); broke.job = null; broke.retired = true; broke.retirement = { balance: 0, contributionRate: 0 };
  tickRetirementLife(broke, world);
  ok((broke.decisions ?? []).some((q) => q.kind === "rtBroke"), "running out of money in old age raises a crisis");
}

// ---------- 3. family money and estates ----------
{
  const c = adult(45); withRel(c, "mother", 78); let care = 0;
  for (let i = 0; i < 400; i++) { const x = structuredClone(c); x.careAsked = undefined; tickFamilyMoney(x, world); if ((x.decisions ?? []).some((q) => q.kind === "fmCare")) care++; }
  ok(care > 15 && care < 120, "elderly parent asks sometimes " + care);
  const e = adult(60, 800000); withRel(e, "child", 30); withRel(e, "child", 28); withRel(e, "partner", 58);
  settleEstate(e, 800000);
  ok(e.estate && e.estate.lines.length === 2 && e.estate.tax === 0, "estate to children, no tax under the threshold");
  const rich = adult(80, 5_000_000); withRel(rich, "child", 50); setWill(rich, "split"); settleEstate(rich, 5_000_000);
  ok(rich.estate.tax > 0 && rich.estate.charity > 0 && (rich.givingTotal ?? 0) > 0, "big estate pays tax and splits to charity");
  const alone = adult(80, 100000); settleEstate(alone, 100000);
  ok(alone.estate.charity === 100000, "no heirs: it goes to charity");
}

// ---------- 4. every decision choice ----------
const KINDS = {
  txFile: () => ({ paid: 9000 }),
  txAudit: () => ({ refund: 6000 }),
  rtNudge: (c) => { c.age = 65; },
  rtBroke: (c) => { c.age = 76; c.job = null; c.retired = true; c.home = { name: "Old House", value: 150000, mortgageBalance: 0, yearlyPayment: 0 }; c.residence = { city: "us-austin", housing: "own", since: 40 }; withRel(c, "child", 45); },
  fmCare: (c) => { const p = withRel(c, "father", 80); withRel(c, "sibling", 42); return undefined; },
  fmBoomerang: (c) => { const k = withRel(c, "child", 24); },
};
for (const [kind, setup] of Object.entries(KINDS)) {
  const probe = adult(45, 90000);
  const data = setup(probe);
  const relId = kind === "fmCare" ? probe.relationships.find((r) => r.type === "father")?.id : kind === "fmBoomerang" ? probe.relationships.find((r) => r.type === "child")?.id : undefined;
  queueDecision(probe, { kind, data, relId });
  const ev = nextDecisionEvent(probe, world);
  if (!ev) { console.log("NO EVENT", kind); fails++; continue; }
  try { ev.text(probe, world); } catch (e) { console.log("TEXT THROW", kind, e.message); fails++; }
  for (let i = 0; i < ev.choices.length; i++) for (let rep = 0; rep < 30; rep++) {
    const c = structuredClone(probe);
    const e2 = nextDecisionEvent(c, world);
    try {
      const ch = e2.choices[i];
      if (ch.disabled) break;
      ch.effect(c, world);
      const t = ch.resultText?.(c, world);
      if (typeof t !== "string" || !t) { console.log("EMPTY RESULT", kind, i); fails++; break; }
      const bad = []; chk(c, "c", bad); if (bad.length) { console.log("NaN", kind, i, bad[0]); fails++; }
      if ((c.decisions ?? []).length) { console.log("DECISION NOT FINISHED", kind, i); fails++; break; }
    } catch (e) { console.log("THROW", kind, i, e.message, (e.stack.split("\n")[1] ?? "").trim()); fails++; break; }
  }
}
console.log(fails ? `direct tests: ${fails} failures` : "direct tests: rules and every decision choice ran clean");

// ---------- 5. whole lives ----------
const stats = { lives: 0, exceptions: 0, filings: 0, audits: 0, nudges: 0, broke: 0, care: 0, boomerang: 0, died: 0, estates: 0, retiredLives: 0, ranOut: 0 };
const errs = new Map();
for (let i = 0; i < N; i++) {
  const c = createCharacter("S" + i, "P", ["male", "female"][i % 2], REGIONS[i % 12]);
  const w = createInitialWorldState();
  stats.lives++;
  try {
    for (let y = 0; y < 100 && c.alive; y++) {
      const res = ageUp(c, w);
      if (!c.alive) { stats.died++; if (c.estate) stats.estates++; break; }
      let ev = res.pendingEvent ?? nextDecisionEvent(c, w);
      let g = 0;
      while (ev && g++ < 20) {
        const id = ev.id ?? "";
        if (/^txfile/.test(id)) stats.filings++; if (/^txaudit/.test(id)) stats.audits++; if (/^rtnudge/.test(id)) stats.nudges++;
        if (/^rtbroke/.test(id)) stats.broke++; if (/^fmcare/.test(id)) stats.care++; if (/^fmboom/.test(id)) stats.boomerang++;
        const opts = (ev.choices ?? []).map((ch, idx) => ({ ch, idx })).filter((x) => !x.ch.disabled);
        if (!opts.length) break;
        ev = resolveEvent(c, w, ev, opts[Math.floor(Math.random() * opts.length)].idx);
      }
      c.notices = [];
      if (c.age === 22 && !c.job) c.job = { title: "Clerk", salary: 28000 + (i % 6) * 14000, kind: "fulltime", years: 0, company: { name: "Acme" }, perf: 60 };
      if (c.age > 30 && c.age < 60 && !c.retirement?.contributionRate && i % 2 === 0) c.retirement = { balance: c.retirement?.balance ?? 0, contributionRate: 0.08 };
      const bad = []; chk(c, "c", bad); if (bad.length) throw new Error("NaN at " + bad[0]);
    }
    if (c.retired) stats.retiredLives++;
  } catch (e) { stats.exceptions++; const k = e.message + " @ " + (e.stack.split("\n")[1] ?? "").trim(); errs.set(k, (errs.get(k) ?? 0) + 1); }
}
console.log(stats);
for (const [k, v] of errs) console.log(v, "x", k);
console.log(stats.exceptions || fails ? "FAILURES" : "ALL CLEAN");
