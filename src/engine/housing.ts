import { Character, EventChoice, LifeEvent, RentKey } from "../types";
import { registerDecision, queueDecision, finishDecision } from "./decisionQueue";
import { changeStat } from "./stats";
import { clamp } from "./util";
import { ageOf } from "./people";
import { cityOf, livingIndex } from "./where";
import { canRent, moveBackHome, rentFor, rentPlace } from "./location";
import { RENT_OPTIONS, rentOption } from "../data/housing";
import { money } from "./personMemory";

// Why a place matters (v2.18). Space: a couple needs more room than a single person, kids more again,
// and being cramped (or rattling around) shows in your mood. Owners get stability (no rent hikes or
// eviction) and a tax break but pay for every leak and storm. Renters get landlords: rent hikes,
// and the freedom to leave.

const li = (c: Character) => livingIndex(c.originRegion);

const RENT_SPACE: Record<RentKey, number> = { share: 0, studio: 1, onebed: 2, twobed: 3, house: 4 };
const HOME_SPACE: Record<string, number> = { "Studio Apartment": 1, "Starter Home": 3, "Family Home": 4, "Large House": 5, Mansion: 6 };

export function spaceHave(c: Character): number | null {
  const res = c.residence;
  if (!res || res.housing === "family") return null; // the family home is roomy enough
  if (res.housing === "homeless") return -1;
  if (res.housing === "own" && c.home) return HOME_SPACE[c.home.name] ?? 3;
  return RENT_SPACE[res.rentKey ?? "studio"] ?? 1;
}

export function spaceNeed(c: Character): number {
  const partner = c.relationships.some((r) => r.alive && r.type === "partner" && !r.blocked && (r.married || r.engaged || r.level >= 60)) ? 1 : 0;
  const kids = c.relationships.filter((r) => r.alive && r.type === "child" && ageOf(c, r) < 18 && !r.adoption && !r.hidden).length;
  return 1 + partner + Math.min(3, kids);
}

export function spaceLabel(c: Character): { text: string; tone: "ok" | "tight" | "roomy" } | null {
  const have = spaceHave(c);
  if (have === null || have < 0) return null;
  const need = spaceNeed(c);
  if (have < need) return { text: "Cramped for the people you live with", tone: "tight" };
  if (have >= need + 2) return { text: "Plenty of room", tone: "roomy" };
  return { text: "About the right size", tone: "ok" };
}

export function ownRunningCost(price: number): number {
  return Math.round(price * (0.008 + 0.006 + 0.0035)); // property tax + upkeep + home insurance
}

export function renovateCheck(c: Character): { ok: boolean; reason?: string; cost: number } {
  const h = c.home;
  const cost = h ? Math.round(h.value * 0.06) : 0;
  if (!h) return { ok: false, reason: "You don't own a home.", cost };
  if (h.reno !== undefined && c.age - h.reno < 5) return { ok: false, reason: "You renovated recently. Give it a few years.", cost };
  if (c.money < cost) return { ok: false, reason: `You need ${money(cost)}.`, cost };
  return { ok: true, cost };
}

export function renovate(c: Character): boolean {
  const chk = renovateCheck(c);
  const h = c.home;
  if (!chk.ok || !h) return false;
  c.money -= chk.cost;
  h.value = Math.round(h.value * 1.1);
  h.reno = c.age;
  changeStat(c, "happiness", 4, "Your renovated home");
  c.yearLog.push(`You renovated your ${h.name}. -${money(chk.cost)}, and it's worth about 10% more.`);
  return true;
}

export function tickHousing(c: Character): void {
  const res = c.residence;
  if (!res || c.age < 18 || c.inJail) return;
  const home = c.home;

  // a bodged repair comes back to bite
  if (home && home.damage && Math.random() < 0.6) {
    const bill = Math.round(home.value * 0.03);
    c.money -= bill;
    home.value = Math.round(home.value * 0.98);
    home.damage = 0;
    c.yearLog.push(`The patch-up on your ${home.name} finally gave way. The proper repair came to ${money(bill)}.`);
  }

  // owning: stability and roots
  if (res.housing === "own" && home) {
    const years = c.age - res.since;
    changeStat(c, "happiness", years < 5 ? 2 : 1, "A home of your own");
    c.stress = clamp((c.stress ?? 25) - 2);
  }
  // adults still at home
  if (res.housing === "family" && c.age >= 25) changeStat(c, "happiness", -2, "Still living at home");

  // space
  const have = spaceHave(c);
  if (have !== null && have >= 0) {
    const need = spaceNeed(c);
    if (have < need) {
      changeStat(c, "happiness", -2, "Cramped at home");
      c.stress = clamp((c.stress ?? 25) + 3);
      if (Math.random() < 0.3) c.yearLog.push("There isn't enough room for everyone. Tempers fray over the smallest things.");
    } else if (have >= need + 2) changeStat(c, "happiness", 1, "Room to breathe");
  }

  // things that happen to a place
  if ((c.decisions ?? []).some((d) => d.kind === "hLeak" || d.kind === "hRent")) return;
  if (res.housing === "own" && home) {
    if (Math.random() < 0.1) queueDecision(c, { kind: "hLeak", data: { v: Math.random() < 0.65 ? "leak" : "storm" } });
  } else if (res.housing === "rent" && res.rent && Math.random() < 0.12) {
    queueDecision(c, { kind: "hRent" });
  }
}

