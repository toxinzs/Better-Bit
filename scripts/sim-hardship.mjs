// Hard Times & Safety Nets (v2.19): money worries, the rainy-day fund, surprise bills, life on the street.
// node --import ./scripts/register-ts.mjs scripts/sim-hardship.mjs 200
import { createCharacter, ageUp, resolveEvent, totalNetWorth } from "./../src/engine/lifeEngine.ts";
import { createInitialWorldState } from "./../src/engine/worldState.ts";
import { nextDecisionEvent, queueDecision } from "./../src/engine/decisionQueue.ts";
import { worryTarget, worryWord, depositFund, withdrawFund, setAutoSave, cushionMonths, fundTarget, tickHardship } from "./../src/engine/hardship.ts";
import { tickDebt } from "./../src/engine/debt.ts";
import { tickStreet, streetAct, streetActionCheck, setSleep, startStreet, canSleep } from "./../src/engine/street.ts";
import { canApply } from "./../src/engine/jobs.ts";

const N = Number(process.argv[2] ?? 200);
const REGIONS = ["us", "uk", "nigeria", "japan", "brazil", "canada", "australia", "germany", "france", "india", "mexico", "southkorea"];
let fails = 0;
const ok = (cond, msg) => { if (!cond) { console.log("FAIL:", msg); fails++; } };
const chk = (o, path, out) => { if (typeof o === "number" && !Number.isFinite(o)) out.push(path); else if (o && typeof o === "object") for (const k of Object.keys(o)) chk(o[k], path + "." + k, out); };
const world = createInitialWorldState();

function adult(money = 20000) {
  const c = createCharacter("H", "Test", "female", "us");
  c.age = 30; c.money = money; c.yearLog = []; c.fullLog = []; c.creditScore = 680;
  c.budget = { age: 30, income: 40000, tax: 0, rent: 12000, living: 9000, upkeep: 0 };
  c.residence = { city: "us-austin", housing: "rent", since: 28, rentKey: "studio", rent: 12000 };
  c.job = { title: "Clerk", salary: 32000, years: 1, company: { name: "X" } };
  return c;
}

// ---------- 1. worry ----------
{
  const rich = adult(500000), broke = adult(-300), mid = adult(6000);
  ok(worryTarget(rich).score < worryTarget(mid).score, "a big cushion worries you less than a thin one");
  ok(worryTarget(mid).score < worryTarget(broke).score, "being overdrawn is the worst");
  const jobless = adult(2000); jobless.job = null; jobless.budget.income = 0;
  ok(worryTarget(jobless).score > worryTarget(adult(2000)).score, "no income adds worry");
  ok(["Calm", "Steady", "Uneasy", "Heavy", "Sleepless"].includes(worryWord(50)), "worry word");
  // effects land
  const c = adult(-500); c.worry = 80; const h0 = c.stats.happiness = 60;
  tickHardship(c, world);
  ok(c.stats.happiness < h0, "worry costs happiness");
  ok(c.worry >= 50, "worry persists " + c.worry);
  const calm = adult(300000); calm.worry = 5; calm.stats.happiness = 50; calm.stress = 40;
  tickHardship(calm, world);
  ok(calm.stats.happiness >= 50, "a cushion gives peace of mind");
}

// ---------- 2. the fund ----------
{
  const c = adult(10000);
  ok(!depositFund(c, 20000), "cannot deposit more than you have");
  ok(depositFund(c, 4000) && c.fund.balance === 4000 && c.money === 6000, "deposit");
  ok(withdrawFund(c, 1500) && c.fund.balance === 2500 && c.money === 7500, "withdraw");
  setAutoSave(c, 50); ok(c.fund.auto === 20, "auto capped at 20%");
  ok(cushionMonths(c) > 0 && fundTarget(c) > 0, "cushion and target");
  const nw0 = totalNetWorth(c, world);
  ok(nw0 >= c.money + c.fund.balance - 1, "fund counts in net worth");
}
{
  // the fund catches a missed payment
  const c = adult(100);
  c.fund = { balance: 5000, auto: 0 };
  c.loans = [{ id: "L", kind: "personal", name: "Loan", balance: 4000, apr: 0.1, minPayment: 2000 }];
  tickDebt(c);
  ok((c.loans[0].missed ?? 0) === 0, "fund prevents a missed payment");
  ok(c.fund.balance < 5000, "fund was drawn");
  const d = adult(100);
  d.loans = [{ id: "L", kind: "personal", name: "Loan", balance: 4000, apr: 0.1, minPayment: 2000 }];
  tickDebt(d);
  ok((d.loans[0].missed ?? 0) === 1, "no fund: the payment is missed");
  // auto-save
  const e = adult(30000); e.fund = { balance: 0, auto: 10 };
  tickHardship(e, world);
  ok(e.fund.balance > 0, "auto-save moves money");
}

