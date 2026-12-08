import { Business, Character, EventChoice, Holding, LifeEvent, WorldState } from "../types";
import { BizDef, bizDef } from "../data/businesses";
import { getRegion } from "../data/regions";
import { registerDecision, queueDecision, finishDecision } from "./decisionQueue";
import { addPerson, uid } from "./people";
import { changeStat } from "./stats";
import { clamp, randomInt } from "./util";
import { hasActiveCondition } from "./worldState";
import { cityCost, cityWage, livingIndex, noteIncome } from "./where";
import { incomeTax, taxCredit } from "./taxes";
import { salaryNow } from "./career";
import { capacity, outlook, startupCost, valueOf, valueOfBiz, ownShare } from "./business";
import { first, money, tell } from "./personMemory";
import { remember } from "./memory";

// Empire (v2.16). The flagship `c.business` stays exactly as it was; everything on top of it lives in
// `c.empire`: extra companies (holdings) with their own managers (real people in your People tab),
// an IPO for the group, and the yearly events that come with owning a lot of things.

export const MAX_HOLDINGS = 4;
export const PUBLIC_PREMIUM = 1.25; // markets pay more for a listed group than a private one
const rel = (c: Character, id?: string) => c.relationships.find((x) => x.id === id);
const jm = (c: Character) => getRegion(c.originRegion).jobMultiplier;
const pickOf = <T,>(xs: T[]): T => xs[Math.floor(Math.random() * xs.length)];

export const holdings = (c: Character): Holding[] => c.empire?.holdings ?? [];
const E = (c: Character) => (c.empire ??= { holdings: [], sold: 0 });

export function empireUnlocked(c: Character): boolean {
  if (c.age < 18) return false;
  if (holdings(c).length > 0 || c.empire?.ipo) return true;
  return !!c.business && (c.business.level >= 3 || c.money >= 300000);
}

// ------------------------------------------------------------------ values

export const rawValue = (c: Character): number => valueOf(c) + holdings(c).reduce((a, h) => a + valueOfBiz(c, h), 0);
export const marketCap = (c: Character): number => Math.round(rawValue(c) * PUBLIC_PREMIUM * (c.empire?.ipo?.index ?? 1));
// what the empire is worth to you in net worth terms
export function groupValue(c: Character): number {
  const ipo = c.empire?.ipo;
  const raw = rawValue(c);
  return ipo ? Math.round(raw * ownShare(c) * ipo.index * PUBLIC_PREMIUM) : raw;
}
export const empireProfit = (c: Character): number => (c.business?.lastProfit ?? 0) + holdings(c).reduce((a, h) => a + h.lastProfit, 0);
export const companyCount = (c: Character): number => (c.business ? 1 : 0) + holdings(c).length;

// ------------------------------------------------------------------ adding companies

export const freshCost = (c: Character, def: BizDef) => startupCost(c, def);
export const buyCost = (c: Character, def: BizDef) => Math.round(startupCost(c, def) * 1.8);

export type AcquireCheck = { ok: boolean; reason?: string };
export function canAcquire(c: Character, def: BizDef, mode: "fresh" | "buy"): AcquireCheck & { cost: number } {
  const cost = mode === "fresh" ? freshCost(c, def) : buyCost(c, def);
  if (!empireUnlocked(c)) return { ok: false, reason: "Grow your first business to level 3 first.", cost };
  if (holdings(c).length >= MAX_HOLDINGS) return { ok: false, reason: `That's the limit: ${MAX_HOLDINGS} companies beyond the flagship.`, cost };
  if (c.age < def.minAge) return { ok: false, reason: `You need to be ${def.minAge}.`, cost };
  if (c.inJail) return { ok: false, reason: "Not from behind bars.", cost };
  if (def.needsDegree && !(c.hasCollegeDegree || (c.degrees ?? []).length > 0)) return { ok: false, reason: "That one needs a degree.", cost };
  if (c.money < cost) return { ok: false, reason: `You need ${money(cost)}.`, cost };
  return { ok: true, cost };
}

