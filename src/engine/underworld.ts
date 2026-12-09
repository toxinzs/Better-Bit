import { Character, EventChoice, Front, FrontType, LifeEvent, WorldState } from "../types";
import { CrimeDef, crimeById } from "../data/crimes";
import { registerDecision, queueDecision, finishDecision } from "./decisionQueue";
import { changeStat } from "./stats";
import { clamp, randomInt } from "./util";
import { livingIndex } from "./where";
import { money } from "./personMemory";
import { remember } from "./memory";
import { buildArrestEvent, goFugitive } from "./crime";
import { ug, addHeat, addRep, isLayingLow, dirtyCash } from "./ugState";

// The underworld (v2.23). A criminal life with a shape: the police remember you (heat), the street
// knows you (rep), the cash you can't explain follows you around, and the people who love you
// start asking questions. None of it ends when you stop. It decays, slowly, if you let it.

const li = (c: Character) => livingIndex(c.originRegion);
const eventFor = (id: string, text: string, choices: EventChoice[]): LifeEvent => ({ id, minAge: 0, maxAge: 999, who: "", logText: () => "", text: () => text, choices });
const first = (n: string) => n.split(" ")[0];
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];

// Charges that aren't in the crime menu but can be brought against you.
export const PROCEEDS: CrimeDef = { id: "proceeds", label: "possess the proceeds of crime", tier: "moderate", minAge: 0, successBase: 0, rewardMin: 0, rewardMax: 0, sentenceMinYears: 1, sentenceMaxYears: 4, bailAmount: 6000 };
export const LAUNDERING: CrimeDef = { id: "laundering", label: "launder money", tier: "serious", minAge: 0, successBase: 0, rewardMin: 0, rewardMax: 0, sentenceMinYears: 3, sentenceMaxYears: 8, bailAmount: 15000 };
export const SCORE_CRIME: CrimeDef = { id: "score", label: "carry out an armed robbery", tier: "serious", minAge: 0, successBase: 0, rewardMin: 0, rewardMax: 0, sentenceMinYears: 4, sentenceMaxYears: 12, bailAmount: 25000, harm: 3 };
export const lookupCrime = (id?: string): CrimeDef | undefined => (id === "proceeds" ? PROCEEDS : id === "laundering" ? LAUNDERING : id === "score" ? SCORE_CRIME : id ? crimeById(id) : undefined);

// A decision that is an arrest: every choice ends the decision, and the court sequence chains on.
function arrestAsDecision(ev: LifeEvent, id: string): LifeEvent {
  return { ...ev, choices: (ev.choices ?? []).map((ch) => ({ ...ch, effect: (cc: Character, ww: WorldState) => { finishDecision(cc, id); return ch.effect(cc, ww); } })) };
}
registerDecision("ugCaught", (c, _w, d) => {
  const crime = lookupCrime((d.data as { crimeId?: string } | undefined)?.crimeId);
  if (!crime) return null;
  const u = ug(c);
  u.fugitive = undefined;
  return arrestAsDecision(buildArrestEvent(crime, c, { flightYears: 2, evidence: 0.1 }), d.id);
});
registerDecision("ugArrest", (c, _w, d) => {
  const crime = lookupCrime((d.data as { crimeId?: string } | undefined)?.crimeId);
  if (!crime) return null;
  const evidence = Number((d.data as { evidence?: number } | undefined)?.evidence ?? 0);
  return arrestAsDecision(buildArrestEvent(crime, c, { evidence }), d.id);
});

// ------------------------------------------------------------------ laying low, going straight

export function layLow(c: Character): { ok: boolean; msg: string } {
  if (!c.under) return { ok: false, msg: "You've got nothing to lie low from." };
  const u = c.under;
  u.lowUntil = c.age + 2;
  c.yearLog.push("You're lying low. No jobs, no phone calls, nothing that could be traced back.");
  return { ok: true, msg: "You're lying low for two years." };
}

