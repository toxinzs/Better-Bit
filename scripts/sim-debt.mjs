// Debt with teeth (v2.17): rules checked directly, every decision choice run, then reckless and careful lives.
// node --import ./scripts/register-ts.mjs scripts/sim-debt.mjs 200
import { createCharacter, ageUp, resolveEvent } from "./../src/engine/lifeEngine.ts";
import { createInitialWorldState } from "./../src/engine/worldState.ts";
import { nextDecisionEvent, queueDecision } from "./../src/engine/decisionQueue.ts";
import { takeOutLoan, openCreditCard, tickDebt, consolidate, consolidationCheck, startCounselling, counsellingCheck, takeGarnish, payDownLoan } from "./../src/engine/debt.ts";
import { quotedApr, rateAdj, annuity } from "./../src/engine/finance.ts";
import { availablePersonalLoans, availableCreditCards, PERSONAL_LOAN_LISTINGS, CREDIT_CARD_LISTINGS } from "./../src/data/loans.ts";
import { canBuyHome, buyHome } from "./../src/engine/assets.ts";
import { canRent } from "./../src/engine/location.ts";
import { newPerson } from "./../src/engine/people.ts";

const N = Number(process.argv[2] ?? 200);
const REGIONS = ["us", "uk", "nigeria", "japan", "brazil", "canada", "australia", "germany", "france", "india", "mexico", "southkorea"];
let fails = 0;
const ok = (cond, msg) => { if (!cond) { console.log("FAIL:", msg); fails++; } };
const chk = (o, path, out) => { if (typeof o === "number" && !Number.isFinite(o)) out.push(path); else if (o && typeof o === "object") for (const k of Object.keys(o)) chk(o[k], path + "." + k, out); };
const world = createInitialWorldState();

function adult(score = 650, money = 20000) {
  const c = createCharacter("D", "Test", "female", "us");
  c.age = 30; c.money = money; c.yearLog = []; c.creditScore = score; c.fullLog = [];
  c.budget = { age: 30, income: 40000, tax: 0, rent: 0, living: 0, upkeep: 0 };
  return c;
}
const loanOf = (c, name) => (c.loans ?? []).find((l) => l.name === name);

// ---------- 1. rates and gates ----------
ok(rateAdj(820) < rateAdj(700) && rateAdj(700) < rateAdj(620) && rateAdj(620) < rateAdj(500), "rate tiers are monotonic");
ok(quotedApr(0.12, 820) < quotedApr(0.12, 500), "good credit is cheaper");
ok(Math.abs(annuity(100000, 0.05, 15) * 15 - 100000) > 10000, "annuity includes interest");
ok(availablePersonalLoans(30, 700).every((l) => l.name !== "Payday Advance"), "payday hidden for good credit");
ok(availablePersonalLoans(30, 560).some((l) => l.name === "Payday Advance"), "payday offered to bad credit");
{
  const good = adult(780), bad = adult(600);
  takeOutLoan(good, PERSONAL_LOAN_LISTINGS[1]); takeOutLoan(bad, PERSONAL_LOAN_LISTINGS[1]);
  ok(good.loans[0].apr < bad.loans[0].apr, "loan apr follows score");
  const listing = { name: "Starter House", price: 200000, minAge: 18 };
  ok(canBuyHome(adult(780, 100000), listing).apr < canBuyHome(adult(600, 100000), listing).apr, "mortgage rate follows score");
  ok(!canBuyHome(adult(520, 100000), listing).ok, "mortgage refused at 520");
  const rich = adult(780, 100000); ok(buyHome(rich, listing) && rich.home.apr > 0, "buy a home with apr");
  const poorCredit = adult(480, 100000); poorCredit.residence = { housing: "family", since: 20 };
  const r520 = canRent(poorCredit, "studio"); ok(!r520.ok && /Landlords/.test(r520.reason ?? ""), "landlord refuses a 480 studio: " + r520.reason);
  const r540 = canRent(Object.assign(adult(540, 100000), { residence: { housing: "family", since: 20 } }), "onebed");
  const sameLife = Object.assign(adult(540, 100000), { residence: { housing: "family", since: 20 } });
  const r540b = canRent(sameLife, "onebed");
  sameLife.creditScore = 700; // the same person and place, only the score differs, so the deposit is the only change
  const r700 = canRent(sameLife, "onebed");
  if (r540b.ok && r700.ok) ok(r540b.cost > r700.cost, "poor credit pays a bigger deposit"); else console.log("(rent gate keys differ, skipped deposit check)", r540.reason, r700.reason);
}