export function addHolding(c: Character, key: string, name: string, mode: "fresh" | "buy"): boolean {
  const def = bizDef(key);
  if (!def) return false;
  const chk = canAcquire(c, def, mode);
  if (!chk.ok) return false;
  c.money -= chk.cost;
  const level = mode === "buy" ? 2 : 1;
  const label = name.trim() || `${c.lastName} ${def.label}`;
  const h: Holding = {
    id: uid("hold"), acquired: c.age, type: def.key, name: label, since: c.age,
    reserve: Math.round(chk.cost * 0.1), employees: level * 2, rep: mode === "buy" ? 55 : 45, level,
    lastRevenue: 0, lastProfit: 0, totalProfit: 0, badYears: 0, sideline: false,
  };
  E(c).holdings.push(h);
  c.stress = clamp((c.stress ?? 25) + 4);
  changeStat(c, "happiness", 4, "Building something bigger");
  const verb = mode === "buy" ? "bought" : "opened";
  c.yearLog.push(`You ${verb} ${label}, a ${def.label.toLowerCase()}. -${money(chk.cost)}`);
  c.fullLog.push({ age: c.age, text: `You ${verb} another company: ${label}.` });
  if (holdings(c).length === 1) remember(c, "empire_began", `You stopped being a business owner and became something bigger: ${label} was your second company.`, "Money");
  return true;
}

// ------------------------------------------------------------------ managers

export type MgrTier = "capable" | "strong" | "star";
export const MGR_TIERS: Record<MgrTier, { label: string; skill: [number, number]; pay: number; blurb: string }> = {
  capable: { label: "Capable", skill: [42, 60], pay: 0.8, blurb: "Does the job. Won't dazzle anyone." },
  strong: { label: "Strong", skill: [62, 80], pay: 1.3, blurb: "Runs a tight ship." },
  star: { label: "Star", skill: [82, 95], pay: 2.1, blurb: "The kind other firms try to poach." },
};
export const mgrBasePay = (c: Character) => Math.round(45000 * jm(c) * cityWage(c));
export const mgrFee = (c: Character, t: MgrTier) => Math.round(mgrBasePay(c) * MGR_TIERS[t].pay * 0.25);

export const managerOf = (c: Character, h: Holding) => {
  const r = rel(c, h.managerId);
  return r && r.alive ? r : undefined;
};

export function hireManager(c: Character, id: string, tier: MgrTier): boolean {
  const h = holdings(c).find((x) => x.id === id);
  if (!h || managerOf(c, h) || c.money < mgrFee(c, tier)) return false;
  const t = MGR_TIERS[tier];
  const fee = mgrFee(c, tier);
  c.money -= fee;
  const p = addPerson(c, { type: "coworker", age: randomInt(32, 56), level: randomInt(48, 68), fields: { job: "General manager", wealth: randomInt(40, 80) } });
  h.managerId = p.id;
  h.skill = randomInt(t.skill[0], t.skill[1]);
  h.salary = Math.round(mgrBasePay(c) * t.pay);
  h.mgrSince = c.age;
  tell(p, c.age, "hired", `You hired them to run ${h.name}.`, 1);
  c.yearLog.push(`You hired ${p.name} to manage ${h.name}. -${money(fee)} fee, ${money(h.salary)} a year.`);
  return true;
}

export function dismissManager(c: Character, id: string): boolean {
  const h = holdings(c).find((x) => x.id === id);
  if (!h || !h.managerId) return false;
  const r = rel(c, h.managerId);
  if (r) {
    r.job = "Between jobs";
    r.level = clamp(r.level - 8);
    tell(r, c.age, "let_go", `You let them go from ${h.name}.`, 2);
  }
  c.yearLog.push(`You let ${r?.name ?? "your manager"} go from ${h.name}.`);
  h.managerId = undefined;
  h.skill = undefined;
  h.salary = undefined;
  return true;
}

// ------------------------------------------------------------------ running a holding

export const holdingExpandCost = (c: Character, h: Holding): number => {
  const def = bizDef(h.type);
  return def ? Math.round(def.startup * 0.9 * h.level * livingIndex(c.originRegion) * (0.6 + 0.4 * cityCost(c))) : 0;
};
export const holdingHireCost = (c: Character) => Math.round(1500 * jm(c) * cityWage(c));