export function goStraight(c: Character): { ok: boolean; msg: string } {
  const u = c.under;
  if (!u) return { ok: false, msg: "There's nothing to leave." };
  if (u.fugitive) return { ok: false, msg: "You can't go straight while there's a warrant out." };
  if (u.syndicate) {
    const price = Math.round(Math.max(5000, c.money * 0.15));
    if (c.money < price) return { ok: false, msg: `They'll let you walk if you can pay ${money(price)}. You can't.` };
    c.money -= price;
    u.syndicate = undefined;
    u.rep = Math.max(0, u.rep - 20);
    c.yearLog.push(`You bought your way out of ${price > 0 ? "the organisation" : ""}. It cost ${money(price)} and a conversation you'll replay for years.`);
  }
  u.crew = [];
  u.cleanSince = c.age;
  u.lowUntil = c.age + 3;
  remember(c, "went_straight", "You walked away from the life.", "Trouble", { unique: true });
  c.yearLog.push("You told everyone you were done. Most of them didn't believe you, yet.");
  return { ok: true, msg: "You've left the life." };
}

// ------------------------------------------------------------------ dirty money

export type FrontDef = { type: FrontType; label: string; cost: number; capacity: number; names: string[] };
export const FRONT_DEFS: FrontDef[] = [
  { type: "carwash", label: "Car wash", cost: 35_000, capacity: 25_000, names: ["Sparkle Hand Wash", "Bay 4 Auto Spa", "Clean Run"] },
  { type: "laundromat", label: "Laundromat", cost: 55_000, capacity: 40_000, names: ["Suds & Co", "Wash Day", "The Spin Cycle"] },
  { type: "nails", label: "Nail salon", cost: 70_000, capacity: 50_000, names: ["Lotus Nails", "Polish Lounge", "Velvet Hands"] },
  { type: "bar", label: "Bar", cost: 120_000, capacity: 90_000, names: ["The Anchor", "Last Orders", "Corner Light"] },
  { type: "restaurant", label: "Restaurant", cost: 200_000, capacity: 150_000, names: ["Rosa's Table", "Little Harbour", "The Blue Plate"] },
];
export const frontDef = (t: FrontType) => FRONT_DEFS.find((f) => f.type === t)!;
export const frontCost = (c: Character, d: FrontDef) => Math.round(d.cost * li(c));

export function buyFront(c: Character, type: FrontType): { ok: boolean; msg: string } {
  const d = FRONT_DEFS.find((f) => f.type === type);
  const u = ug(c);
  if (!d) return { ok: false, msg: "Not a thing." };
  if (c.inJail) return { ok: false, msg: "Not from in here." };
  if (c.age < 21) return { ok: false, msg: "You need to be 21 to hold a licence." };
  if (u.fronts.length >= 3) return { ok: false, msg: "Three fronts is already a lot of paperwork." };
  const cost = frontCost(c, d);
  if (c.money < cost) return { ok: false, msg: `You need ${money(cost)}.` };
  c.money -= cost;
  const f: Front = { type, name: pick(d.names), since: c.age, capacity: Math.round(d.capacity * li(c)) };
  u.fronts.push(f);
  c.yearLog.push(`You bought ${f.name}, a ${d.label.toLowerCase()}, on paper. It does real business, and it has room for more.`);
  return { ok: true, msg: `You bought ${f.name}.` };
}

export type LaunderOption = { key: "front" | "business" | "gamble"; label: string; fee: number; room: number; note: string };
export function launderOptions(c: Character): LaunderOption[] {
  const u = c.under;
  if (!u) return [];
  const used = u.washedBy ?? {};
  const out: LaunderOption[] = [];
  const cap = u.fronts.reduce((a, f) => a + f.capacity, 0);
  out.push({ key: "front", label: "Run it through a front", fee: 0.12, room: Math.max(0, cap - (used.front ?? 0)), note: cap > 0 ? `${money(cap)} a year of capacity` : "You don't own a front yet." });
  const rev = c.business?.lastRevenue ?? 0;
  out.push({ key: "business", label: "Through your business", fee: 0.18, room: Math.max(0, Math.round(rev * 0.25) - (used.business ?? 0)), note: rev > 0 ? `Up to a quarter of its revenue (${money(rev * 0.25)})` : "You don't run a business." });
  out.push({ key: "gamble", label: "Gamble it clean", fee: 0.3, room: Math.max(0, 1_000_000 - (used.gamble ?? 0)), note: "No questions asked. A third of it gets lost on the way." });
  return out;
}

