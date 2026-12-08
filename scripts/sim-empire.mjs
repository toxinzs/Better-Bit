// Empire + luxury (v2.16): every decision choice run straight, then full tycoon lives.
// node --import ./scripts/register-ts.mjs scripts/sim-empire.mjs 120
import { createCharacter, ageUp, resolveEvent, totalNetWorth } from "./../src/engine/lifeEngine.ts";
import { createInitialWorldState } from "./../src/engine/worldState.ts";
import { nextDecisionEvent, queueDecision } from "./../src/engine/decisionQueue.ts";
import { startBusiness } from "./../src/engine/business.ts";
import { addHolding, hireManager, holdings, ipoCheck, goPublic, takePrivate, sellHolding, holdingAction, groupValue, rawValue, canAcquire } from "./../src/engine/empire.ts";
import { buyLuxury, sellLuxury, statusOf, luxuryValue } from "./../src/engine/luxury.ts";
import { bizDef } from "./../src/data/businesses.ts";

const N = Number(process.argv[2] ?? 120);
const REGIONS = ["us", "uk", "nigeria", "japan", "brazil", "canada", "australia", "germany", "france", "india", "mexico", "southkorea"];
let fails = 0;
const chk = (o, path, out) => { if (typeof o === "number" && !Number.isFinite(o)) out.push(path); else if (o && typeof o === "object") for (const k of Object.keys(o)) chk(o[k], path + "." + k, out); };
const world0 = createInitialWorldState();

function tycoon(region = "us", opts = {}) {
  const c = createCharacter("T", "Boss", "female", region);
  c.age = 34; c.money = opts.money ?? 6_000_000; c.yearLog = [];
  c.hasCollegeDegree = true; c.job = null;
  startBusiness(c, "cafe", "Boss Café");
  c.business.level = opts.level ?? 5; c.business.employees = 6; c.business.rep = 70; c.business.lastProfit = 250000; c.business.reserve = 200000;
  return c;
}

// ---------- 1. direct: every decision, every choice ----------
const KINDS = [
  ["eRaise", (c) => { addHolding(c, "gym", "Boss Gym", "buy"); const h = holdings(c)[0]; hireManager(c, h.id, "strong"); h.mgrSince = c.age - 3; return { hid: h.id }; }],
  ["eSkim", (c) => { addHolding(c, "gym", "Boss Gym", "buy"); const h = holdings(c)[0]; hireManager(c, h.id, "capable"); h.lastProfit = 120000; return { hid: h.id }; }],
  ["eOffer", (c) => { addHolding(c, "salon", "Boss Salon", "buy"); const h = holdings(c)[0]; h.lastProfit = 60000; return { hid: h.id }; }],
  ["eTrouble", (c) => ({ variant: "lawsuit", tid: "flag" })],
  ["eTrouble", (c) => ({ variant: "rival", tid: "flag" })],
  ["eTrouble", (c) => { addHolding(c, "farm", "Boss Farm", "fresh"); return { variant: "audit", tid: holdings(c)[0].id }; }],
  ["eBoard", (c) => { c.empire = c.empire ?? { holdings: [], sold: 0 }; c.empire.ipo = { pct: 0.25, index: 1.1, since: 30, raised: 1 }; return undefined; }],
  ["eGala", () => undefined],
];
for (const [kind, setup] of KINDS) {
  const probe = tycoon();
  const data = setup(probe);
  queueDecision(probe, { kind, data });
  const ev = nextDecisionEvent(probe, world0);
  if (!ev) { console.log("NO EVENT", kind, JSON.stringify(data)); fails++; continue; }
  try { ev.text(probe, world0); } catch (e) { console.log("TEXT THROW", kind, e.message); fails++; }
  for (let i = 0; i < ev.choices.length; i++) for (let rep = 0; rep < 40; rep++) {
    const c = structuredClone(probe);
    const e2 = nextDecisionEvent(c, world0);
    try {
      const ch = e2.choices[i];
      if (ch.disabled) break;
      ch.effect(c, world0);
      const t = ch.resultText?.(c, world0);
      if (typeof t !== "string" || !t) { console.log("EMPTY RESULT", kind, i); fails++; break; }
      const bad = []; chk(c, "c", bad); if (bad.length) { console.log("NaN", kind, i, bad[0]); fails++; }
      if ((c.decisions ?? []).length) { console.log("DECISION NOT FINISHED", kind, i, data?.variant ?? ""); fails++; break; }
    } catch (e) { console.log("THROW", kind, i, e.message, (e.stack.split("\n")[1] ?? "").trim()); fails++; break; }
  }
}
console.log(fails ? `direct test: ${fails} failures` : "direct test: every empire decision and choice ran clean");