export const UNMANAGED = 0.62; // revenue factor when nobody competent is running it
export function holdingOutlook(c: Character, w: WorldState, h: Holding) {
  const mgr = managerOf(c, h);
  const factor = mgr ? 1 + ((h.skill ?? 50) - 50) / 200 : UNMANAGED;
  const o = outlook(c, w, h, factor);
  const salary = mgr ? h.salary ?? 0 : 0;
  return { ...o, salary, profit: o.profit - salary };
}
export const holdingMarketingCost = (c: Character, w: WorldState, h: Holding) => Math.max(400, Math.round(holdingOutlook(c, w, h).revenue * 0.1));

export function holdingAction(c: Character, w: WorldState, id: string, what: "hire" | "fire" | "market" | "expand"): boolean {
  const h = holdings(c).find((x) => x.id === id);
  if (!h) return false;
  if (what === "hire") {
    if (h.employees >= capacity(h) || c.money < holdingHireCost(c)) return false;
    c.money -= holdingHireCost(c);
    h.employees += 1;
    return true;
  }
  if (what === "fire") {
    if (h.employees <= 0) return false;
    h.employees -= 1;
    h.rep = clamp(h.rep - 2);
    return true;
  }
  if (what === "market") {
    const cost = holdingMarketingCost(c, w, h);
    if (h.marketAge === c.age || c.money < cost) return false;
    c.money -= cost;
    h.marketAge = c.age;
    h.rep = clamp(h.rep + randomInt(5, 10));
    c.yearLog.push(`You ran a marketing push for ${h.name}. -${money(cost)}`);
    return true;
  }
  if (h.level >= 5) return false;
  const cost = holdingExpandCost(c, h);
  if (c.money < cost) return false;
  c.money -= cost;
  h.level += 1;
  c.yearLog.push(`${h.name} expanded (level ${h.level}). -${money(cost)}`);
  return true;
}

function releaseManager(c: Character, h: Holding) {
  const r = rel(c, h.managerId);
  if (r) {
    r.job = "Between jobs";
    tell(r, c.age, "company_sold", `${h.name} was sold out from under them.`, 1);
  }
  h.managerId = undefined;
}

export function sellHolding(c: Character, id: string): boolean {
  const h = holdings(c).find((x) => x.id === id);
  if (!h) return false;
  const v = Math.round(valueOfBiz(c, h) * 0.95);
  c.money += v;
  releaseManager(c, h);
  E(c).holdings = holdings(c).filter((x) => x.id !== id);
  E(c).sold += 1;
  c.yearLog.push(`You sold ${h.name} for ${money(v)}.`);
  c.fullLog.push({ age: c.age, text: `You sold ${h.name} for ${money(v)}.` });
  remember(c, "sold_company", `You sold ${h.name}: a company you built, turned into a number.`, "Money", { unique: false, who: h.id });
  return true;
}

// ------------------------------------------------------------------ going public

export function ipoCheck(c: Character): AcquireCheck {
  if (c.empire?.ipo) return { ok: false, reason: "You're already listed." };
  if (!c.business) return { ok: false, reason: "You need a flagship company to list." };
  if (c.business.level < 4) return { ok: false, reason: "Your flagship has to be level 4 or higher." };
  if (rawValue(c) < 2000000) return { ok: false, reason: `Banks want a group worth at least ${money(2000000)} (yours is ${money(rawValue(c))}).` };
  return { ok: true };
}

export function goPublic(c: Character, pct: number): boolean {
  if (!ipoCheck(c).ok || ![0.15, 0.25, 0.4].includes(pct)) return false;
  const raw = rawValue(c);
  const proceeds = Math.round(raw * PUBLIC_PREMIUM * pct * 0.95);
  c.money += proceeds;
  E(c).ipo = { pct, index: 1, since: c.age, raised: proceeds };
  changeStat(c, "happiness", 6, "Ringing the opening bell");
  c.stress = clamp((c.stress ?? 25) + 8);
  c.yearLog.push(`${c.business!.name} went public. You sold ${Math.round(pct * 100)}% of the group and raised ${money(proceeds)}.`);
  c.fullLog.push({ age: c.age, text: `You took your company public and raised ${money(proceeds)}.` });
  remember(c, "went_public", `You took ${c.business!.name} public. Strangers own a piece of what you built.`, "Money");
  return true;
}

export function buyBackCost(c: Character): number {
  const ipo = c.empire?.ipo;
  return ipo ? Math.round(rawValue(c) * PUBLIC_PREMIUM * ipo.index * ipo.pct) : 0;
}