// ---------- 2. missed payments escalate ----------
{
  const c = adult(650, 0);
  c.loans = [{ id: "L1", kind: "personal", name: "Test Loan", balance: 6000, apr: 0.12, minPayment: 2000 }];
  tickDebt(c); // broke: missed
  let l = c.loans[0];
  ok(l.missed === 1, "first miss counted");
  ok(l.balance > 6000, "late fee added");
  ok(c.money >= 0, "a missed payment doesn't overdraw you further");
  ok(c.creditScore < 650, "score drops on a miss");
  tickDebt(c); l = c.loans[0];
  ok(l.missed === 2, "second miss");
  ok((c.decisions ?? []).some((d) => d.kind === "dCollect"), "collections call queued at 2 misses");
  c.decisions = [];
  tickDebt(c); l = c.loans[0];
  ok(l.defaulted === true, "default at 3 misses");
  ok(!!c.garnish, "garnishment starts");
  const before = l.balance;
  const taken = takeGarnish(c, 30000);
  ok(taken === 6000 || taken > 0, "garnish takes pay " + taken);
  ok(!c.loans[0] || c.loans[0].balance < before, "garnish pays the debt down");
}
{
  // paying on time resets everything and builds credit
  const c = adult(650, 50000);
  c.loans = [{ id: "L1", kind: "personal", name: "Ok Loan", balance: 4000, apr: 0.1, minPayment: 2000, missed: 1 }];
  tickDebt(c);
  ok(c.loans[0].missed === 0 && c.loans[0].balance === 2000, "paid payment resets missed");
  ok(c.creditScore > 650, "on-time payment builds credit");
}
{
  // the red costs overdraft fees
  const c = adult(650, -5000);
  tickDebt(c);
  ok(c.money < -5000, "overdraft fee applied");
}
{
  // mortgage trouble -> notice then foreclosure
  const c = adult(700, 0);
  c.residence = { housing: "own", since: 25 };
  c.home = { name: "Test House", value: 200000, mortgageBalance: 150000, yearlyPayment: 12000, apr: 0.05 };
  c.money = -1000;
  tickDebt(c);
  ok(c.home && c.home.missed === 1, "first mortgage miss");
  ok((c.decisions ?? []).some((d) => d.kind === "dForeclose"), "foreclosure notice queued");
  c.decisions = []; c.money = -1000;
  tickDebt(c);
  ok(c.home === null, "foreclosed after second miss");
  ok(c.creditScore < 600, "foreclosure wrecks credit");
}