// ---------- 3. the street ----------
{
  const c = adult(50);
  c.job = null; c.residence = { city: "us-austin", housing: "homeless", since: 30 };
  tickStreet(c);
  ok(!!c.street, "street state created");
  ok(c.street.sleeps === "rough", "default is sleeping rough");
  c.stats.health = 80;
  tickStreet(c);
  ok(c.stats.health < 80, "sleeping rough hurts");
  ok(!canSleep(c, "car").ok, "no car, no car-sleeping");
  c.street.id = false;
  ok(!canApply(c, { job: { title: "Cashier", kind: "parttime", company: { name: "Shop" } } }).ok, "no ID, no applications");
  c.money = 500;
  let got = false; for (let i = 0; i < 12 && !got; i++) { got = streetAct(c, "id").ok; }
  ok(got && c.street.id, "ID can be replaced");
  const before = c.money; ok(streetAct(c, "labour").ok && c.money > before, "day labour pays");
  ok(!streetActionCheck(c, "labour").ok, "one labour a year");
  ok(streetAct(c, "food").ok, "food bank");
  ok(!streetActionCheck(c, "waitlist").ok, "waitlist needs contact");
  let met = false; for (let i = 0; i < 12 && !met; i++) met = streetAct(c, "outreach").ok;
  ok(met && streetAct(c, "waitlist").ok && c.street.waitlist !== undefined, "outreach then waitlist");
  let bed = false; for (let i = 0; i < 20 && !bed; i++) { c.street.bed = undefined; bed = setSleep(c, "shelter").ok; }
  ok(bed && c.street.sleeps === "shelter", "shelter bed");
  // placement after the wait
  c.age = 34; c.street.waitlist = 30; c.decisions = []; c.money = 50; c.job = null; c.partTime = null;
  tickStreet(c);
  ok((c.decisions ?? []).some((d) => d.kind === "hsPlace"), "placement offered after a long wait");
  const ev = nextDecisionEvent(c, world);
  ev.choices[0].effect(c, world);
  ok(c.residence.housing === "rent" && c.residence.subsidy === true && !c.street, "programme room takes you off the street");
  // saving your way out
  const d = adult(9000); d.residence = { city: "us-austin", housing: "homeless", since: 30 }; startStreet(d); d.street.id = true;
  tickStreet(d);
  ok(d.residence.housing === "rent" && !d.street, "enough money and a job gets you a room");
}