export function takePrivate(c: Character): boolean {
  const ipo = c.empire?.ipo;
  const cost = buyBackCost(c);
  if (!ipo || c.money < cost) return false;
  c.money -= cost;
  E(c).ipo = null;
  c.yearLog.push(`You took the group private again. -${money(cost)}`);
  c.fullLog.push({ age: c.age, text: "You bought the public's shares back and took the group private." });
  remember(c, "went_private", "You bought every share back. It's yours again.", "Money");
  return true;
}

// ------------------------------------------------------------------ the yearly tick

export function tickEmpire(c: Character, world: WorldState): void {
  const ipo = c.empire?.ipo;
  if (!holdings(c).length && !ipo) return;
  if (c.inJail) return;
  const own = ownShare(c);
  let positive = 0;
  const lost: Holding[] = [];
  let unmanaged = 0;
  for (const h of [...holdings(c)]) {
    const def = bizDef(h.type);
    if (!def) { E(c).holdings = holdings(c).filter((x) => x.id !== h.id); continue; }
    const mgr = managerOf(c, h);
    if (h.managerId && !mgr) { h.managerId = undefined; h.skill = undefined; h.salary = undefined; }
    if (!mgr) unmanaged += 1;
    const ho = holdingOutlook(c, world, h);
    const swing = 1 + (Math.random() + Math.random() - 1) * def.risk * 1.1;
    let revenue = Math.max(0, Math.round(ho.revenue * swing));
    if (def.moonshot && Math.random() < def.moonshot) {
      revenue = Math.round(revenue * (3 + Math.random() * 4));
      c.yearLog.push(`${h.name} had a breakout year: revenue leapt to ${money(revenue)}!`);
    }
    const costs = Math.round((revenue / Math.max(1, ho.revenue)) * ho.costs * (0.85 + Math.random() * 0.3));
    const profit = revenue - costs - ho.wages - ho.salary;
    h.lastRevenue = revenue;
    h.lastProfit = profit;
    h.totalProfit += profit;
    h.rep = clamp(h.rep + (profit > 0 ? 2 : -3) + (Math.random() - 0.5) * 4);
    if (mgr) {
      mgr.level = clamp(mgr.level + (profit > 0 ? 1 : -2));
      if (Math.random() < 0.4) h.skill = clamp((h.skill ?? 50) + 1, 20, 98);
    }
    if (profit >= 0) {
      positive += profit;
      h.badYears = 0;
    } else {
      h.reserve += profit;
      if (h.reserve < 0) {
        c.money += h.reserve; // the owner covers the hole
        h.reserve = 0;
      }
      h.badYears += 1;
      if (h.badYears >= 3 && c.money < 0) lost.push(h);
    }
  }
  // tax on the combined profits, on top of what the flagship already paid
  let tax = 0;
  if (positive > 0) {
    const base = (c.job ? salaryNow(c, world) : 0) + Math.max(0, c.business?.lastProfit ?? 0);
    tax = Math.max(0, incomeTax(base + positive, c.originRegion, taxCredit(c)) - incomeTax(base, c.originRegion, taxCredit(c)));
  }
  const taxShare = positive > 0 ? tax / positive : 0;
  let drawn = 0;
  for (const h of holdings(c)) {
    if (h.lastProfit < 0) continue;
    const net = h.lastProfit * (1 - taxShare);
    const full = Math.round(net * 0.6);
    const draw = Math.round(full * own);
    c.money += draw;
    drawn += draw;
    h.reserve += net - full;
  }
  if (holdings(c).length) {
    const total = holdings(c).reduce((a, h) => a + h.lastProfit, 0);
    const best = [...holdings(c)].sort((a, b) => b.lastProfit - a.lastProfit)[0];
    if (drawn > 0 || tax > 0) noteIncome(c, drawn, Math.round(tax));
    c.yearLog.push(`Your other companies made ${money(total)} between them${best && holdings(c).length > 1 ? ` (${best.name} led with ${money(best.lastProfit)})` : ""}.${drawn > 0 ? ` You took home ${money(drawn)}.` : ""}`);
  }
  for (const h of lost) {
    c.yearLog.push(`${h.name} went bankrupt.`);
    c.fullLog.push({ age: c.age, text: `${h.name} went bankrupt.` });
    c.creditScore = clamp((c.creditScore ?? 650) - 40, 300, 850);
    releaseManager(c, h);
    E(c).holdings = holdings(c).filter((x) => x.id !== h.id);
  }
  // owning things you can't watch weighs on you
  if (unmanaged > 0) {
    c.stress = clamp((c.stress ?? 25) + Math.min(8, unmanaged * 2));
    if (unmanaged >= 2) changeStat(c, "happiness", -1, "Too many plates to spin");
  }
  // the market
  if (ipo) {
    const trend = empireProfit(c) > 0 ? 0.04 : -0.06;
    const move = (Math.random() - 0.5) * 0.36 + trend + (hasActiveCondition(world, "boom") ? 0.06 : hasActiveCondition(world, "recession") ? -0.1 : 0);
    const before = ipo.index;
    ipo.index = Math.max(0.4, Math.min(3, ipo.index * (1 + move)));
    const pct = Math.round((ipo.index / before - 1) * 100);
    c.yearLog.push(`Your shares ${pct >= 0 ? "rose" : "fell"} ${Math.abs(pct)}% this year. The group is valued at ${money(marketCap(c))}.`);
  }
  empireEvents(c);
}

