// Places & Wheels (v2.18): cars and homes that matter. Rules checked directly, every decision choice run, then whole lives.
// node --import ./scripts/register-ts.mjs scripts/sim-places.mjs 200
import { createCharacter, ageUp, resolveEvent } from "./../src/engine/lifeEngine.ts";
import { createInitialWorldState } from "./../src/engine/worldState.ts";
import { nextDecisionEvent, queueDecision } from "./../src/engine/decisionQueue.ts";
import { buyCar, sellCar, canFinanceCar, carLoanTerms } from "./../src/engine/assets.ts";
import { tickCar, commuteFactor, insuranceCost, serviceCar, serviceCost, transitOf, condLabel } from "./../src/engine/car.ts";
import { tickDebt } from "./../src/engine/debt.ts";
import { tickHousing, renovate, renovateCheck, spaceHave, spaceNeed, spaceLabel, ownRunningCost } from "./../src/engine/housing.ts";
import { buyHome } from "./../src/engine/assets.ts";
import { afterBuyHome } from "./../src/engine/location.ts";
import { CAR_LISTINGS } from "./../src/data/assets.ts";

const N = Number(process.argv[2] ?? 200);
const REGIONS = ["us", "uk", "nigeria", "japan", "brazil", "canada", "australia", "germany", "france", "india", "mexico", "southkorea"];
let fails = 0;
const ok = (cond, msg) => { if (!cond) { console.log("FAIL:", msg); fails++; } };
const chk = (o, path, out) => { if (typeof o === "number" && !Number.isFinite(o)) out.push(path); else if (o && typeof o === "object") for (const k of Object.keys(o)) chk(o[k], path + "." + k, out); };
const world = createInitialWorldState();
const sedan = CAR_LISTINGS[1];

function adult(score = 700, money = 60000) {
  const c = createCharacter("P", "Test", "female", "us");
  c.age = 30; c.money = money; c.yearLog = []; c.creditScore = score; c.fullLog = [];
  c.budget = { age: 30, income: 40000, tax: 0, rent: 0, living: 0, upkeep: 0 };
  c.residence = { city: "us-austin", housing: "rent", since: 28, rentKey: "studio", rent: 12000 };
  return c;
}

// ---------- 1. cars ----------
{
  const c = adult(700, 60000);
  ok(buyCar(c, sedan, false) && c.car && c.money === 60000 - sedan.price, "buy outright");
  const v0 = c.car.value, ins = insuranceCost(c);
  ok(ins > 0, "insurance costs money " + ins);
  tickCar(c);
  ok(c.car.value < v0, "car depreciates");
  ok(c.car.cond < 95, "car wears");
  const cond = c.car.cond; c.money = 5000;
  ok(serviceCar(c) && c.car.cond > cond, "service restores condition");
  ok(!serviceCar(c), "one service a year");
  const m = c.money;
  sellCar(c);
  ok(!c.car && c.money > m, "sell car");
  const y = adult(700, 100000); y.age = 21;
  buyCar(y, sedan, false);
  const old = adult(700, 100000); old.age = 40; buyCar(old, sedan, false);
  ok(insuranceCost(y) > insuranceCost(old), "young drivers pay more");
}
{
  // finance
  const c = adult(700, 5000);
  const t = carLoanTerms(c, sedan);
  ok(canFinanceCar(c, sedan).ok, "can finance with 10% down");
  ok(buyCar(c, sedan, true) && c.car, "financed purchase");
  const loan = c.loans.find((l) => l.collateral === "car");
  ok(!!loan && loan.balance === t.total, "auto loan created");
  ok(!canFinanceCar(c, sedan).ok, "one car loan at a time");
  // sell: loan is settled from proceeds
  const cash = c.money;
  sellCar(c);
  ok(!c.car, "car sold");
  ok(!c.loans.find((l) => l.collateral === "car"), "loan collateral cleared after sale");
  ok(c.money >= cash - 1, "never pays out less than nothing");
  ok(!canFinanceCar(adult(500, 50000), sedan).ok, "bad credit refused car loan");
}
{
  // repossession
  const c = adult(650, 100);
  buyCar(adult(), sedan, false);
  c.car = { name: "New Sedan", value: 15000, bought: 28, paid: 22000, cond: 70 };
  c.loans = [{ id: "A", kind: "auto", name: "Sedan loan", balance: 20000, apr: 0.08, minPayment: 5000, collateral: "car" }];
  c.money = -2000;
  tickDebt(c); tickDebt(c);
  ok(c.car === null || c.car === undefined, "car repossessed after missed payments");
}
{
  // commute
  const c = adult(); c.job = { title: "Clerk", salary: 30000, years: 1, company: "X" };
  const f = commuteFactor(c);
  ok(f <= 1 && f >= 0.89, "commute factor sane " + f);
  c.car = { name: "Used Sedan", value: 5000, cond: 60 };
  ok(commuteFactor(c) === 1, "a car removes the commute penalty");
  ok(["good", "fair", "poor"].includes(transitOf(c)), "transit tier");
  ok(condLabel(10) === "Falling apart" && condLabel(90) === "Excellent", "condition labels");
}

