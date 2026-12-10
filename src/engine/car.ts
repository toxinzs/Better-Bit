import { Character, EventChoice, LifeEvent } from "../types";
import { registerDecision, queueDecision, finishDecision } from "./decisionQueue";
import { changeStat } from "./stats";
import { clamp, randomInt } from "./util";
import { cityOf, livingIndex } from "./where";
import { money } from "./personMemory";
import { remember } from "./memory";

import { random } from "./rng";
// Cars that matter (v2.18). A car loses value every year, wears out, costs insurance, breaks down and
// crashes, and can be financed (and repossessed: see debt.ts). In return it gets you to work: without
// one, a small-town job costs you pay in missed shifts, and a big city makes it optional.

export const CAR_COMFORT: Record<string, number> = { "Used Sedan": 0, "New Sedan": 1, SUV: 1, "Sports Car": 2, "Luxury Car": 3 };
const li = (c: Character) => livingIndex(c.originRegion);

export type Transit = "good" | "fair" | "poor";
export function transitOf(c: Character): Transit {
  const t = cityOf(c).tier;
  return t === "capital" || t === "big" ? "good" : t === "mid" ? "fair" : "poor";
}
export const TRANSIT_TEXT: Record<Transit, string> = {
  good: "Good transit: a car is optional here, and parking costs extra.",
  fair: "Patchy transit: you can manage without a car, but it costs you.",
  poor: "Little transit: without a car you'll miss shifts and lose pay.",
};

// pay lost to missing shifts and lateness when you commute without a car
export function commuteFactor(c: Character): number {
  if (c.car || !c.job || c.age < 18) return 1;
  const t = transitOf(c);
  return t === "good" ? 1 : t === "fair" ? 0.96 : 0.9;
}

export function insuranceCost(c: Character): number {
  const car = c.car;
  if (!car) return 0;
  let cost = Math.max(450, car.value * 0.035 + 300) * li(c);
  if (c.age < 25) cost *= 1.7;
  if (c.criminalRecord) cost *= 1.3;
  if ((car.surchargeUntil ?? 0) > c.age) cost *= 1.3;
  return Math.round(cost);
}
export const serviceCost = (c: Character): number => Math.round(350 * li(c));
export const repairCost = (c: Character): number => Math.round(Math.max(500 * li(c), (c.car?.value ?? 0) * 0.2 + 350 * li(c)));
export const parkingCost = (c: Character): number => (transitOf(c) === "good" && c.car ? Math.round(700 * li(c)) : 0);

export function condLabel(cond: number): string {
  if (cond >= 80) return "Excellent";
  if (cond >= 60) return "Good";
  if (cond >= 40) return "Worn";
  if (cond >= 20) return "Rough";
  return "Falling apart";
}

export function serviceCar(c: Character): boolean {
  const car = c.car;
  const cost = serviceCost(c);
  if (!car || car.serviced === c.age || c.money < cost) return false;
  c.money -= cost;
  car.cond = clamp((car.cond ?? 70) + 25);
  car.serviced = c.age;
  c.yearLog.push(`You had your ${car.name} serviced. -${money(cost)}`);
  return true;
}

export function tickCar(c: Character): void {
  const car = c.car;
  if (!car) {
    // no wheels in a place that needs them
    if (c.age >= 18 && c.job && transitOf(c) === "poor") changeStat(c, "happiness", -1, "Stuck without a car");
    return;
  }
  car.cond ??= 70;
  car.bought ??= c.age;
  car.paid ??= car.value;
  car.value = Math.max(300, Math.round(car.value * 0.88));
  car.cond = clamp(car.cond - randomInt(6, 12));
  const ins = insuranceCost(c);
  const park = parkingCost(c);
  if (ins + park > 0) {
    c.money -= ins + park;
    const b = c.budget && c.budget.age === c.age ? c.budget : (c.budget = { age: c.age, income: 0, tax: 0, rent: 0, living: 0, upkeep: 0 });
    b.upkeep += ins + park;
    c.yearLog.push(`Insurance${park ? " and parking" : ""} for your ${car.name} came to ${money(ins + park)}.`);
  }
  const comfort = CAR_COMFORT[car.name] ?? 0;
  if (car.cond >= 40) {
    if (c.age < 25) changeStat(c, "happiness", 2, "The freedom of the road");
    else if (comfort >= 2) changeStat(c, "happiness", 1, "A car you love");
  }
  const pending = (c.decisions ?? []).some((d) => d.kind === "eCarBreak" || d.kind === "eCarCrash");
  if (pending) return;
  const breakChance = car.cond < 45 ? 0.25 + (45 - car.cond) / 100 : 0.03;
  if (car.cond <= 8 || random() < breakChance) queueDecision(c, { kind: "eCarBreak" });
  else if (random() < (c.age < 25 ? 0.07 : 0.035)) queueDecision(c, { kind: "eCarCrash" });
}