export function launder(c: Character, key: LaunderOption["key"], amount: number): { ok: boolean; msg: string } {
  const u = c.under;
  if (!u) return { ok: false, msg: "No dirty money to wash." };
  const opt = launderOptions(c).find((o) => o.key === key);
  if (!opt) return { ok: false, msg: "Not an option." };
  const a = Math.round(Math.min(amount, dirtyCash(c), opt.room));
  if (a <= 0) return { ok: false, msg: opt.room <= 0 ? "No room left there this year." : "Nothing to wash." };
  const fee = Math.round(a * opt.fee);
  c.money -= fee;
  u.dirty -= a;
  u.laundered += a;
  u.washedThisYear += a;
  (u.washedBy ??= {})[key] = (u.washedBy[key] ?? 0) + a;
  c.yearLog.push(`You washed ${money(a)} through ${key === "front" ? "your fronts" : key === "business" ? "the business" : "the tables"}. It cost ${money(fee)} to make it respectable.`);
  return { ok: true, msg: `Washed ${money(a)}.` };
}

// How much of what you own could you explain to a tax inspector?
export function legitIncome(c: Character): number {
  const u = c.under;
  return (c.job?.salary ?? 0) + (c.partTime?.salary ?? 0) + Math.round((c.business?.lastProfit ?? 0) * 0.8) + (u ? u.fronts.reduce((a, f) => a + f.capacity * 0.05, 0) : 0);
}
export function suspicion(c: Character): number {
  const u = c.under;
  const dirty = dirtyCash(c);
  if (!u || dirty <= 0) return 0;
  const cover = u.fronts.reduce((a, f) => a + f.capacity, 0) * 0.5;
  return clamp(((dirty - cover) / (legitIncome(c) * 3 + 20000 * li(c))) * 100, 0, 100);
}

// ------------------------------------------------------------------ the yearly tick

export function tickUnderworld(c: Character, _world: WorldState): void {
  const u = c.under;
  if (!u) return;
  u.washedThisYear = 0;
  u.washedBy = {};
  u.dirty = Math.min(u.dirty, Math.max(0, Math.round(c.money)));

  // heat cools unless you're on the run
  if (u.fugitive) u.heat = clamp(Math.max(u.heat, 60) + 1, 0, 100);
  else {
    let decay = 8;
    if (isLayingLow(c)) decay += 17;
    if (u.syndicate) decay += 6;
    if (c.inJail) decay += 12;
    u.heat = clamp(u.heat - decay, 0, 100);
  }
  if ((u.lastCrimeAge ?? -99) < c.age - 3 && u.rep > 0) u.rep = Math.max(0, u.rep - 1);
  u.guilt = Math.max(0, u.guilt - 3);

  // legitimate fronts make a little honest money
  if (u.fronts.length > 0) {
    const earn = Math.round(u.fronts.reduce((a, f) => a + f.capacity * 0.05, 0));
    c.money += earn;
    c.yearLog.push(`${u.fronts.length === 1 ? u.fronts[0].name : "Your fronts"} cleared ${money(earn)} in honest takings.`);
  }
  if (u.guilt > 50) {
    changeStat(c, "happiness", -3, "Guilt");
    c.stress = clamp((c.stress ?? 25) + 3);
  }
  if (!u.cleanSince && u.heat <= 5 && u.crew.length === 0 && !u.syndicate && (u.lastCrimeAge ?? -99) < c.age - 3 && u.arrests > 0) u.cleanSince = c.age;

  if (c.inJail || (c.decisions ?? []).length > 0 || u.eventAge === c.age) return;

  // something comes for you
  if (u.fugitive && c.age - u.fugitive.since >= 1 && Math.random() < 0.18 + u.heat / 400) {
    u.eventAge = c.age;
    queueDecision(c, { kind: "ugCaught", data: { crimeId: u.fugitive.crimeId } });
    return;
  }
  if (u.fugitive) return;
  if (u.heat >= 45 && Math.random() < (u.heat - 35) / 170) { u.eventAge = c.age; queueDecision(c, { kind: "ugRaid" }); return; }
  const sus = suspicion(c);
  if (sus > 25 && Math.random() < clamp((sus - 20) / 160, 0.03, 0.5)) { u.eventAge = c.age; queueDecision(c, { kind: "ugWealth" }); return; }
  if (u.guilt >= 40 && Math.random() < 0.35) { u.eventAge = c.age; queueDecision(c, { kind: "ugGuilt" }); return; }
  if (u.rep >= 30 && !u.fugitive && Math.random() < 0.07) { u.eventAge = c.age; queueDecision(c, { kind: "ugRival" }); return; }
  const loved = c.relationships.find((r) => r.alive && ["partner", "mother", "father"].includes(r.type) && r.level >= 25 && r.status !== "estranged");
  if (loved && (u.heat >= 25 || u.dirty >= 5000) && !u.fugitive && Math.random() < 0.15) { u.eventAge = c.age; queueDecision(c, { kind: "ugFamily", relId: loved.id }); }
}