// ---------- 2. housing ----------
{
  const c = adult();
  ok(spaceNeed(c) === 1, "single person needs 1");
  c.relationships.push({ id: "p1", type: "partner", name: "Sam", alive: true, level: 80, married: true, age: 30, gender: "male" });
  ok(spaceNeed(c) === 2, "couple needs 2");
  ok(spaceHave(c) === 1, "studio is 1");
  ok(spaceLabel(c)?.tone === "tight", "studio is cramped for a couple");
  const hap = c.stats.happiness = 50; const log0 = c.yearLog.length;
  tickHousing(c);
  ok(c.stats.happiness < hap, "cramped hurts mood");
  ok(c.yearLog.length >= log0, "log intact");
}
{
  const c = adult(750, 200000);
  ok(buyHome(c, { name: "Starter Home", price: 100000, minAge: 18 }), "buy home");
  c.residence = { city: "us-austin", housing: "own", since: 30 };
  const h = c.stats.happiness = 50;
  tickHousing(c);
  ok(c.stats.happiness > h, "owning gives stability");
  ok(ownRunningCost(100000) > 1000, "running cost " + ownRunningCost(100000));
  const v = c.home.value, m = c.money;
  ok(renovateCheck(c).ok, "can renovate");
  ok(renovate(c) && c.home.value > v && c.money < m, "renovate raises value and costs money");
  ok(!renovateCheck(c).ok, "not twice in a row");
  c.home.damage = 1;
  c.money = 100000;
  let hit = 0;
  for (let i = 0; i < 40; i++) { const d = structuredClone(c); d.home.damage = 1; tickHousing(d); if (!d.home.damage) hit++; }
  ok(hit > 0, "bodged repair eventually gives way");
}

// ---------- 3. every decision choice ----------
const KINDS = { eCarBreak: (c) => { c.car = { name: "New Sedan", value: 12000, cond: 20, bought: 25, paid: 22000 }; }, eCarCrash: (c) => { c.car = { name: "SUV", value: 20000, cond: 70, bought: 25, paid: 35000 }; },
  hLeak: (c) => { c.residence = { city: "us-austin", housing: "own", since: 25 }; c.home = { name: "Starter Home", value: 150000, mortgageBalance: 0, yearlyPayment: 0 }; return { v: "leak" }; },
  hLeakStorm: (c) => { c.residence = { city: "us-austin", housing: "own", since: 25 }; c.home = { name: "Starter Home", value: 150000, mortgageBalance: 0, yearlyPayment: 0 }; return { v: "storm" }; },
  hRent: (c) => { c.residence = { city: "us-austin", housing: "rent", since: 25, rentKey: "twobed", rent: 18000 }; } };