// ---------- 2. rules ----------
{
  const c = tycoon();
  const ok = (cond, msg) => { if (!cond) { console.log("FAIL:", msg); fails++; } };
  const nw0 = totalNetWorth(c, world0);
  ok(addHolding(c, "gym", "G1", "buy"), "buy a gym");
  ok(holdings(c).length === 1, "one holding");
  ok(c.money < 6_000_000, "paid for it");
  const nw1 = totalNetWorth(c, world0);
  ok(nw1 > nw0 - 400000 && nw1 < nw0 + 400000, `net worth roughly preserved by a purchase (${Math.round(nw0)} -> ${Math.round(nw1)})`);
  for (let i = 0; i < 3; i++) addHolding(c, ["salon", "farm", "studio"][i], "H" + i, "fresh");
  ok(holdings(c).length === 4, "four holdings");
  ok(!addHolding(c, "cafe", "Fifth", "fresh"), "fifth holding refused");
  for (const x of holdings(c)) x.lastProfit = 150000;
  const h = holdings(c)[0];
  ok(hireManager(c, h.id, "strong") && !!h.managerId, "hire a manager");
  ok(c.relationships.some((r) => r.id === h.managerId && r.job === "General manager"), "manager is a person");
  ok(!hireManager(c, h.id, "star"), "can't double-hire");
  ok(holdingAction(c, world0, h.id, "market"), "marketing");
  ok(holdingAction(c, world0, h.id, "expand"), "expand");
  // IPO
  c.business.level = 5;
  const chk1 = ipoCheck(c);
  ok(chk1.ok, "ipo allowed: " + (chk1.reason ?? ""));
  const raw = rawValue(c); const before = totalNetWorth(c, world0); const cash0 = c.money;
  ok(goPublic(c, 0.25), "go public");
  ok(c.money > cash0, "raised money");
  const after = totalNetWorth(c, world0);
  ok(after > before * 0.9 && after < before * 1.5, `net worth sane after IPO (${Math.round(before)} -> ${Math.round(after)}, raw ${Math.round(raw)})`);
  ok(!goPublic(c, 0.25), "can't list twice");
  c.money += 50_000_000;
  ok(takePrivate(c) && !c.empire.ipo, "take private");
  ok(sellHolding(c, holdings(c)[1].id) && holdings(c).length === 3, "sell holding");
  // luxury
  const d0 = c.money;
  ok(buyLuxury(c, "yacht") && c.money < d0, "buy a yacht");
  ok(!buyLuxury(c, "yacht"), "no second yacht");
  ok(buyLuxury(c, "art"), "buy art");
  ok(luxuryValue(c) > 1_000_000, "luxury value counted");
  ok(statusOf(c) >= 14, "status from items");
  ok(sellLuxury(c, "art"), "sell art");
  // a poor character can't
  const poor = createCharacter("P", "Poor", "male", "us"); poor.age = 30; poor.money = 100;
  ok(!buyLuxury(poor, "watches"), "poor can't buy");
  ok(!canAcquire(poor, bizDef("cafe"), "buy").ok, "poor can't acquire");
}

// ---------- 3. whole tycoon lives ----------
const fired = {};
let exceptions = 0, years = 0, ipoLives = 0, bankrupts = 0, withManager = 0;
const nws = [];
const errs = new Map();
for (let i = 0; i < N; i++) {
  const c = tycoon(REGIONS[i % 12], { money: 1_500_000 + (i % 5) * 1_000_000 });
  const w = createInitialWorldState();
  try {
    for (let k = 0; k < 4; k++) addHolding(c, ["salon", "farm", "studio", "gym"][k], "S" + k, i % 2 ? "buy" : "fresh");
    if (i % 3) for (const h of holdings(c)) hireManager(c, h.id, ["capable", "strong", "star"][i % 3]);
    for (let y = 0; y < 40 && c.alive; y++) {
      const res = ageUp(c, w);
      years++;
      if (!c.alive) break;
      let ev = res.pendingEvent ?? nextDecisionEvent(c, w);
      let g = 0;
      while (ev && g++ < 20) {
        const m = /^(eraise|eskim|eoffer|etrouble|eboard|egala)-/.exec(ev.id ?? "");
        if (m) fired[m[1]] = (fired[m[1]] ?? 0) + 1;
        const opts = (ev.choices ?? []).map((ch, idx) => ({ ch, idx })).filter((x) => !x.ch.disabled);
        if (!opts.length) break;
        ev = resolveEvent(c, w, ev, opts[Math.floor(Math.random() * opts.length)].idx);
      }
      c.notices = [];
      // play the empire a little: list when allowed, buy something nice when rich
      if (!c.empire?.ipo && ipoCheck(c).ok && Math.random() < 0.3) goPublic(c, 0.25);
      if (c.money > 3_000_000 && Math.random() < 0.3) buyLuxury(c, ["watches", "art", "supercar", "yacht", "penthouse"][Math.floor(Math.random() * 5)]);
      if (c.empire?.ipo) ipoLives++;
      const bad = []; chk(c, "c", bad); if (bad.length) throw new Error("NaN at " + bad[0]);
    }
  } catch (e) { exceptions++; const k = e.message + " @ " + (e.stack.split("\n")[1] ?? "").trim(); errs.set(k, (errs.get(k) ?? 0) + 1); }
  nws.push(Math.round(totalNetWorth(c, w)));
  if (holdings(c).some((h) => h.managerId)) withManager++;
  if (holdings(c).length < 4) bankrupts++;
}
nws.sort((a, b) => a - b);
const med = nws[Math.floor(nws.length / 2)];
console.log(`tycoon lives ${N}, exceptions ${exceptions}, years ${years}`);
console.log("events fired:", Object.entries(fired).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}:${v}`).join(" "), "| per life", (Object.values(fired).reduce((a, b) => a + b, 0) / N).toFixed(1));
console.log(`final net worth: min $${nws[0].toLocaleString()} · median $${med.toLocaleString()} · max $${nws[nws.length - 1].toLocaleString()}`);
console.log(`lives still managed at end ${withManager}, lives that lost/sold a holding ${bankrupts}, listed-years ${ipoLives}`);
for (const [k, v] of errs) console.log("ERR", v, k);
if (fails || exceptions) process.exitCode = 1;