// ------------------------------------------------------------------ events (decisions)

const EMPIRE_KINDS = ["eRaise", "eSkim", "eOffer", "eTrouble", "eBoard"];

function empireEvents(c: Character): void {
  const e = c.empire;
  if (!e || (e.lastEvent ?? -9) === c.age) return;
  if ((c.decisions ?? []).some((d) => EMPIRE_KINDS.includes(d.kind))) return;
  const hs = holdings(c);
  const mk = (kind: string, data?: Record<string, unknown>) => {
    e.lastEvent = c.age;
    queueDecision(c, { kind, data });
  };
  for (const h of hs) {
    const r = managerOf(c, h);
    if (r && c.age - (h.mgrSince ?? c.age) >= 3 && r.level <= 68 && (h.skill ?? 0) >= 50 && Math.random() < 0.14) return mk("eRaise", { hid: h.id });
  }
  for (const h of hs) {
    const r = managerOf(c, h);
    if (r && r.level < 38 && h.lastProfit > 0 && Math.random() < 0.22) return mk("eSkim", { hid: h.id });
  }
  const sellable = hs.filter((h) => h.lastProfit > 0);
  if (sellable.length && Math.random() < 0.07) return mk("eOffer", { hid: pickOf(sellable).id });
  const total = companyCount(c);
  if (total > 0 && Math.random() < 0.1 + total * 0.015) {
    const variants = ["lawsuit", "rival"].concat(total >= 3 ? ["audit"] : []);
    const targets: string[] = [];
    if (c.business) targets.push("flag");
    hs.forEach((h) => targets.push(h.id));
    return mk("eTrouble", { variant: pickOf(variants), tid: pickOf(targets) });
  }
  if (e.ipo && Math.random() < 0.12) return mk("eBoard");
}

const eventFor = (id: string, text: string, choices: EventChoice[]): LifeEvent => ({ id, minAge: 0, maxAge: 999, who: "", logText: () => "", text: () => text, choices });

const targetOf = (c: Character, tid?: string): { b: Business; name: string } | null => {
  if (!tid || tid === "flag") return c.business ? { b: c.business, name: c.business.name } : null;
  const h = holdings(c).find((x) => x.id === tid);
  return h ? { b: h, name: h.name } : null;
};