for (const [name, setup] of Object.entries(KINDS)) {
  const kind = name.replace("Storm", "");
  const probe = adult(700, 40000);
  const data = setup(probe);
  queueDecision(probe, { kind, data });
  const ev = nextDecisionEvent(probe, world);
  if (!ev) { console.log("NO EVENT", name); fails++; continue; }
  try { ev.text(probe, world); } catch (e) { console.log("TEXT THROW", name, e.message); fails++; }
  for (let i = 0; i < ev.choices.length; i++) for (let rep = 0; rep < 30; rep++) {
    const c = structuredClone(probe);
    const e2 = nextDecisionEvent(c, world);
    try {
      const ch = e2.choices[i];
      if (ch.disabled) break;
      ch.effect(c, world);
      const t = ch.resultText?.(c, world);
      if (typeof t !== "string" || !t) { console.log("EMPTY RESULT", name, i); fails++; break; }
      const bad = []; chk(c, "c", bad); if (bad.length) { console.log("NaN", name, i, bad[0]); fails++; }
      if ((c.decisions ?? []).length) { console.log("DECISION NOT FINISHED", name, i); fails++; break; }
    } catch (e) { console.log("THROW", name, i, e.message, (e.stack.split("\n")[1] ?? "").trim()); fails++; break; }
  }
}
console.log(fails ? `direct tests: ${fails} failures` : "direct tests: rules and every decision choice ran clean");

// ---------- 4. whole lives ----------
const stats = { lives: 0, exceptions: 0, cars: 0, finCars: 0, repo: 0, breakdowns: 0, crashes: 0, leaks: 0, hikes: 0, renovations: 0, scrapped: 0 };
const errs = new Map();
for (let i = 0; i < N; i++) {
  const c = createCharacter("S" + i, "P", ["male", "female"][i % 2], REGIONS[i % 12]);
  const w = createInitialWorldState();
  stats.lives++;
  try {
    for (let y = 0; y < 90 && c.alive; y++) {
      const res = ageUp(c, w);
      if (!c.alive) break;
      let ev = res.pendingEvent ?? nextDecisionEvent(c, w);
      let g = 0;
      while (ev && g++ < 20) {
        const id = ev.id ?? "";
        if (/^ecarbreak/.test(id)) stats.breakdowns++;
        if (/^ecarcrash/.test(id)) stats.crashes++;
        if (/^hleak/.test(id)) stats.leaks++;
        if (/^hrent/.test(id)) stats.hikes++;
        const opts = (ev.choices ?? []).map((ch, idx) => ({ ch, idx })).filter((x) => !x.ch.disabled);
        if (!opts.length) break;
        ev = resolveEvent(c, w, ev, opts[Math.floor(Math.random() * opts.length)].idx);
      }
      c.notices = [];
      if (c.age >= 18 && c.age < 75) {
        if (!c.car && Math.random() < 0.25) {
          const l = CAR_LISTINGS[Math.floor(Math.random() * 3)];
          const fin = canFinanceCar(c, l).ok && Math.random() < 0.5;
          if (buyCar(c, l, fin)) { stats.cars++; if (fin) stats.finCars++; }
        }
        if (c.car && Math.random() < 0.4) serviceCar(c);
        if (c.home && Math.random() < 0.2 && renovate(c)) stats.renovations++;
        if (!c.home && c.money > 30000 && Math.random() < 0.3 && buyHome(c, { name: "Starter Home", price: 100000, minAge: 18 })) afterBuyHome(c);
      }
      
      const bad = []; chk(c, "c", bad); if (bad.length) throw new Error("NaN at " + bad[0]);
    }
  } catch (e) { stats.exceptions++; const k = e.message + " @ " + (e.stack.split("\n")[1] ?? "").trim(); errs.set(k, (errs.get(k) ?? 0) + 1); }
}
stats.repo = 0;
console.log(stats);
for (const [k, v] of errs) console.log(v, "x", k);
console.log(stats.exceptions || fails ? "FAILURES" : "ALL CLEAN");