// ---------- 3. ways out ----------
{
  const c = adult(650, 5000);
  openCreditCard(c, CREDIT_CARD_LISTINGS[1]); c.loans[0].balance = 3000;
  takeOutLoan(c, PERSONAL_LOAN_LISTINGS[2]);
  const total = c.loans.reduce((a, l) => a + l.balance, 0);
  const cc = consolidationCheck(c); ok(cc.ok, "can consolidate " + (cc.reason ?? ""));
  ok(consolidate(c), "consolidate runs");
  const merged = c.loans.find((l) => l.name === "Consolidation Loan");
  ok(!!merged && merged.balance > 0, "one consolidation loan exists");
  ok(c.loans.filter((l) => l.kind === "creditCard").every((l) => l.balance === 0), "cards cleared by consolidation");
  ok(total > 0, "had debt");
  const cn = counsellingCheck(c); ok(cn.ok || /good shape|no cards/.test(cn.reason ?? ""), "counselling check sane");
}
{
  const c = adult(560, 5000);
  openCreditCard(c, CREDIT_CARD_LISTINGS[0]); c.loans[0].balance = 900; c.loans[0].missed = 1;
  ok(counsellingCheck(c).ok, "counselling available to the struggling");
  ok(startCounselling(c) && c.counselling, "start counselling");
  ok(c.loans[0].apr <= 0.08 && c.loans[0].missed === 0, "counselling cuts apr and clears misses");
  ok(!openCreditCard(c, CREDIT_CARD_LISTINGS[2]) && !takeOutLoan(c, PERSONAL_LOAN_LISTINGS[1]), "no new credit while on a plan");
  const s0 = c.creditScore;
  c.money = 5000;
  tickDebt(c);
  ok(c.creditScore > s0, "clean counselling year raises score");
}
{
  const c = adult(650, 9000);
  takeOutLoan(c, PERSONAL_LOAN_LISTINGS[1]);
  const id = c.loans[0].id; const s0 = c.creditScore;
  ok(payDownLoan(c, id, c.loans[0].balance) && c.loans.length === 0, "pay off in full removes loan");
  ok(c.creditScore > s0, "payoff boosts credit");
}