// ------------------------------------------------------------------ decisions

registerDecision("ugRaid", (c, _w, d) => {
  const u = ug(c);
  const D = dirtyCash(c);
  const evid = clamp(D / (40_000 * li(c)) + u.heat / 250, 0.05, 0.9);
  const lawyer = Math.round(2500 * li(c));
  const friend = c.relationships.find((r) => r.alive && r.type === "friend" && r.level >= 40 && c.age - (r.bornOffset ?? 0) >= 18);
  let result = "";
  const done = (cc: Character) => finishDecision(cc, d.id);
  const search = (cc: Character, e: number): LifeEvent | void => {
    if (Math.random() < e) {
      const seized = Math.min(cc.money, ug(cc).dirty);
      cc.money -= seized;
      ug(cc).dirty = 0;
      addHeat(cc, 10);
      result = `They found it. ${seized > 0 ? `${money(seized)} went into evidence bags.` : ""} You were cuffed in your own hallway.`;
      done(cc);
      return buildArrestEvent(PROCEEDS, cc, { evidence: 0.18 });
    }
    addHeat(cc, -8);
    addRep(cc, 2);
    result = "They took the place apart for four hours and left with a laptop and a lot of questions. Nothing stuck.";
    done(cc);
  };
  const choices: EventChoice[] = [
    { label: "Let them search", sublabel: D > 0 ? `You've got ${money(D)} they could find` : "You've got nothing to find", effect: (cc) => search(cc, evid), resultText: () => result },
    { label: `Call a lawyer first (${money(lawyer)})`, sublabel: "Narrower warrant, fewer drawers opened", disabled: c.money < lawyer, effect: (cc) => { cc.money -= lawyer; return search(cc, evid * 0.4); }, resultText: () => result },
  ];
  if (friend && D > 0) {
    choices.push({
      label: `Move the cash to ${first(friend.name)}'s place`, sublabel: "Before they arrive. If you can trust them.", tone: "danger",
      effect: (cc) => {
        const f = cc.relationships.find((r) => r.id === friend.id);
        if (Math.random() < 0.15) { const lost = ug(cc).dirty; cc.money -= lost; ug(cc).dirty = 0; if (f) f.level = clamp(f.level - 40); result = `${first(friend.name)} said it was safe. Then ${first(friend.name)} stopped answering. The cash didn't come back.`; }
        else { const cut = Math.round(ug(cc).dirty * 0.15); cc.money -= cut; ug(cc).dirty -= cut; if (f) f.level = clamp(f.level + 3); addHeat(cc, -8); result = `${first(friend.name)} kept it under a floorboard, and took ${money(cut)} for the trouble. The police found an empty flat and a lot of apologies.`; }
        done(cc);
      },
      resultText: () => result,
    });
  }
  choices.push({ label: "Run", sublabel: "Out the back, and don't come home", tone: "danger", effect: (cc) => { goFugitive(cc, PROCEEDS); result = "You were over the fence before they reached the garden."; done(cc); }, resultText: () => result });
  return eventFor(`ugraid-${d.id}`, `Six in the morning. The knock isn't a knock. Officers with a warrant are in the hallway, and one of them has a dog.`, choices);
});

