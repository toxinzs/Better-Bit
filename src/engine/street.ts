import { Character, EventChoice, LifeEvent, SleepSpot, Street } from "../types";
import { registerDecision, queueDecision, finishDecision } from "./decisionQueue";
import { changeStat } from "./stats";
import { clamp, randomInt } from "./util";
import { cityOf, livingIndex } from "./where";
import { depositFor, moveCost, rentFor, rentPlace } from "./location";
import { addPerson } from "./people";
import { use } from "./addiction";
import { remember } from "./memory";
import { money } from "./personMemory";

// Life without an address (v2.19). Losing a home is not a single bad year: you choose where you sleep,
// keep (or lose) your ID, find day work, get noticed by outreach workers, wait on a housing list, and
// every way back has a cost and a catch. Long stretches wear you down and make everything harder.

const li = (c: Character) => livingIndex(c.originRegion);

export const SLEEP_LABEL: Record<SleepSpot, string> = { rough: "Sleep rough", shelter: "A shelter bed", couch: "A friend's couch", car: "Your car" };
export const SLEEP_BLURB: Record<SleepSpot, string> = {
  rough: "Free, but you're exposed. Health, mood and theft all suffer.",
  shelter: "Safer and warmer, and it connects you to caseworkers. Beds aren't guaranteed.",
  couch: "Easiest on you, hardest on the friendship. People don't stay patient forever.",
  car: "A roof of sorts, and somewhere to keep your things. Tickets and tow trucks are a risk.",
};

export const isHomeless = (c: Character): boolean => c.residence?.housing === "homeless";

export function startStreet(c: Character): Street {
  const st: Street = { since: c.residence?.since ?? c.age, years: 0, id: Math.random() < 0.65, sleeps: c.car ? "car" : "rough" };
  c.street = st;
  remember(c, "was_homeless", "You lost your home and spent time with nowhere of your own. You know what the bottom of the ladder looks like.", "Money");
  return st;
}

export const streetOf = (c: Character): Street | null => (isHomeless(c) ? c.street ?? startStreet(c) : null);

const friendOf = (c: Character) => c.relationships.find((r) => r.alive && (r.type === "friend" || r.type === "sibling") && r.level >= 25 && c.age - (r.bornOffset ?? 0) >= 18);

export function canSleep(c: Character, spot: SleepSpot): { ok: boolean; reason?: string } {
  if (spot === "car" && !c.car) return { ok: false, reason: "You don't have a car." };
  if (spot === "couch" && !friendOf(c)) return { ok: false, reason: "No one close enough to ask." };
  return { ok: true };
}

export function setSleep(c: Character, spot: SleepSpot): { ok: boolean; msg: string } {
  const st = streetOf(c);
  if (!st) return { ok: false, msg: "You have a place to live." };
  const chk = canSleep(c, spot);
  if (!chk.ok) return { ok: false, msg: chk.reason ?? "Not possible." };
  if (spot === "shelter") {
    if (st.bed === c.age) return { ok: false, msg: "You already tried for a bed this year." };
    st.bed = c.age;
    const chance = 0.55 + (st.contact ? 0.25 : 0);
    if (Math.random() > chance) return { ok: false, msg: "Every bed was taken. You're on the list for next year." };
  }
  st.sleeps = spot;
  return { ok: true, msg: spot === "shelter" ? "You got a bed." : `You're sleeping ${spot === "rough" ? "rough" : spot === "car" ? "in your car" : "on a friend's couch"}.` };
}

export type StreetAction = "labour" | "food" | "id" | "outreach" | "waitlist";

export function streetActionCheck(c: Character, kind: StreetAction): { ok: boolean; reason?: string; cost?: number } {
  const st = streetOf(c);
  if (!st) return { ok: false, reason: "You have a place to live." };
  if (c.inJail) return { ok: false, reason: "Not from behind bars." };
  switch (kind) {
    case "labour": return st.labour === c.age ? { ok: false, reason: "You've done your day labour this year." } : c.age < 16 ? { ok: false, reason: "You're too young." } : { ok: true };
    case "food": return st.fed === c.age ? { ok: false, reason: "You've used the food bank this year." } : { ok: true };
    case "id": { const cost = Math.round(70 * li(c)); return st.id ? { ok: false, reason: "You already have ID.", cost } : c.money < cost ? { ok: false, reason: `You need ${money(cost)} for the fee.`, cost } : { ok: true, cost }; }
    case "outreach": return st.contact ? { ok: false, reason: "A caseworker already knows you." } : { ok: true };
    case "waitlist": return st.waitlist !== undefined ? { ok: false, reason: `You've been on the list since ${st.waitlist}.` } : !st.contact ? { ok: false, reason: "Find an outreach worker or shelter first. The list is by referral." } : { ok: true };
  }
}