registerDecision("eRaise", (c, _w, d) => {
  const h = holdings(c).find((x) => x.id === d.data?.hid);
  const r = h && managerOf(c, h);
  if (!h || !r) return null;
  const n = first(r);
  let result = "";
  const done = (cc: Character) => {
    const hh = holdings(cc).find((x) => x.id === h.id);
    if (hh) hh.mgrSince = cc.age; // the review clock restarts
    finishDecision(cc, d.id);
  };
  const give = (pct: number): EventChoice["effect"] => (cc) => {
    const hh = holdings(cc).find((x) => x.id === h.id);
    const rr = rel(cc, r.id);
    if (!hh || !rr) return void done(cc);
    hh.salary = Math.round((hh.salary ?? 0) * (1 + pct));
    rr.level = clamp(rr.level + 10);
    tell(rr, cc.age, "raised", "You gave them a raise when they asked.", 1);
    result = `${n} shook your hand. "You won't regret it." ${hh.name} now costs ${money(hh.salary)} a year to run.`;
    done(cc);
  };
  const choices: EventChoice[] = [
    { label: "Give them the 25%", sublabel: `${money(Math.round((h.salary ?? 0) * 0.25))} more a year`, effect: give(0.25), resultText: () => result, tone: "good" },
    {
      label: "Offer 10%",
      sublabel: "A fair middle",
      effect: (cc, ww) => {
        const rr = rel(cc, r.id);
        const hh = holdings(cc).find((x) => x.id === h.id);
        if (!rr || !hh) return void done(cc);
        if (Math.random() < 0.6) return give(0.1)(cc, ww);
        rr.level = clamp(rr.level - 6);
        result = `${n} nodded stiffly. "I'll think about it." They're not warm about it.`;
        done(cc);
      },
      resultText: () => result,
    },
    {
      label: "Say no",
      sublabel: "They might walk",
      effect: (cc) => {
        const rr = rel(cc, r.id);
        const hh = holdings(cc).find((x) => x.id === h.id);
        if (!rr || !hh) return void done(cc);
        rr.level = clamp(rr.level - 12);
        if (Math.random() < 0.5) {
          rr.job = "Between jobs";
          tell(rr, cc.age, "refused_raise", "You refused them a raise and they quit.", 2);
          hh.managerId = undefined; hh.skill = undefined; hh.salary = undefined;
          result = `${n} cleaned out their desk that week. ${hh.name} has no manager now.`;
        } else {
          tell(rr, cc.age, "refused_raise", "You refused them a raise.", 1);
          result = `${n} stayed, but something has cooled between you.`;
        }
        done(cc);
      },
      resultText: () => result,
      tone: "danger",
    },
  ];
  return eventFor(`eraise-${d.id}`, `${n}, who runs ${h.name}, asks for a minute. "It's been a good run. I'd like a 25% raise."`, choices);
});

registerDecision("eSkim", (c, _w, d) => {
  const h = holdings(c).find((x) => x.id === d.data?.hid);
  const r = h && managerOf(c, h);
  if (!h || !r) return null;
  const n = first(r);
  const lostAmt = Math.round(Math.max(20000, h.lastProfit * 0.4));
  let result = "";
  const done = (cc: Character) => finishDecision(cc, d.id);
  const choices: EventChoice[] = [
    {
      label: "Confront and fire them",
      sublabel: "Maybe get some back",
      effect: (cc) => {
        const rr = rel(cc, r.id);
        const hh = holdings(cc).find((x) => x.id === h.id);
        if (!rr || !hh) return void done(cc);
        const back = Math.random() < 0.5 ? Math.round(lostAmt * 0.5) : 0;
        cc.money += back;
        rr.level = clamp(rr.level - 40);
        tell(rr, cc.age, "skim_fired", "You caught them skimming and fired them.", 3);
        hh.managerId = undefined; hh.skill = undefined; hh.salary = undefined;
        rr.job = "Between jobs";
        result = `You laid the numbers on the table. ${n} didn't deny it. ${back > 0 ? `You recovered ${money(back)}.` : "You never saw the money again."} ${hh.name} needs a new manager.`;
        done(cc);
      },
      resultText: () => result,
      tone: "danger",
    },
    {
      label: "A quiet word, and a raise",
      sublabel: "Make it not worth their while",
      effect: (cc) => {
        const rr = rel(cc, r.id);
        const hh = holdings(cc).find((x) => x.id === h.id);
        if (!rr || !hh) return void done(cc);
        hh.salary = Math.round((hh.salary ?? 0) * 1.15);
        rr.level = clamp(rr.level + 12);
        tell(rr, cc.age, "skim_forgiven", "You knew about the money and gave them a raise instead.", 2);
        result = `${n} went pale, then said "Thank you." The numbers look cleaner next quarter.`;
        done(cc);
      },
      resultText: () => result,
    },
    {
      label: "Look the other way",
      sublabel: `It cost you about ${money(lostAmt)}`,
      effect: (cc) => {
        const rr = rel(cc, r.id);
        cc.money = Math.max(0, cc.money - Math.round(lostAmt * 0.3));
        if (rr) rr.level = clamp(rr.level - 4);
        result = "You let it slide. It will happen again.";
        done(cc);
      },
      resultText: () => result,
    },
  ];
  return eventFor(`eskim-${d.id}`, `Your accountant slides a page across the desk. At ${h.name}, about ${money(lostAmt)} doesn't add up, and every line points at ${r.name}.`, choices);
});