// selling or scrapping a car: any loan on it is paid out of the proceeds first
export function settleCarLoan(c: Character, proceeds: number): number {
  const loan = (c.loans ?? []).find((l) => l.collateral === "car");
  if (!loan) return proceeds;
  const pay = Math.min(proceeds, loan.balance);
  loan.balance -= pay;
  if (loan.balance <= 0) c.loans = (c.loans ?? []).filter((l) => l.id !== loan.id);
  else {
    loan.collateral = undefined; // the car's gone, but you still owe the rest
    c.yearLog.push(`You still owe ${money(loan.balance)} on a car you no longer have.`);
  }
  return proceeds - pay;
}

const eventFor = (id: string, text: string, choices: EventChoice[]): LifeEvent => ({ id, minAge: 0, maxAge: 999, who: "", logText: () => "", text: () => text, choices });

registerDecision("eCarBreak", (c, _w, d) => {
  const car = c.car;
  if (!car) return null;
  const fix = repairCost(c);
  const patch = Math.round(fix * 0.4);
  const junk = Math.round(car.value * 0.3);
  let result = "";
  const done = (cc: Character) => finishDecision(cc, d.id);
  const scrap = (cc: Character) => {
    const k = cc.car;
    if (!k) return;
    const left = settleCarLoan(cc, junk);
    cc.money += left;
    cc.car = null;
    cc.yearLog.push(`You scrapped your ${k.name} for ${money(junk)}.`);
  };
  const choices: EventChoice[] = [
    {
      label: `Repair it properly (${money(fix)})`, sublabel: "Good as it'll get", disabled: c.money < fix,
      effect: (cc) => { if (cc.car) { cc.money -= fix; cc.car.cond = clamp((cc.car.cond ?? 30) + 40); } result = "The mechanic whistled at the bill, then handed back the keys. It runs like it should."; done(cc); },
      resultText: () => result, tone: "good",
    },
    {
      label: `Patch it up (${money(patch)})`, sublabel: "It'll limp along", disabled: c.money < patch,
      effect: (cc) => { if (cc.car) { cc.money -= patch; cc.car.cond = clamp((cc.car.cond ?? 30) + 15); } result = "A bodge job. It starts, mostly, and the noise is back by spring."; done(cc); },
      resultText: () => result,
    },
    {
      label: `Scrap it (${money(junk)})`, sublabel: "Be carless",
      effect: (cc) => { scrap(cc); changeStat(cc, "happiness", -2, "Losing your car"); result = "It went away on a flatbed. You stood on the pavement for a while."; done(cc); },
      resultText: () => result, tone: "danger",
    },
  ];
  return eventFor(`ecarbreak-${d.id}`, `Your ${car.name} dies on the road. Steam, a smell like burnt toast, and a tow truck. The mechanic says it's ${condLabel(car.cond ?? 30).toLowerCase()}.`, choices);
});

registerDecision("eCarCrash", (c, _w, d) => {
  const car = c.car;
  if (!car) return null;
  const deductible = Math.round(600 * li(c));
  const own = Math.round(1800 * li(c) + car.value * 0.05);
  let result = "";
  const done = (cc: Character) => finishDecision(cc, d.id);
  const choices: EventChoice[] = [
    {
      label: `Claim on insurance (${money(deductible)} excess)`, sublabel: "Premiums rise for 3 years", disabled: c.money < deductible,
      effect: (cc) => { if (cc.car) { cc.money -= deductible; cc.car.cond = clamp(Math.max(cc.car.cond ?? 50, 60)); cc.car.surchargeUntil = cc.age + 3; } result = "The insurer sorted it. Next year's premium will remind you."; done(cc); },
      resultText: () => result,
    },
    {
      label: `Pay for it yourself (${money(own)})`, sublabel: "No claim on record", disabled: c.money < own,
      effect: (cc) => { if (cc.car) { cc.money -= own; cc.car.cond = clamp(Math.max(cc.car.cond ?? 50, 60)); } result = "Out of your own pocket. It hurt, but your record stays clean."; done(cc); },
      resultText: () => result, tone: "good",
    },
    {
      label: "Drive away", sublabel: "Risky: that's a crime", tone: "danger",
      effect: (cc) => {
        if (random() < 0.55) { result = "Nobody saw. You drove home with your heart in your throat, and the dent stays."; if (cc.car) cc.car.cond = clamp((cc.car.cond ?? 50) - 15); }
        else {
          const fine = Math.round(2500 * li(cc));
          cc.money -= fine;
          cc.criminalRecord = true;
          remember(cc, "hit_and_run", "You drove away from a crash. Someone got your number plate.", "Trouble");
          result = `A witness took your plate. Hit and run: a ${money(fine)} fine and a criminal record.`;
        }
        cc.stress = clamp((cc.stress ?? 25) + 6);
        done(cc);
      },
      resultText: () => result,
    },
  ];
  return eventFor(`ecarcrash-${d.id}`, `Brakes, a bang, and a crumpled panel. You've hit another car in traffic. Nobody is hurt, but there's a dent and a driver glaring at you.`, choices);
});