export function streetAct(c: Character, kind: StreetAction): { ok: boolean; msg: string } {
  const chk = streetActionCheck(c, kind);
  const st = streetOf(c);
  if (!chk.ok || !st) return { ok: false, msg: chk.reason ?? "Not possible." };
  switch (kind) {
    case "labour": {
      st.labour = c.age;
      const pay = Math.round(randomInt(1800, 4800) * li(c));
      c.money += pay;
      c.stress = clamp((c.stress ?? 25) + 3);
      let msg = `Cash-in-hand work: ${money(pay)}.`;
      if (Math.random() < 0.12) { changeStat(c, "health", -7, "Hurt on a labour job"); msg += " You hurt your back on the last job."; }
      c.yearLog.push(msg);
      return { ok: true, msg };
    }
    case "food": {
      st.fed = c.age;
      changeStat(c, "health", 2, "Regular meals");
      changeStat(c, "happiness", 1, "A hot meal");
      const msg = "You ate at a food bank. A volunteer asked your name and remembered it.";
      c.yearLog.push(msg);
      return { ok: true, msg };
    }
    case "id": {
      const cost = chk.cost ?? 70;
      const chance = 0.7 + (st.contact ? 0.15 : 0) + (st.sleeps === "shelter" ? 0.1 : 0);
      if (Math.random() < chance) { c.money -= cost; st.id = true; const msg = `You got your ID replaced. -${money(cost)}`; c.yearLog.push(msg); return { ok: true, msg }; }
      return { ok: false, msg: "They sent you away: you need proof of an address first. Try again, or ask a caseworker." };
    }
    case "outreach": {
      if (Math.random() < 0.8) { st.contact = true; const msg = "You found a drop-in centre. A caseworker took your details."; c.yearLog.push(msg); return { ok: true, msg }; }
      return { ok: false, msg: "The drop-in was full today. Try again." };
    }
    case "waitlist": {
      st.waitlist = c.age;
      const msg = "You're on the housing list. These things take time, so keep going.";
      c.yearLog.push(msg);
      return { ok: true, msg };
    }
  }
}

// ------------------------------------------------------------------ the year

function exitStreet(c: Character, how: string): void {
  c.street = undefined;
  c.yearLog.push(how);
  remember(c, "left_streets", "You got off the street. You still check where the exits are in every room.", "Money");
}