const eventFor = (id: string, text: string, choices: EventChoice[]): LifeEvent => ({ id, minAge: 0, maxAge: 999, who: "", logText: () => "", text: () => text, choices });

registerDecision("hLeak", (c, _w, d) => {
  const h = c.home;
  if (!h) return null;
  const storm = d.data?.v === "storm";
  const fix = Math.max(Math.round(600 * li(c)), Math.round(h.value * (storm ? 0.012 : 0.015)));
  const deductible = storm ? Math.round(h.value * 0.005) : fix; // insurance covers storms, not wear
  const patch = Math.round(fix * 0.3);
  let result = "";
  const done = (cc: Character) => finishDecision(cc, d.id);
  const choices: EventChoice[] = [
    {
      label: storm ? `Claim and repair (${money(deductible)} excess)` : `Fix it properly (${money(fix)})`, sublabel: "Done right", disabled: c.money < deductible,
      effect: (cc) => { cc.money -= deductible; result = storm ? "Insurance covered the rest. The builders were in and out in a week." : "A proper job. The plumber charged double for 'a tricky angle'."; done(cc); },
      resultText: () => result, tone: "good",
    },
    {
      label: `Patch it yourself (${money(patch)})`, sublabel: "Might not hold", disabled: c.money < patch,
      effect: (cc) => {
        cc.money -= patch;
        if (cc.home) { if (Math.random() < 0.5) cc.home.damage = 1; }
        result = "You watched a video and bought some sealant. It looks fine. For now.";
        done(cc);
      },
      resultText: () => result,
    },
    {
      label: "Ignore it", sublabel: "The damage spreads", tone: "danger",
      effect: (cc) => { if (cc.home) { cc.home.value = Math.round(cc.home.value * 0.97); cc.home.damage = 1; } changeStat(cc, "happiness", -2, "A house falling apart"); result = "You put a bucket under it and tried not to look up."; done(cc); },
      resultText: () => result,
    },
  ];
  const text = storm
    ? `A storm tears tiles off the roof of your ${h.name} and water finds its way in.`
    : `A damp patch spreads across the ceiling of your ${h.name}. Something in the pipes has given up.`;
  return eventFor(`hleak-${d.id}`, text, choices);
});

registerDecision("hRent", (c, _w, d) => {
  const res = c.residence;
  if (!res || res.housing !== "rent" || !res.rent) return null;
  const rent = res.rent;
  const hiked = Math.round(rent * 1.22);
  let result = "";
  const done = (cc: Character) => finishDecision(cc, d.id);
  const cur = res.rentKey ?? "studio";
  const idx = RENT_SPACE[cur] ?? 1;
  const lowerKey = idx > 0 ? (RENT_OPTIONS[idx - 1].key as RentKey) : null;
  const choices: EventChoice[] = [
    {
      label: `Accept (${money(hiked)} a year)`, sublabel: "Your rent goes up 22%",
      effect: (cc) => { if (cc.residence) cc.residence.rent = hiked; result = "You signed. What else were you going to do?"; done(cc); },
      resultText: () => result,
    },
    {
      label: "Negotiate", sublabel: "Maybe they'll meet you halfway",
      effect: (cc) => {
        if (!cc.residence) return void done(cc);
        const ok = Math.random() < 0.55;
        cc.residence.rent = ok ? Math.round(rent * 1.06) : hiked;
        result = ok ? `The landlord grumbled but settled on ${money(cc.residence.rent)}.` : `"Take it or leave it." You took it. ${money(hiked)} a year.`;
        done(cc);
      },
      resultText: () => result,
    },
  ];
  if (lowerKey) {
    const chk = canRent(c, lowerKey);
    const label = rentOption(lowerKey)?.label.toLowerCase() ?? "a cheaper place";
    choices.push({
      label: `Move to a ${label}`, sublabel: chk.ok ? `${money(rentFor(c, cityOf(c), lowerKey))} a year, plus a deposit` : chk.reason, disabled: !chk.ok,
      effect: (cc) => { rentPlace(cc, lowerKey); result = `You packed up and downsized to a ${label}. Smaller, but it's yours on your terms.`; done(cc); },
      resultText: () => result,
    });
  }
  const parent = c.relationships.some((r) => r.alive && (r.type === "mother" || r.type === "father"));
  if (parent && c.age < 40) {
    choices.push({
      label: "Move back in with family", sublabel: "Free, but you're back in your old room",
      effect: (cc) => { moveBackHome(cc); result = "You boxed up your life and went home. They pretended not to be thrilled."; done(cc); },
      resultText: () => result, tone: "danger",
    });
  }
  return eventFor(`hrent-${d.id}`, `A letter from your landlord: the rent is going up to ${money(hiked)} a year. "Market rates," it says, in a font designed to be unarguable.`, choices);
});
