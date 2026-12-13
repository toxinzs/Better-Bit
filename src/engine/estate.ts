import { Character, EventChoice, LifeEvent, WorldState } from "../types";
import { registerDecision, queueDecision, finishDecision } from "./decisionQueue";
import { changeStat } from "./stats";
import { clamp } from "./util";
import { livingIndex } from "./where";
import { money } from "./personMemory";
import { remember } from "./memory";
import { ageOf } from "./people";
import { yearlyCosts } from "./hardship";

import { random } from "./rng";
// Family money and what you leave behind (v2.20). Parents get old and need help, grown kids come
// home, and at the end your estate is split between the people you chose.

const li = (c: Character) => livingIndex(c.originRegion);
const eventFor = (id: string, text: string, choices: EventChoice[]): LifeEvent => ({ id, minAge: 0, maxAge: 999, who: "", logText: () => "", text: () => text, choices });

export type WillTo = "family" | "partner" | "charity" | "split";
export const WILL_LABEL: Record<WillTo, string> = {
  family: "Your children (or closest family)",
  partner: "Your partner first, then your children",
  charity: "Charity",
  split: "Half to family, half to charity",
};

export function setWill(c: Character, to: WillTo): void {
  c.will = { to, madeAge: c.age };
  c.yearLog.push(`You updated your will: ${WILL_LABEL[to].toLowerCase()}.`);
}

// ------------------------------------------------------------------ the estate

export function estateTaxRate(c: Character, gross: number): number {
  const exempt = 1_000_000 * li(c);
  return gross <= exempt ? 0 : 0.3;
}

export function settleEstate(c: Character, totalWealth: number): void {
  const gross = Math.max(0, Math.round(totalWealth));
  const tax = Math.round(Math.max(0, gross - 1_000_000 * li(c)) * estateTaxRate(c, gross));
  const debt = 0;
  const net = Math.max(0, gross - tax - debt);
  const to = c.will?.to ?? "family";
  const kids = c.relationships.filter((r) => r.alive && r.type === "child");
  const partner = c.relationships.find((r) => r.alive && (r.type === "partner"));
  const sibs = c.relationships.filter((r) => r.alive && r.type === "sibling");
  // a child who has died is survived by their own: the grandchildren take that share between them
  const deadKids = c.relationships.filter((r) => r.type === "child" && !r.alive && r.status !== "placed");
  const orphaned = c.relationships.filter((r) => r.alive && r.type === "grandchild" && deadKids.some((k) => k.id === r.coParent));
  const heirs = [...kids, ...orphaned];
  const family = heirs.length > 0 ? heirs : sibs.length > 0 ? sibs : [];
  const lines: { name: string; amount: number }[] = [];
  let charity = 0;
  const share = (list: typeof family, amount: number) => { if (list.length === 0) return false; const each = Math.round(amount / list.length); for (const r of list) lines.push({ name: r.name, amount: each }); return true; };
  if (to === "charity") charity = net;
  else if (to === "split") { charity = Math.round(net / 2); if (!share(family.length ? family : partner ? [partner] : [], net - charity)) charity = net; }
  else if (to === "partner" && partner) { lines.push({ name: partner.name, amount: net }); }
  else if (!share(family.length ? family : partner ? [partner] : [], net)) charity = net; // nobody to leave it to
  c.estate = { gross, tax, lines, charity };
  if (charity > 0) c.givingTotal = (c.givingTotal ?? 0) + charity;
  if (gross > 0) c.yearLog.push(`Your estate came to ${money(gross)}${tax > 0 ? `, with ${money(tax)} going in estate tax` : ""}.`);
}

// ------------------------------------------------------------------ family money

export function tickFamilyMoney(c: Character, _world: WorldState): void {
  if (c.age < 24 || c.inJail) return;
  // a grown child staying with you costs money while they're there
  const b = c.boomerang;
  if (b) {
    if (c.age >= b.until) {
      c.boomerang = undefined;
      c.yearLog.push(`${b.name} found a place of their own at last. The house feels quiet.`);
    } else {
      const cost = Math.round(yearlyCosts(c) * 0.12);
      c.money -= cost;
      c.yearLog.push(`${b.name} is still living with you. It costs you about ${money(cost)} a year.`);
    }
  }
  if ((c.decisions ?? []).some((d) => d.kind === "fmCare" || d.kind === "fmBoomerang")) return;
  // an elderly parent who can't cope on their own
  const parent = c.relationships.find((r) => r.alive && (r.type === "mother" || r.type === "father") && ageOf(c, r) >= 72);
  if (parent && c.age >= 28 && c.age <= 66 && c.careAsked !== c.age && random() < 0.14) {
    c.careAsked = c.age;
    queueDecision(c, { kind: "fmCare", relId: parent.id });
    return;
  }
  const kid = c.relationships.find((r) => r.alive && r.type === "child" && ageOf(c, r) >= 21 && ageOf(c, r) <= 32 && r.level >= 25);
  if (kid && !c.boomerang && random() < 0.07) queueDecision(c, { kind: "fmBoomerang", relId: kid.id });
}