registerDecision("eOffer", (c, _w, d) => {
  const h = holdings(c).find((x) => x.id === d.data?.hid);
  if (!h) return null;
  const offer = Math.round(valueOfBiz(c, h) * (1.35 + Math.random() * 0.5));
  let result = "";
  const done = (cc: Character) => finishDecision(cc, d.id);
  const sell = (amt: number) => (cc: Character) => {
    const hh = holdings(cc).find((x) => x.id === h.id);
    if (!hh) return void done(cc);
    cc.money += amt;
    releaseManager(cc, hh);
    E(cc).holdings = holdings(cc).filter((x) => x.id !== hh.id);
    E(cc).sold += 1;
    cc.yearLog.push(`You sold ${hh.name} for ${money(amt)}.`);
    cc.fullLog.push({ age: cc.age, text: `You sold ${hh.name} for ${money(amt)}.` });
    remember(cc, "sold_company", `You sold ${hh.name} for far more than it was worth to anyone else.`, "Money", { unique: false, who: hh.id });
    result = `Signed, wired, done. ${money(amt)} landed that afternoon.`;
    done(cc);
  };
  const choices: EventChoice[] = [
    { label: `Accept ${money(offer)}`, sublabel: "A very good price", effect: sell(offer), resultText: () => result, tone: "good" },
    {
      label: `Push for ${money(Math.round(offer * 1.25))}`,
      sublabel: "They might walk",
      effect: (cc) => {
        if (Math.random() < 0.55) return sell(Math.round(offer * 1.25))(cc);
        result = "They thanked you for your time and withdrew the offer.";
        done(cc);
      },
      resultText: () => result,
    },
    { label: "Not for sale", sublabel: "It's yours", effect: (cc) => { result = "You shook your head. They left a card on the desk."; done(cc); }, resultText: () => result },
  ];
  return eventFor(`eoffer-${d.id}`, `A larger company has noticed ${h.name}. Their representative sits down uninvited and slides a number across the table: ${money(offer)}.`, choices);
});