// ---------- 4. decisions: every choice ----------
const SETUPS = {
  dCollect: (c) => { c.loans = [{ id: "L1", kind: "personal", name: "Test Loan", balance: 5000, apr: 0.12, minPayment: 1500, missed: 2 }]; return { loanId: "L1" }; },
  dCollectHelper: (c) => {
    const f = newPerson(c, { type: "friend", age: 30 }); f.level = 70; f.wealth = 80; c.relationships.push(f);
    c.loans = [{ id: "L1", kind: "creditCard", name: "Test Card", balance: 2200, apr: 0.2, minPayment: 0, limit: 4000, missed: 2 }]; return { loanId: "L1" };
  },
  dForeclose: (c) => { c.residence = { housing: "own", since: 25 }; c.home = { name: "Test House", value: 250000, mortgageBalance: 160000, yearlyPayment: 13000, apr: 0.05, missed: 1 }; return undefined; },
};
for (const [name, setup] of Object.entries(SETUPS)) {
  const kind = name.replace("Helper", "");
  const probe = adult(600, 30000);
  const data = setup(probe);
  queueDecision(probe, { kind, data });
  const ev = nextDecisionEvent(probe, world);
  if (!ev) { console.log("NO EVENT", name); fails++; continue; }
  try { ev.text(probe, world); } catch (e) { console.log("TEXT THROW", name, e.message); fails++; }
  for (let i = 0; i < ev.choices.length; i++) for (let rep = 0; rep < 40; rep++) {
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

// ---------- 5. whole lives: reckless borrowers and careful ones ----------
const byPolicy = { reckless: { lives: 0, defaulted: 0, deepRedLives: 0, endMoney: [] }, careful: { lives: 0, defaulted: 0, deepRedLives: 0, endMoney: [] } };
const stats = { lives: 0, exceptions: 0, defaulted: 0, garnished: 0, foreclosed: 0, bankrupt: 0, counselled: 0, consolidated: 0, collectCalls: 0, houses: 0, deepRed: 0 };
const errs = new Map();
const fired = {};
for (let i = 0; i < N; i++) {
  const reckless = i % 2 === 0;
  const c = createCharacter("S" + i, "P", ["male", "female"][i % 2], REGIONS[i % 12]);
  const w = createInitialWorldState();
  stats.lives++;
  let hadHome = false; let wentRed = false;
  try {
    for (let y = 0; y < 90 && c.alive; y++) {
      const res = ageUp(c, w);
      if (!c.alive) break;
      let ev = res.pendingEvent ?? nextDecisionEvent(c, w);
      let g = 0;
      while (ev && g++ < 20) {
        const m = /^(dcollect|dforeclose)-/.exec(ev.id ?? ""); if (m) fired[m[1]] = (fired[m[1]] ?? 0) + 1;
        const opts = (ev.choices ?? []).map((ch, idx) => ({ ch, idx })).filter((x) => !x.ch.disabled);
        if (!opts.length) break;
        ev = resolveEvent(c, w, ev, opts[Math.floor(Math.random() * opts.length)].idx);
      }
      c.notices = [];
      if (c.age >= 18 && c.age < 70) {
        // reckless: borrow whenever possible, buy the biggest house they can, rarely pay extra
        if (reckless) {
          const ls = availablePersonalLoans(c.age, c.creditScore ?? 650);
          if (ls.length && (c.loans ?? []).length < 4 && Math.random() < 0.5) takeOutLoan(c, ls[ls.length - 1]);
          const cs = availableCreditCards(c.age, c.creditScore ?? 650);
          if (cs.length && !(c.loans ?? []).some((l) => l.kind === "creditCard")) openCreditCard(c, cs[0]);
          const card = (c.loans ?? []).find((l) => l.kind === "creditCard" && !l.defaulted);
          if (card && Math.random() < 0.6) { const room = (card.limit ?? 0) - card.balance; if (room > 0) { card.balance += room; c.money += room; } }
          if (!c.home && c.money > 40000 && Math.random() < 0.3) { const l = { name: "Starter Home", price: Math.min(190000, c.money * 3), minAge: 18 }; if (buyHome(c, l)) { hadHome = true; stats.houses++; } }
        } else {
          // careful: pay extra when comfortable
          for (const l of [...(c.loans ?? [])]) if (c.money > l.balance + 5000) payDownLoan(c, l.id, l.balance);
          if (!c.home && c.money > 120000 && Math.random() < 0.2) { if (buyHome(c, { name: "Starter Home", price: 100000, minAge: 18 })) { hadHome = true; stats.houses++; } }
        }
        if (reckless && counsellingCheck(c).ok && Math.random() < 0.15) { startCounselling(c); stats.counselled++; }
        if (reckless && consolidationCheck(c).ok && Math.random() < 0.15) { consolidate(c); stats.consolidated++; }
      }
      if (c.garnish) stats.garnished++;
      if (c.money < -20000) { stats.deepRed++; wentRed = true; }
      const bad = []; chk(c, "c", bad); if (bad.length) throw new Error("NaN at " + bad[0]);
    }
  } catch (e) { stats.exceptions++; const k = e.message + " @ " + (e.stack.split("\n")[1] ?? "").trim(); errs.set(k, (errs.get(k) ?? 0) + 1); }
  const bp = byPolicy[reckless ? "reckless" : "careful"]; bp.lives++; if (wentRed) bp.deepRedLives++; bp.endMoney.push(c.money);
  if ((c.loans ?? []).some((l) => l.defaulted) || c.garnish || c.fullLog.some((l) => /defaulted/.test(l.text))) stats.defaulted++;
  if (c.fullLog.some((l) => /defaulted/.test(l.text))) bp.defaulted++;
  if (c.fullLog.some((l) => /foreclosure/.test(l.text))) stats.foreclosed++;
  if (c.bankruptAge !== undefined) stats.bankrupt++;
}
console.log("lives", stats.lives, "exceptions", stats.exceptions);
console.log(`defaulted ${stats.defaulted}, foreclosed ${stats.foreclosed}, bankrupt ${stats.bankrupt}, houses bought ${stats.houses}, counselling ${stats.counselled}, consolidated ${stats.consolidated}, garnished-years ${stats.garnished}, deep-red years ${stats.deepRed}`);
for (const [k, v] of Object.entries(byPolicy)) { v.endMoney.sort((a, b) => a - b); console.log(`${k}: lives ${v.lives}, ever defaulted ${v.defaulted}, ever < -$20k ${v.deepRedLives}, median end cash $${Math.round(v.endMoney[Math.floor(v.endMoney.length / 2)] ?? 0).toLocaleString()}`); }
console.log("decisions fired:", JSON.stringify(fired));
for (const [k, v] of errs) console.log("ERR", v, k);
if (fails || stats.exceptions) process.exitCode = 1;