export function tickStreet(c: Character): void {
  const res = c.residence;
  if (!res || res.housing !== "homeless") {
    if (c.street) c.street = undefined;
    return;
  }
  const st = c.street ?? startStreet(c);
  const fresh = st.years === 0 && st.since === c.age;
  st.years += 1;

  // a way back under your own steam
  const city = cityOf(c);
  const need = depositFor(rentFor(c, city, "share")) + Math.round(moveCost(c, city) * 0.4);
  if (c.money >= need && (c.job || c.partTime) && st.id && rentPlace(c, "share")) {
    exitStreet(c, "You saved enough for a room in a shared house. You're off the street.");
    return;
  }
  if (c.money >= need * 1.6 && st.id && !c.job && rentPlace(c, "share")) {
    exitStreet(c, "You put together enough for a deposit and found a room. It's a start.");
    return;
  }

  // where you slept
  if (st.sleeps === "car" && !c.car) st.sleeps = "rough";
  if (st.sleeps === "couch" && !friendOf(c)) st.sleeps = "rough";
  switch (st.sleeps) {
    case "rough":
      changeStat(c, "health", -4, "Sleeping rough");
      changeStat(c, "happiness", -6, "Sleeping rough");
      c.stress = clamp((c.stress ?? 25) + 6);
      c.yearLog.push("You have nowhere of your own to live. Every night is a scramble for somewhere to lie down.");
      break;
    case "shelter":
      changeStat(c, "health", -1, "Shelter life");
      changeStat(c, "happiness", -3, "Shelter life");
      c.stress = clamp((c.stress ?? 25) + 3);
      c.yearLog.push("You sleep in a shelter. Lights out at ten, a locker, a queue for the shower.");
      if (!st.contact && Math.random() < 0.4) { st.contact = true; c.yearLog.push("A caseworker at the shelter took your details."); }
      if (!st.id && st.contact && Math.random() < 0.3) { st.id = true; c.yearLog.push("A caseworker helped you replace your ID."); }
      break;
    case "couch": {
      const f = friendOf(c);
      changeStat(c, "happiness", -2, "Surfing couches");
      if (f) {
        f.level = clamp(f.level - randomInt(4, 9));
        c.yearLog.push(`You're on ${f.name.split(" ")[0]}'s couch. You can feel yourself becoming a burden.`);
        if (f.level < 18) { st.sleeps = "rough"; c.yearLog.push(`${f.name.split(" ")[0]} finally asked you to go.`); }
      }
      break;
    }
    case "car":
      changeStat(c, "health", -1, "Sleeping in a car");
      changeStat(c, "happiness", -3, "Sleeping in a car");
      c.stress = clamp((c.stress ?? 25) + 4);
      c.yearLog.push("You sleep in your car, windows steamed, one eye open for the knock on the glass.");
      if (Math.random() < 0.12) { const fine = Math.round(220 * li(c)); c.money -= fine; c.yearLog.push(`A parking ticket for sleeping in the car. -${money(fine)}`); }
      break;
  }
  if (st.years >= 3) { changeStat(c, "health", -2, "Years on the street"); c.yearLog.push("The street has aged you."); }
  // odd jobs, cans, whatever turns up
  if (Math.random() < 0.3) { const gain = Math.round(randomInt(250, 900) * li(c)); c.money += gain; c.yearLog.push(`You scraped together ${money(gain)} from odd jobs and returns.`); }

  // someone out here who gets it
  if (Math.random() < 0.22 && !fresh) {
    const p = addPerson(c, { type: "friend", age: randomInt(22, 58), level: randomInt(45, 65) });
    c.yearLog.push(`You got to know ${p.name.split(" ")[0]}, who has been out here longer than you. They know where the safe doorways are.`);
  }

  // at most one thing happens: a housing placement beats everything else
  if ((c.decisions ?? []).some((d) => d.kind.startsWith("hs"))) return;
  if (st.waitlist !== undefined && c.age - st.waitlist >= 1 && Math.random() < (c.age - st.waitlist >= 3 ? 1 : 0.45)) {
    queueDecision(c, { kind: "hsPlace" });
    return;
  }
  const f = friendOf(c);
  const pool: { w: number; kind: string }[] = [];
  if (f && st.sleeps !== "couch") pool.push({ w: 3, kind: "hsFriend" });
  if (!st.contact) pool.push({ w: 3, kind: "hsHelper" });
  if (st.sleeps === "rough" || st.sleeps === "car") pool.push({ w: 3, kind: "hsRobbed" }, { w: 2, kind: "hsCold" });
  if (st.sleeps === "shelter") pool.push({ w: 1, kind: "hsRobbed" });
  pool.push({ w: 2, kind: "hsGig" }, { w: 1.5, kind: "hsOffer" });
  if (Math.random() < 0.6) {
    const total = pool.reduce((s, p) => s + p.w, 0);
    let r = Math.random() * total;
    for (const p of pool) { r -= p.w; if (r <= 0) { queueDecision(c, { kind: p.kind }); break; } }
  }
}

// ------------------------------------------------------------------ the people and moments

const eventFor = (id: string, text: string, choices: EventChoice[]): LifeEvent => ({ id, minAge: 0, maxAge: 999, who: "", logText: () => "", text: () => text, choices });

registerDecision("hsFriend", (c, _w, d) => {
  const f = friendOf(c);
  if (!f || !isHomeless(c)) return null;
  const first = f.name.split(" ")[0];
  let result = "";
  const done = (cc: Character) => finishDecision(cc, d.id);
  return eventFor(`hsfriend-${d.id}`, `${first} finds you and doesn't make it awkward. "Come stay with me. For a bit. Don't argue."`, [
    {
      label: "Accept the couch", sublabel: "Off the street, for now",
      effect: (cc) => { if (cc.street) { cc.street.sleeps = "couch"; } result = `${first} cleared a space and handed you a spare key. You slept through the night for the first time in a long while.`; done(cc); },
      resultText: () => result, tone: "good",
    },
    {
      label: "Move in properly", sublabel: "Make it a real arrangement, and chip in when you can",
      effect: (cc) => { if (cc.residence) { cc.residence.housing = "family"; cc.residence.since = cc.age; cc.residence.arrears = 0; } cc.street = undefined; const ff = friendOf(cc); if (ff) ff.level = clamp(ff.level + 5); result = `You moved in with ${first}. It isn't yours, but it's a door that locks.`; done(cc); },
      resultText: () => result, tone: "good",
    },
    {
      label: "Say no, for now", sublabel: "Pride is stubborn",
      effect: (cc) => { changeStat(cc, "happiness", -2, "Turning down help"); result = `"Offer stands," ${first} said. You nodded and walked away before your face gave you up.`; done(cc); },
      resultText: () => result,
    },
  ]);
});