registerDecision("ugWealth", (c, _w, d) => {
  const u = ug(c);
  const D = dirtyCash(c);
  const cover = u.fronts.reduce((a, f) => a + f.capacity, 0) * 0.5 + (c.business ? (c.business.lastRevenue ?? 0) * 0.15 : 0);
  const acct = Math.round(3000 * li(c));
  let result = "";
  const done = (cc: Character) => finishDecision(cc, d.id);
  const choices: EventChoice[] = [];
  if (cover >= D * 0.5) {
    choices.push({
      label: "Show them the books", sublabel: "Your front's accounts cover it",
      effect: (cc) => { cc.money -= Math.round(D * 0.05); ug(cc).dirty = Math.round(ug(cc).dirty * 0.6); result = "The inspector made notes in a very small hand, asked about the till receipts, and left. You've never been so grateful for a laundromat."; done(cc); },
      resultText: () => result, tone: "good",
    });
  }
  choices.push(
    {
      label: `Hire an accountant (${money(acct)})`, sublabel: "They'll find a story for it", disabled: c.money < acct,
      effect: (cc) => {
        cc.money -= acct;
        if (Math.random() < 0.6) { ug(cc).dirty = Math.round(ug(cc).dirty * 0.5); result = "She called it 'irregular income' on forms you weren't allowed to read, and the matter went away."; }
        else { const fine = Math.round(ug(cc).dirty * 0.4); cc.money -= fine; ug(cc).dirty = Math.round(ug(cc).dirty * 0.4); result = `The story didn't hold. The penalty was ${money(fine)} and an expression on the inspector's face you won't forget.`; }
        done(cc);
      },
      resultText: () => result,
    },
    {
      label: "Pay what they ask", sublabel: "Cost: a third of the pile. Clears most of it.",
      effect: (cc) => { const fine = Math.round(ug(cc).dirty * 0.35); cc.money -= fine; ug(cc).dirty = Math.round(ug(cc).dirty * 0.2); result = `You declared it, paid the penalty (${money(fine)}) and signed a form that wasn't very interested in where it came from.`; done(cc); },
      resultText: () => result,
    },
    {
      label: "Say nothing", sublabel: "Hope they lose interest", tone: "danger",
      effect: (cc) => {
        if (Math.random() < 0.5) { const seized = Math.min(cc.money, ug(cc).dirty); cc.money -= seized; ug(cc).dirty = 0; result = `They didn't lose interest. They froze the account and your front door rang at dawn.`; done(cc); return buildArrestEvent(LAUNDERING, cc, { evidence: 0.15 }); }
        addHeat(cc, 6); result = "A second letter came, and a third. Then nothing. You don't trust the nothing."; done(cc);
      },
      resultText: () => result,
    },
  );
  return eventFor(`ugwealth-${d.id}`, `A letter on tax-office letterhead. They'd like to understand how someone declaring ${money(legitIncome(c))} a year is living on ${money(D + legitIncome(c))}. They are polite about it, and very specific.`, choices);
});

registerDecision("ugRival", (c, _w, d) => {
  const u = ug(c);
  let result = "";
  const tribute = Math.round(2500 * li(c));
  const done = (cc: Character) => finishDecision(cc, d.id);
  return eventFor(`ugrival-${d.id}`, `A man you've never met sits down across from you and says, politely, that this side of the river belongs to someone else. He mentions your sister's address without being asked.`, [
    {
      label: `Pay tribute (${money(tribute)})`, sublabel: "Respect, and a standing cost", disabled: c.money < tribute,
      effect: (cc) => { cc.money -= tribute; addRep(cc, -4); addHeat(cc, -3); result = "The envelope changed hands. He said it was nice doing business. It was not."; done(cc); },
      resultText: () => result,
    },
    {
      label: "Stand your ground", sublabel: u.rep >= 45 ? "You've got the name for it" : "It might not hold", tone: "danger",
      effect: (cc) => {
        if (Math.random() < clamp(0.35 + ug(cc).rep / 200 + (ug(cc).crew.length > 1 ? 0.1 : 0), 0.15, 0.8)) { addRep(cc, 10); addHeat(cc, 5); result = "He left. Two days later a van turned up outside his café and he didn't come back."; }
        else { changeStat(cc, "health", -18, "Beaten up"); addRep(cc, -10); result = "It was three against you in a car park. You'll feel it for a while, and so will your name."; }
        done(cc);
      },
      resultText: () => result,
    },
    {
      label: "Take it to the police", sublabel: "End the problem. Become one.", tone: "danger",
      effect: (cc) => { addHeat(cc, 12); addRep(cc, -25); ug(cc).informant = true; ug(cc).snitchedAge = cc.age; result = "A detective was very happy to see you. It's over. People will talk."; done(cc); },
      resultText: () => result,
    },
    {
      label: "Leave town for a while", sublabel: "Lie low. Lose the territory.",
      effect: (cc) => { ug(cc).lowUntil = cc.age + 2; addRep(cc, -12); result = "You spent a quiet two years somewhere with a different accent."; done(cc); },
      resultText: () => result,
    },
  ]);
});