// ---------- 4. every decision choice ----------
const KINDS = {
  hdBill: (c) => ({ v: ["medical", "appliance", "theft", "fine", "dental"][Math.floor(Math.random() * 5)], cost: 900 }),
  hsFriend: (c) => { c.residence = { city: "us-austin", housing: "homeless", since: 30 }; startStreet(c); c.relationships.push({ id: "f1", name: "Sam Pal", type: "friend", alive: true, level: 60, bornOffset: 0, gender: "male" }); },
  hsHelper: (c) => { c.residence = { city: "us-austin", housing: "homeless", since: 30 }; startStreet(c); },
  hsRobbed: (c) => { c.residence = { city: "us-austin", housing: "homeless", since: 30 }; startStreet(c); },
  hsCold: (c) => { c.residence = { city: "us-austin", housing: "homeless", since: 30 }; startStreet(c); },
  hsGig: (c) => { c.residence = { city: "us-austin", housing: "homeless", since: 30 }; startStreet(c); },
  hsOffer: (c) => { c.residence = { city: "us-austin", housing: "homeless", since: 30 }; startStreet(c); },
  hsPlace: (c) => { c.residence = { city: "us-austin", housing: "homeless", since: 30 }; startStreet(c); },
};
for (const [kind, setup] of Object.entries(KINDS)) {
  const probe = adult(3000);
  probe.fund = { balance: 1200, auto: 0 };
  probe.loans = [{ id: "card", kind: "creditCard", name: "Card", balance: 0, apr: 0.2, minPayment: 25, limit: 5000 }];
  const data = setup(probe);
  queueDecision(probe, { kind, data });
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
const stats = { lives: 0, exceptions: 0, bills: 0, streetLives: 0, streetYears: 0, exits: 0, placements: 0, fundSaves: 0, worryHigh: 0, worrySum: 0, adultYears: 0 };
const errs = new Map();
for (let i = 0; i < N; i++) {
  const c = createCharacter("S" + i, "P", ["male", "female"][i % 2], REGIONS[i % 12]);
  const w = createInitialWorldState();
  stats.lives++;
  const saver = i % 3 === 0, fall = i % 4 === 0;
  let wasStreet = false;
  try {
    for (let y = 0; y < 90 && c.alive; y++) {
      const res = ageUp(c, w);
      if (!c.alive) break;
      let ev = res.pendingEvent ?? nextDecisionEvent(c, w);
      let g = 0;
      while (ev && g++ < 20) {
        const id = ev.id ?? "";
        if (/^hdbill/.test(id)) stats.bills++;
        if (/^hsplace/.test(id)) stats.placements++;
        const opts = (ev.choices ?? []).map((ch, idx) => ({ ch, idx })).filter((x) => !x.ch.disabled);
        if (!opts.length) break;
        ev = resolveEvent(c, w, ev, opts[Math.floor(Math.random() * opts.length)].idx);
      }
      c.notices = [];
      if (c.age >= 18) { const k = c.job ? (c.money > 0 ? 'job+cash' : 'job+red') : 'nojob'; (stats.by ??= {})[k] ??= { n: 0, w: 0 }; stats.by[k].n++; stats.by[k].w += c.worry ?? 0; stats.adultYears++; stats.worrySum += c.worry ?? 0; if ((c.worry ?? 0) >= 65) stats.worryHigh++; }
      if (!fall && c.age === 22 && !c.job) c.job = { title: 'Clerk', salary: 30000 + (i % 5) * 9000, kind: 'fulltime', years: 0, company: { name: 'Acme' }, perf: 60 };
      if (saver && c.age >= 20 && c.age < 65 && c.money > 15000 && Math.random() < 0.5) { depositFund(c, Math.floor(c.money * 0.3)); stats.fundSaves++; }
      if (fall && c.age === 24) { c.residence = { ...(c.residence ?? {}), housing: "homeless", since: c.age, rentKey: undefined, rent: undefined }; c.job = null; c.money = 100; }
      if (c.street) {
        if (!wasStreet) { stats.streetLives++; wasStreet = true; }
        stats.streetYears++;
        for (const k of ["labour", "food", "id", "outreach", "waitlist"]) if (Math.random() < 0.7) streetAct(c, k);
        if (Math.random() < 0.4) setSleep(c, ["rough", "shelter", "couch", "car"][Math.floor(Math.random() * 4)]);
      } else if (wasStreet) { stats.exits++; wasStreet = false; }
      const bad = []; chk(c, "c", bad); if (bad.length) throw new Error("NaN at " + bad[0]);
    }
  } catch (e) { stats.exceptions++; const k = e.message + " @ " + (e.stack.split("\n")[1] ?? "").trim(); errs.set(k, (errs.get(k) ?? 0) + 1); }
}
for (const k of Object.keys(stats.by ?? {})) console.log('worry', k, stats.by[k].n, Math.round(stats.by[k].w / stats.by[k].n));
delete stats.by;
console.log({ ...stats, avgWorry: Math.round(stats.worrySum / Math.max(1, stats.adultYears)), highWorryShare: (stats.worryHigh / Math.max(1, stats.adultYears)).toFixed(2) });
for (const [k, v] of errs) console.log(v, "x", k);
console.log(stats.exceptions || fails ? "FAILURES" : "ALL CLEAN");