registerDecision("hsHelper", (c, _w, d) => {
  const st = c.street;
  if (!st || st.contact || !isHomeless(c)) return null;
  let result = "";
  const done = (cc: Character) => finishDecision(cc, d.id);
  return eventFor(`hshelper-${d.id}`, "A woman in a hi-vis jacket crouches to your level instead of standing over you. \"I'm with the outreach team. No pressure. Can I at least get you a coffee and take your name?\"", [
    {
      label: "Talk to her", sublabel: "Get on the list, maybe get your ID sorted",
      effect: (cc) => {
        const s = cc.street; if (s) { s.contact = true; if (!s.id) s.id = true; if (s.waitlist === undefined) s.waitlist = cc.age; }
        result = "She wrote your name on the list and promised nothing. She also got you a hot drink and a clean pair of socks. That counted for a lot.";
        done(cc);
      },
      resultText: () => result, tone: "good",
    },
    {
      label: "Take the coffee, keep your name", sublabel: "Trust is expensive",
      effect: (cc) => { changeStat(cc, "happiness", 1, "A hot drink"); result = "She left a card and the coffee. The card is still in your pocket."; done(cc); },
      resultText: () => result,
    },
    {
      label: "Wave her off", sublabel: "You've heard it all before",
      effect: (cc) => { result = "She nodded and moved on to the next doorway."; done(cc); },
      resultText: () => result,
    },
  ]);
});

registerDecision("hsRobbed", (c, _w, d) => {
  const st = c.street;
  if (!st || !isHomeless(c)) return null;
  let result = "";
  const done = (cc: Character) => finishDecision(cc, d.id);
  const share = Math.max(0, Math.round(c.money * (0.35 + Math.random() * 0.3)));
  return eventFor(`hsrobbed-${d.id}`, `You wake to a hand in your bag. Whoever it is runs when you move, but they have your things${c.money > 0 ? ` and about ${money(share)} of your cash` : ""}.`, [
    {
      label: "Chase them", sublabel: "You might get it back, or get hurt",
      effect: (cc) => {
        if (Math.random() < 0.45) { result = "You caught up in the alley and they dropped the bag, more scared than you were."; }
        else { cc.money -= Math.min(cc.money, share); changeStat(cc, "health", -10, "Beaten in an alley"); result = "You lost them. Then you lost a fight with someone's friend. Your ribs ache."; }
        done(cc);
      },
      resultText: () => result,
    },
    {
      label: "Let it go", sublabel: "Money is replaceable",
      effect: (cc) => { cc.money -= Math.min(cc.money, share); if (cc.street && Math.random() < 0.3) { cc.street.id = false; } result = cc.street && !cc.street.id ? "They took your wallet, and with it your ID. That's the part that will cost you." : "You counted what was left. Not much."; done(cc); },
      resultText: () => result,
    },
    {
      label: "Report it", sublabel: "Probably nothing will come of it",
      effect: (cc) => { cc.money -= Math.min(cc.money, share); changeStat(cc, "happiness", -2, "Being brushed off"); result = "The officer took a statement and a sigh. You don't expect to hear back."; done(cc); },
      resultText: () => result,
    },
  ]);
});

