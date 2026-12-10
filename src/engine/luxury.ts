import { Character, EventChoice, LifeEvent, WorldState } from "../types";
import { luxDef } from "../data/luxury";
import { registerDecision, queueDecision, finishDecision } from "./decisionQueue";
import { addPerson } from "./people";
import { changeStat } from "./stats";
import { hasActiveCondition } from "./worldState";
import { netWorth } from "./assets";
import { groupValue } from "./empire";
import { money } from "./personMemory";
import { remember } from "./memory";

import { random } from "./rng";
// Luxury & status (v2.16). Big spending with consequences: items drift in value, cost money every year, and
// together with your wealth and your giving they set your status, which is how doors open (and who knocks).

export const luxuries = (c: Character) => c.luxuries ?? [];
export const luxuryValue = (c: Character): number => luxuries(c).reduce((a, l) => a + l.value, 0);
export const owns = (c: Character, key: string) => luxuries(c).some((l) => l.key === key);

export function statusParts(c: Character): { items: number; wealth: number; giving: number; total: number } {
  const items = luxuries(c).reduce((a, l) => a + (luxDef(l.key)?.status ?? 0), 0);
  const worth = Math.max(1, netWorth(c) + groupValue(c) + luxuryValue(c));
  const wealth = Math.min(30, Math.max(0, (Math.log10(worth) - 5) * 10));
  const giving = Math.min(20, Math.round((c.givingTotal ?? 0) / 100000));
  return { items, wealth: Math.round(wealth), giving, total: Math.round(Math.min(100, items + wealth + giving)) };
}
export const statusOf = (c: Character): number => statusParts(c).total;

export function statusLabel(n: number): string {
  if (n >= 80) return "A name in every room";
  if (n >= 60) return "Famous in the right circles";
  if (n >= 40) return "Well known";
  if (n >= 20) return "Comfortably noticed";
  if (n >= 8) return "Respectable";
  return "Nobody's watching";
}

export function canBuy(c: Character, key: string): { ok: boolean; reason?: string } {
  const d = luxDef(key);
  if (!d) return { ok: false, reason: "Not for sale." };
  if (c.age < 18) return { ok: false, reason: "You need to be 18." };
  if (c.inJail) return { ok: false, reason: "Not from behind bars." };
  if (owns(c, key)) return { ok: false, reason: "You already have one." };
  if (c.money < d.price) return { ok: false, reason: `You need ${money(d.price)}.` };
  return { ok: true };
}

export function buyLuxury(c: Character, key: string): boolean {
  const d = luxDef(key);
  if (!d || !canBuy(c, key).ok) return false;
  c.money -= d.price;
  (c.luxuries ??= []).push({ key, bought: c.age, paid: d.price, value: d.price });
  changeStat(c, "happiness", 5, `Buying ${d.label.toLowerCase()}`);
  c.yearLog.push(`You bought a ${d.label.toLowerCase()}. -${money(d.price)}`);
  c.fullLog.push({ age: c.age, text: `You bought a ${d.label.toLowerCase()} for ${money(d.price)}.` });
  if (luxuries(c).length === 1) remember(c, "first_luxury", `The first thing you bought just because you could: a ${d.label.toLowerCase()}.`, "Money");
  return true;
}

export function sellLuxury(c: Character, key: string): boolean {
  const l = luxuries(c).find((x) => x.key === key);
  const d = luxDef(key);
  if (!l || !d) return false;
  const get = Math.round(l.value * 0.85);
  c.money += get;
  c.luxuries = luxuries(c).filter((x) => x.key !== key);
  c.yearLog.push(`You sold your ${d.label.toLowerCase()} for ${money(get)}.`);
  return true;
}

export function tickLuxury(c: Character, world: WorldState): void {
  const list = luxuries(c);
  if (!list.length && statusOf(c) < 20) return;
  let upkeep = 0;
  const repo: string[] = [];
  for (const l of [...list]) {
    const d = luxDef(l.key);
    if (!d) continue;
    const drift = d.appr + (random() - 0.5) * 0.06 + (hasActiveCondition(world, "recession") && d.appr > 0 ? -0.08 : 0);
    l.value = Math.max(0, Math.round(l.value * (1 + drift)));
    if (c.money - upkeep >= d.upkeep) upkeep += d.upkeep;
    else {
      // can't pay for it: it goes for a song
      c.money += Math.round(l.value * 0.7);
      c.luxuries = luxuries(c).filter((x) => x.key !== l.key);
      repo.push(d.label.toLowerCase());
    }
  }
  if (upkeep > 0) {
    c.money -= upkeep;
    c.yearLog.push(`Looking after your things cost ${money(upkeep)} this year.`);
    const b = c.budget && c.budget.age === c.age ? c.budget : (c.budget = { age: c.age, income: 0, tax: 0, rent: 0, living: 0, upkeep: 0 });
    b.upkeep += upkeep;
  }
  for (const r of repo) {
    c.yearLog.push(`You couldn't keep up the bills on your ${r}, so it had to go.`);
    changeStat(c, "happiness", -4, "Selling off your things");
  }
  const s = statusOf(c);
  if (s >= 30) changeStat(c, "happiness", s >= 60 ? 2 : 1, "Being somebody");
  if (s >= 20 && c.age >= 25 && !(c.decisions ?? []).some((d) => d.kind === "eGala") && random() < 0.06) queueDecision(c, { kind: "eGala" });
}

const eventFor = (id: string, text: string, choices: EventChoice[]): LifeEvent => ({ id, minAge: 0, maxAge: 999, who: "", logText: () => "", text: () => text, choices });

registerDecision("eGala", (c, _w, d) => {
  let result = "";
  const done = (cc: Character) => finishDecision(cc, d.id);
  const pay = Math.max(25000, Math.round(Math.min(c.money * 0.02, 400000) / 5000) * 5000);
  return eventFor(`egala-${d.id}`, "An invitation arrives on card stock thick enough to stop a door: a charity gala, black tie, a seat at the top table if your name goes on a very large cheque.", [
    {
      label: `Take the table (${money(pay)})`, sublabel: "Meet people who matter", disabled: c.money < pay,
      effect: (cc) => {
        cc.money -= pay;
        cc.givingTotal = (cc.givingTotal ?? 0) + pay;
        const p = addPerson(cc, { type: "friend", age: 38 + Math.floor(random() * 25), level: 55, fields: { job: "Patron of the arts", wealth: 90, favor: 70 } });
        result = `You gave ${money(pay)} and spent the night beside ${p.name}, who has opinions about everything and a number you can call.`;
        done(cc);
      },
      resultText: () => result,
      tone: "good",
    },
    { label: "Go, but keep your wallet shut", sublabel: "A pleasant, forgettable night", effect: (cc) => { changeStat(cc, "happiness", 2, "A glamorous night out"); result = "You drank their champagne and left before the auction."; done(cc); }, resultText: () => result },
    { label: "Send regrets", sublabel: "Not your scene", effect: (cc) => { result = "You sent a polite note. The seat went to someone who wanted it."; done(cc); }, resultText: () => result },
  ]);
});