registerDecision("fmCare", (c, _w, d) => {
  const p = c.relationships.find((r) => r.id === d.relId && r.alive);
  if (!p) return null;
  const first = p.name.split(" ")[0];
  const cost = Math.round(yearlyCosts(c) * 0.35);
  const sib = c.relationships.find((r) => r.alive && r.type === "sibling" && r.level >= 30);
  let result = "";
  const done = (cc: Character) => finishDecision(cc, d.id);
  const choices: EventChoice[] = [
    {
      label: `Pay for their care (${money(cost)})`, sublabel: "A year of help at home", disabled: c.money < cost,
      effect: (cc) => { cc.money -= cost; const pp = cc.relationships.find((r) => r.id === p.id); if (pp) pp.level = clamp(pp.level + 10); changeStat(cc, "happiness", 2, "Looking after family"); remember(cc, "cared_for_parent", `You paid for ${first}'s care when it counted.`, "Family", { who: p.id }); result = `${first} tried to refuse, then cried a little. "I never wanted to be a bother." You told them to stop talking.`; done(cc); },
      resultText: () => result, tone: "good",
    },
  ];
  if (sib) {
    const half = Math.round(cost / 2);
    choices.push({
      label: `Split it with ${sib.name.split(" ")[0]} (${money(half)})`, sublabel: "Fair, if awkward", disabled: c.money < half,
      effect: (cc) => { cc.money -= half; const pp = cc.relationships.find((r) => r.id === p.id); if (pp) pp.level = clamp(pp.level + 5); result = `You and ${sib.name.split(" ")[0]} worked it out over three phone calls and one argument.`; done(cc); },
      resultText: () => result,
    });
  }
  choices.push({
    label: "Explain you can't manage it", sublabel: "They'll cope some other way, or not", tone: "danger",
    effect: (cc) => { const pp = cc.relationships.find((r) => r.id === p.id); if (pp) { pp.level = clamp(pp.level - 12); pp.health = clamp((pp.health ?? 60) - 8); } cc.stress = clamp((cc.stress ?? 25) + 4); result = `${first} said they understood, and that was the worst part. You think about it more than you'd like.`; done(cc); },
    resultText: () => result,
  });
  return eventFor(`fmcare-${d.id}`, `${first} isn't managing on their own any more. A fall, a pile of unopened letters, a carer who costs more than they earn. They haven't asked you for anything, but you can see it.`, choices);
});

registerDecision("fmBoomerang", (c, _w, d) => {
  const k = c.relationships.find((r) => r.id === d.relId && r.alive);
  if (!k) return null;
  const first = k.name.split(" ")[0];
  const help = Math.round(yearlyCosts(c) * 0.15);
  let result = "";
  const done = (cc: Character) => finishDecision(cc, d.id);
  return eventFor(`fmboom-${d.id}`, `${first} calls late in the evening. The job fell through, the lease is up, and they don't want to ask. "Can I stay with you for a bit?"`, [
    {
      label: "Let them move back in", sublabel: "It'll cost you, for a couple of years",
      effect: (cc) => { cc.boomerang = { name: first, until: cc.age + 2 }; const kk = cc.relationships.find((r) => r.id === k.id); if (kk) kk.level = clamp(kk.level + 8); result = `${first} arrived with three bags, a plant and a lot of apologising. The house got louder.`; done(cc); },
      resultText: () => result, tone: "good",
    },
    {
      label: `Send money instead (${money(help)})`, sublabel: "Help without the housemate", disabled: c.money < help,
      effect: (cc) => { cc.money -= help; const kk = cc.relationships.find((r) => r.id === k.id); if (kk) kk.level = clamp(kk.level + 4); result = `${first} got a room in a shared flat with your help. They send a message every week, which is nice.`; done(cc); },
      resultText: () => result,
    },
    {
      label: "Say no", sublabel: "They need to work it out", tone: "danger",
      effect: (cc) => { const kk = cc.relationships.find((r) => r.id === k.id); if (kk) kk.level = clamp(kk.level - 14); result = `"Okay," ${first} said, in a voice that had put the phone down already.`; done(cc); },
      resultText: () => result,
    },
  ]);
});