registerDecision("eTrouble", (c, _w, d) => {
  const t = targetOf(c, d.data?.tid as string | undefined);
  if (!t) return null;
  const variant = String(d.data?.variant ?? "lawsuit");
  const val = Math.max(30000, valueOfBiz(c, t.b));
  let result = "";
  const done = (cc: Character) => finishDecision(cc, d.id);
  const live = (cc: Character) => targetOf(cc, d.data?.tid as string | undefined)?.b;
  if (variant === "lawsuit") {
    const settleAmt = Math.round(val * 0.1);
    const fight = Math.round(val * 0.03);
    const loss = Math.round(val * 0.3);
    return eventFor(`etrouble-${d.id}`, `A customer is suing ${t.name} for ${money(Math.round(val * 0.4))}, claiming they were hurt on the premises. Your lawyer says it could go either way.`, [
      {
        label: `Settle (${money(settleAmt)})`, sublabel: "Quiet and sure", disabled: c.money < settleAmt,
        effect: (cc) => { cc.money -= settleAmt; result = "It went away with a signature and a cheque."; done(cc); }, resultText: () => result,
      },
      {
        label: `Fight it (${money(fight)} to start)`, sublabel: "Roughly a coin flip", disabled: c.money < fight,
        effect: (cc) => {
          const b = live(cc);
          cc.money -= fight;
          if (Math.random() < 0.55) {
            if (b) b.rep = clamp(b.rep + 6);
            result = "You won. The judge called the claim 'opportunistic'. The papers loved it.";
          } else {
            cc.money = Math.max(0, cc.money - loss);
            if (b) b.rep = clamp(b.rep - 10);
            result = `You lost. Damages and costs came to ${money(loss)}, and the reviews haven't been kind.`;
          }
          done(cc);
        },
        resultText: () => result,
      },
    ]);
  }
  if (variant === "rival") {
    const buyout = Math.round(val * 0.35);
    return eventFor(`etrouble-${d.id}`, `A slick new chain has opened across the road from ${t.name} and it's undercutting you on everything.`, [
      {
        label: `Buy them out (${money(buyout)})`, sublabel: "Make the problem a customer", disabled: c.money < buyout,
        effect: (cc) => { const b = live(cc); cc.money -= buyout; if (b) b.rep = clamp(b.rep + 8); result = "You made them an offer they couldn't turn down. Their regulars are yours now."; done(cc); }, resultText: () => result, tone: "good",
      },
      {
        label: "Fight on price", sublabel: "Margins will hurt",
        effect: (cc) => {
          const b = live(cc);
          if (b) b.rep = clamp(b.rep - 3);
          if (Math.random() < 0.5) { const hit = Math.round(val * 0.08); cc.money = Math.max(0, cc.money - hit); result = `The price war cost you ${money(hit)} before they gave up.`; }
          else result = "You held your nerve and they blinked first.";
          done(cc);
        },
        resultText: () => result,
      },
      {
        label: "Ignore them", sublabel: "Hope loyalty holds",
        effect: (cc) => { const b = live(cc); if (b) b.rep = clamp(b.rep - 8); result = "Some regulars drifted over. The rest stayed. For now."; done(cc); }, resultText: () => result,
      },
    ]);
  }
  // audit
  const base = Math.max(10000, empireProfit(c));
  const full = Math.round(base * 0.06);
  const firm = Math.round(base * 0.025);
  return eventFor(`etrouble-${d.id}`, "The tax authority has opened an audit into your companies. Several are sure to have been looked at twice.", [
    {
      label: `Cooperate fully (${money(full)})`, sublabel: "Pay what they find", disabled: c.money < full,
      effect: (cc) => { cc.money -= full; result = "They found a few things, you paid, and the file was closed."; done(cc); }, resultText: () => result, tone: "good",
    },
    {
      label: `Hire a firm (${money(firm)})`, sublabel: "70% they find nothing", disabled: c.money < firm,
      effect: (cc) => {
        cc.money -= firm;
        if (Math.random() < 0.7) result = "Your accountants buried them in paper. They went away empty-handed.";
        else { const pen = Math.round(base * 0.15); cc.money = Math.max(0, cc.money - pen); result = `The firm didn't hold. Penalties came to ${money(pen)}.`; }
        done(cc);
      },
      resultText: () => result,
    },
    {
      label: "Stonewall them", sublabel: "Risky",
      effect: (cc) => {
        if (Math.random() < 0.4) result = "They gave up. It cost you a lot of sleep.";
        else {
          const pen = Math.round(base * 0.3);
          cc.money = Math.max(0, cc.money - pen);
          cc.creditScore = clamp((cc.creditScore ?? 650) - 20, 300, 850);
          remember(cc, "tax_audit", "You stonewalled the tax authority and lost.", "Money");
          result = `It went badly. Penalties of ${money(pen)} and a mark on your name.`;
        }
        cc.stress = clamp((cc.stress ?? 25) + 6);
        done(cc);
      },
      resultText: () => result,
      tone: "danger",
    },
  ]);
});

registerDecision("eBoard", (c, _w, d) => {
  if (!c.empire?.ipo) return null;
  let result = "";
  const done = (cc: Character) => finishDecision(cc, d.id);
  const cost = buyBackCost(c);
  return eventFor(`eboard-${d.id}`, "Board meeting. An activist fund has bought 4% and wants a plan: grow faster, or explain why not. The share price hangs on how you answer.", [
    {
      label: "Promise aggressive growth", sublabel: "The market loves a story",
      effect: (cc) => { const i = cc.empire?.ipo; if (i) i.index = Math.min(3, i.index * 1.12); cc.stress = clamp((cc.stress ?? 25) + 6); result = "Shares jumped on the news. Now you have to deliver."; done(cc); }, resultText: () => result,
    },
    {
      label: "Defend the long game", sublabel: "Honesty, for better or worse",
      effect: (cc) => { const i = cc.empire?.ipo; if (i) i.index = Math.min(3, i.index * (Math.random() < 0.55 ? 1.07 : 0.92)); result = "You said what you believed. The market made up its own mind."; done(cc); }, resultText: () => result,
    },
    {
      label: `Take it private (${money(cost)})`, sublabel: "Buy everyone out", disabled: c.money < cost,
      effect: (cc) => { takePrivate(cc); result = "You bought every share back. The activists were furious. It's yours again."; done(cc); }, resultText: () => result, tone: "danger",
    },
  ]);
});