registerDecision("ugGuilt", (c, _w, d) => {
  const u = ug(c);
  const crime = lookupCrime(u.lastCrime);
  let result = "";
  const done = (cc: Character) => finishDecision(cc, d.id);
  const give = Math.round(1500 * li(c));
  const choices: EventChoice[] = [
    {
      label: `Send money anonymously (${money(give)})`, sublabel: "It won't undo it", disabled: c.money < give,
      effect: (cc) => { cc.money -= give; ug(cc).guilt = Math.max(0, ug(cc).guilt - 25); changeStat(cc, "happiness", 3, "Doing something"); result = "You posted it in an envelope with no return address. It helped for about a week."; done(cc); },
      resultText: () => result,
    },
    {
      label: "Talk to someone you trust", sublabel: "Say it out loud",
      effect: (cc) => { ug(cc).guilt = Math.max(0, ug(cc).guilt - 15); cc.stress = clamp((cc.stress ?? 25) - 8); result = "They listened without flinching, which was the whole point. Not everything is easier. Some of it is lighter."; done(cc); },
      resultText: () => result, tone: "good",
    },
    {
      label: "Bury it", sublabel: "You've done worse. You've done better.",
      effect: (cc) => { cc.stress = clamp((cc.stress ?? 25) + 5); changeStat(cc, "happiness", -4, "Carrying it"); result = "You put it somewhere you don't go. It stayed there, the way things do until they don't."; done(cc); },
      resultText: () => result,
    },
  ];
  if (crime) {
    choices.push({
      label: "Hand yourself in", sublabel: "Cost: probably years", tone: "danger",
      effect: (cc) => { ug(cc).guilt = 0; result = "You walked into the station and said it plainly. The desk sergeant looked up like he'd never seen it happen."; done(cc); return buildArrestEvent(crime, cc, { evidence: -0.15 }); },
      resultText: () => result,
    });
  }
  return eventFor(`ugguilt-${d.id}`, `You keep seeing it. Not the money, the doorway, the way the person looked at you. It comes at odd times: in a queue, at a red light. The feeling is not going to leave on its own.`, choices);
});

registerDecision("ugFamily", (c, _w, d) => {
  const r = c.relationships.find((x) => x.id === d.relId && x.alive);
  if (!r) return null;
  const n = first(r.name);
  let result = "";
  const done = (cc: Character) => finishDecision(cc, d.id);
  const rel = (cc: Character) => cc.relationships.find((x) => x.id === r.id);
  const lead = r.type === "partner" ? `${n} puts a stack of receipts on the table that don't match anything you've told them.` : `${n} tells you quietly that someone came asking about you, and then asks what's going on.`;
  return eventFor(`ugfam-${d.id}`, `${lead} "I'm not stupid. What are you doing?"`, [
    {
      label: "Tell the truth", sublabel: "Trust is the whole thing",
      effect: (cc) => { const x = rel(cc); if (x) x.level = clamp(x.level + (x.level >= 55 ? 6 : -14)); cc.stress = clamp((cc.stress ?? 25) - 5); result = x && x.level >= 45 ? `${n} sat very still for a long time, then said they'd rather know. They also said it had to stop.` : `${n} heard all of it, said nothing, and went to another room. You could hear them not crying.`; done(cc); },
      resultText: () => result,
    },
    {
      label: "Lie", sublabel: "Often works. When it doesn't, it's worse.",
      effect: (cc) => { const x = rel(cc); if (Math.random() < 0.5 + (cc.stats.smarts - 50) / 250) { result = `${n} wanted to believe you, and so they did.`; } else { if (x) x.level = clamp(x.level - 22); remember(cc, "caught_lying", `${r.name} caught you lying about where the money came from.`, "Family", { who: r.id }); result = `${n} had already checked. Not the money, the lie. "I'd rather you'd just told me."`; } done(cc); },
      resultText: () => result,
    },
    {
      label: "Promise you'll stop", sublabel: "And try to mean it",
      effect: (cc) => { const x = rel(cc); if (x) x.level = clamp(x.level + 8); ug(cc).lowUntil = cc.age + 3; addRep(cc, -8); result = `${n} held your face in both hands and made you say it again. You're going to try.`; done(cc); },
      resultText: () => result, tone: "good",
    },
  ]);
});