registerDecision("hsCold", (c, _w, d) => {
  if (!isHomeless(c)) return null;
  let result = "";
  const done = (cc: Character) => finishDecision(cc, d.id);
  const motel = Math.round(110 * li(c));
  return eventFor(`hscold-${d.id}`, "A cold snap hits and the temperature falls past anything you can sleep through. Your fingers stop working properly.", [
    {
      label: `Pay for a motel night (${money(motel)})`, sublabel: "Warm, for one night", disabled: c.money < motel,
      effect: (cc) => { cc.money -= motel; result = "A bed, a shower, a door that locked. You didn't sleep, you just lay there grateful."; done(cc); },
      resultText: () => result, tone: "good",
    },
    {
      label: "Find the warming centre", sublabel: "Crowded, but alive",
      effect: (cc) => { changeStat(cc, "health", -2, "A hard winter"); result = "A hall full of cots and wet coats. Nobody talked, and everybody made it through the night."; done(cc); },
      resultText: () => result,
    },
    {
      label: "Tough it out", sublabel: "It's only one night", tone: "danger",
      effect: (cc) => { const sick = Math.random() < 0.5; changeStat(cc, "health", sick ? -16 : -6, "Exposure"); result = sick ? "It wasn't only one night. The cough that followed lasted weeks." : "You came out of it with frostnip and a new respect for the weather."; done(cc); },
      resultText: () => result,
    },
  ]);
});

registerDecision("hsGig", (c, _w, d) => {
  if (!isHomeless(c)) return null;
  let result = "";
  const done = (cc: Character) => finishDecision(cc, d.id);
  const pay = Math.round(randomInt(1200, 3200) * li(c));
  return eventFor(`hsgig-${d.id}`, "A man with a van and a clipboard is looking for people for a few days' work. Cash, no questions, no paperwork.", [
    {
      label: "Take the work", sublabel: `Promised ${money(pay)}, no contract`,
      effect: (cc) => {
        if (Math.random() < 0.65) { cc.money += pay; result = `Three days of lifting. He paid up in full, and said he'd call. He didn't, but you had ${money(pay)}.`; }
        else { changeStat(cc, "happiness", -3, "Cheated out of pay"); result = "Three days of work and he stopped answering the number. You learned something expensive."; }
        done(cc);
      },
      resultText: () => result,
    },
    {
      label: "Pass", sublabel: "Too good to be true",
      effect: (cc) => { result = "He found someone else within minutes."; done(cc); },
      resultText: () => result,
    },
  ]);
});

registerDecision("hsOffer", (c, _w, d) => {
  if (!isHomeless(c)) return null;
  let result = "";
  const done = (cc: Character) => finishDecision(cc, d.id);
  return eventFor(`hsoffer-${d.id}`, "Someone in the next doorway holds out a little foil. \"First one's free. It makes the night go quicker.\"", [
    {
      label: "Take it", sublabel: "Anything to get through the night", tone: "danger",
      effect: (cc) => { use(cc, "drugs", true); result = "The night did go quicker. The morning was the problem."; done(cc); },
      resultText: () => result,
    },
    {
      label: "Say no", sublabel: "You've got enough going on",
      effect: (cc) => { cc.stress = clamp((cc.stress ?? 25) - 1); result = "\"Suit yourself.\" They shrugged and turned to the wall."; done(cc); },
      resultText: () => result, tone: "good",
    },
  ]);
});

registerDecision("hsPlace", (c, _w, d) => {
  const st = c.street;
  if (!st || !isHomeless(c)) return null;
  const city = cityOf(c);
  const rent = Math.round(rentFor(c, city, "share") * 0.55);
  let result = "";
  const done = (cc: Character) => finishDecision(cc, d.id);
  return eventFor(`hsplace-${d.id}`, `A letter, through a caseworker: after the wait, the housing programme has a room for you. A real one, with a lease, at ${money(rent)} a year while you get back on your feet.`, [
    {
      label: "Take the room", sublabel: `${money(rent)} a year, subsidised`,
      effect: (cc) => {
        const r = cc.residence; if (!r) return void done(cc);
        r.housing = "rent"; r.rentKey = "share"; r.rent = rent; r.subsidy = true; r.since = cc.age; r.arrears = 0;
        exitStreet(cc, "You took the programme room. Your own key. Your own door.");
        changeStat(cc, "happiness", 10, "A room of your own");
        result = "You stood in the doorway for a long time before you went in. Then you sat on the bed and didn't move.";
        done(cc);
      },
      resultText: () => result, tone: "good",
    },
    {
      label: "Turn it down", sublabel: "You'd rather wait for something better",
      effect: (cc) => { if (cc.street) cc.street.waitlist = cc.age; result = "They put you back on the list. You hope you didn't just make a mistake."; done(cc); },
      resultText: () => result, tone: "danger",
    },
  ]);
});
