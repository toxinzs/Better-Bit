import { Character, EventChoice, LifeEvent } from "../types";
import { registerDecision, queueDecision, finishDecision } from "./decisionQueue";
import { changeStat } from "./stats";
import { clamp, randomInt } from "./util";
import { livingIndex } from "./where";
import { money } from "./personMemory";
import { remember } from "./memory";
import { addPerson } from "./people";
import { ensureFinance } from "./finance";
import { yearlyCosts } from "./hardship";

import { random, nowMs } from "./rng";
// Both ends of the ladder (v2.21): rich lives get people who want a piece of them, tempting tips and
// scams, and security worries; poor lives get neighbours, programmes, and the sharks that circle.
// At most one of these a year, so it adds texture without drowning the rest of the game.

const li = (c: Character) => livingIndex(c.originRegion);
const lastNw = (c: Character): number => (c.wealthHistory ?? []).slice(-1)[0]?.nw ?? c.money;
const eventFor = (id: string, text: string, choices: EventChoice[]): LifeEvent => ({ id, minAge: 0, maxAge: 999, who: "", logText: () => "", text: () => text, choices });

export const isWealthy = (c: Character): boolean => lastNw(c) >= 400_000 * li(c);
export const isStruggling = (c: Character): boolean => (c.worry ?? 0) >= 50 && c.residence?.housing !== "homeless";

const RICH = ["rlTip", "rlHangers", "rlScam", "rlSecurity", "rlBoard"] as const;
const POOR = ["pvNeighbour", "pvTraining", "pvPawn", "pvShark", "pvKindness"] as const;
const ALL = new Set<string>([...RICH, ...POOR]);

export function tickBothEnds(c: Character): void {
  if (c.age < 22 || c.age > 90 || c.inJail || c.depthAge === c.age) return;
  if ((c.decisions ?? []).some((d) => ALL.has(d.kind))) return;
  const wealthy = isWealthy(c);
  const poor = !wealthy && isStruggling(c);
  if (!wealthy && !poor) return;
  if (random() > (wealthy ? 0.22 : 0.28)) return;
  const list = wealthy ? RICH : POOR;
  c.depthAge = c.age;
  queueDecision(c, { kind: list[randomInt(0, list.length - 1)] });
}

// ------------------------------------------------------------------ the wealthy

registerDecision("rlTip", (c, _w, d) => {
  const stake = Math.max(5000 * li(c), Math.min(Math.round(c.money * 0.15), Math.round(lastNw(c) * 0.03)));
  if (c.money < stake) return null;
  const fee = Math.round(600 * li(c));
  let result = "";
  const done = (cc: Character) => finishDecision(cc, d.id);
  return eventFor(`rltip-${d.id}`, `Someone at a dinner leans in. "Can't lose," they say, and name a deal that's only open to a few people. They'd like ${money(stake)} from you by Friday.`, [
    {
      label: `Put in ${money(stake)}`, sublabel: "High risk, high reward", disabled: c.money < stake, tone: "danger",
      effect: (cc) => {
        const r = random();
        if (r < 0.5) { cc.money -= stake; result = `By March the company's website was gone and so was the man who'd pitched it. ${money(stake)} down the drain.`; }
        else if (r < 0.85) { const gain = Math.round(stake * 0.8); cc.money += gain; result = `It paid. ${money(gain)} up, and the dinner guest has been insufferable about it since.`; }
        else { const gain = Math.round(stake * 2); cc.money += gain; result = `It was real, and enormous. ${money(gain)} profit, and a lesson you'll mis-learn for years.`; }
        done(cc);
      },
      resultText: () => result,
    },
    {
      label: `Have your accountant check it (${money(fee)})`, sublabel: "Most 'can't lose' deals can", disabled: c.money < fee,
      effect: (cc) => {
        cc.money -= fee;
        if (random() < 0.7) result = "Your accountant read the paperwork once and laughed out loud. Money well spent.";
        else { const gain = Math.round(stake * 0.6); cc.money += gain; result = `It checked out, and you went in on it properly. ${money(gain)} up.`; }
        done(cc);
      },
      resultText: () => result, tone: "good",
    },
    {
      label: "Pass", sublabel: "You've heard this before",
      effect: (cc) => { result = "You smiled, changed the subject, and didn't think about it again."; done(cc); },
      resultText: () => result,
    },
  ]);
});

registerDecision("rlHangers", (c, _w, d) => {
  const kin = c.relationships.find((r) => r.alive && (r.type === "sibling" || r.type === "friend") && r.level >= 20);
  if (!kin) return null;
  const first = kin.name.split(" ")[0];
  const gift = Math.max(2000 * li(c), Math.round(lastNw(c) * 0.002));
  let result = "";
  const done = (cc: Character) => finishDecision(cc, d.id);
  return eventFor(`rlhang-${d.id}`, `${first} has been dropping hints for months about a car, a deposit, a business idea. Today it stops being hints. Everyone knows you're doing well, and it changes how people talk to you.`, [
    {
      label: `Help ${first} out (${money(gift)})`, sublabel: "Generous, and it may not be the last time", disabled: c.money < gift,
      effect: (cc) => { cc.money -= gift; const k = cc.relationships.find((r) => r.id === kin.id); if (k) k.level = clamp(k.level + 8); remember(cc, "helped_kin", `You helped ${first} when they asked, and meant it.`, "Family", { who: kin.id, unique: false }); result = `${first} hugged you for a long time. You hope that's all they wanted.`; done(cc); },
      resultText: () => result, tone: "good",
    },
    {
      label: "Say no, kindly", sublabel: "Set a boundary",
      effect: (cc) => { const k = cc.relationships.find((r) => r.id === kin.id); if (k) k.level = clamp(k.level - 7); result = `You said what you'd practised. ${first} went quiet, and the next call was shorter than usual.`; done(cc); },
      resultText: () => result,
    },
    {
      label: "Ask what they actually need", sublabel: "Help with a plan, not a cheque",
      effect: (cc) => { const k = cc.relationships.find((r) => r.id === kin.id); if (k) k.level = clamp(k.level + 3); changeStat(cc, "happiness", 1, "A real conversation"); result = `It turned into a long evening and a better idea than the one they'd arrived with. Nobody left angry.`; done(cc); },
      resultText: () => result, tone: "good",
    },
  ]);
});

registerDecision("rlScam", (c, _w, d) => {
  const loss = Math.max(8000 * li(c), Math.min(Math.round(c.money * 0.12), 400000));
  if (c.money < loss) return null;
  let result = "";
  const done = (cc: Character) => finishDecision(cc, d.id);
  return eventFor(`rlscam-${d.id}`, `An urgent message from your "bank's fraud team": your accounts are at risk, and the only way to protect ${money(loss)} is to move it to a "safe account" right now.`, [
    {
      label: "Move the money", sublabel: "Better safe than sorry", tone: "danger",
      effect: (cc) => { cc.money -= loss; changeStat(cc, "happiness", -4, "Being scammed"); cc.stress = clamp((cc.stress ?? 25) + 5); result = `There was no fraud team. There was a man in another country with ${money(loss)} of yours.`; done(cc); },
      resultText: () => result,
    },
    {
      label: "Hang up and call the bank yourself", sublabel: "On the number printed on your card",
      effect: (cc) => { result = "The real bank confirmed it instantly: a scam. You felt, briefly, enormously clever."; done(cc); },
      resultText: () => result, tone: "good",
    },
    {
      label: "Report it", sublabel: "They'll note it, at least",
      effect: (cc) => { result = "The officer took the details and thanked you, in the tone of someone who gets forty a day."; done(cc); },
      resultText: () => result,
    },
  ]);
});

registerDecision("rlSecurity", (c, _w, d) => {
  const cost = Math.round(Math.max(4000 * li(c), lastNw(c) * 0.0015));
  let result = "";
  const done = (cc: Character) => finishDecision(cc, d.id);
  return eventFor(`rlsec-${d.id}`, "A man has been photographing your house from a parked car, two days running. He's gone by the time anyone looks. Your partner, and your own nerves, would like something done.", [
    {
      label: `Hire proper security (${money(cost)})`, sublabel: "Cameras, a patrol, and some peace of mind", disabled: c.money < cost,
      effect: (cc) => { cc.money -= cost; cc.stress = clamp((cc.stress ?? 25) - 4); result = "You stopped looking over your shoulder. That was most of what you were paying for."; done(cc); },
      resultText: () => result, tone: "good",
    },
    {
      label: "Ignore it", sublabel: "Probably nothing", tone: "danger",
      effect: (cc) => {
        if (random() < 0.3) { const l = Math.round(Math.min(cc.money * 0.05, 90000 * li(cc))); cc.money -= l; changeStat(cc, "happiness", -5, "A break-in"); result = `It wasn't nothing. A break-in while you were away: ${money(l)} gone and the house doesn't feel like yours.`; }
        else result = "Nothing happened. You told yourself you'd been right all along.";
        done(cc);
      },
      resultText: () => result,
    },
  ]);
});

registerDecision("rlBoard", (c, _w, d) => {
  const fee = Math.round(30000 * li(c));
  let result = "";
  const done = (cc: Character) => finishDecision(cc, d.id);
  return eventFor(`rlboard-${d.id}`, "A mid-sized company wants your name on its board. Quarterly meetings, a good lunch, an annual fee, and the quiet understanding that your name is the real hire.", [
    {
      label: `Take the seat (${money(fee)} a year)`, sublabel: "More lunches, more obligations",
      effect: (cc) => { cc.money += fee; cc.stress = clamp((cc.stress ?? 25) + 3); if (cc.social) cc.social.fame = clamp(cc.social.fame + 2); remember(cc, "board_seat", "You joined a company board. The lunches are very good.", "Work"); result = `You sat down at a long table and nodded in the right places. ${money(fee)} a year, for nodding.`; done(cc); },
      resultText: () => result,
    },
    {
      label: "Decline", sublabel: "You have enough on your plate",
      effect: (cc) => { result = "You thanked them for the thought. They'd asked three other people before you anyway."; done(cc); },
      resultText: () => result,
    },
  ]);
});

// ------------------------------------------------------------------ the squeezed

registerDecision("pvNeighbour", (c, _w, d) => {
  let result = "";
  const done = (cc: Character) => finishDecision(cc, d.id);
  return eventFor(`pvneigh-${d.id}`, "A neighbour you've only nodded at knocks with a pot of something that smells like home. \"I made too much. Honestly. Take it.\" They've clearly noticed the state of things.", [
    {
      label: "Accept, and talk", sublabel: "Let someone in",
      effect: (cc) => { const p = addPerson(cc, { type: "friend", age: randomInt(28, 62), level: randomInt(50, 70) }); changeStat(cc, "happiness", 4, "A kind neighbour"); cc.worry = Math.max(0, (cc.worry ?? 0) - 4); result = `You ate on their step and talked until it got dark. ${p.name.split(" ")[0]} has a spare key to your place now, and you to theirs.`; done(cc); },
      resultText: () => result, tone: "good",
    },
    {
      label: "Say you're fine", sublabel: "Pride",
      effect: (cc) => { changeStat(cc, "happiness", -1, "Turning down kindness"); result = "\"Of course,\" they said, and left the pot on the doorstep anyway. You ate it standing up, after dark."; done(cc); },
      resultText: () => result,
    },
  ]);
});

registerDecision("pvTraining", (c, _w, d) => {
  let result = "";
  const done = (cc: Character) => finishDecision(cc, d.id);
  return eventFor(`pvtrain-${d.id}`, "A flyer at the community centre: a free job-training programme, six months of evening classes with a small stipend and, people say, a decent chance of an interview at the end.", [
    {
      label: "Sign up", sublabel: "Evenings, effort, a stipend",
      effect: (cc) => { const stipend = Math.round(2400 * li(cc)); cc.money += stipend; cc.stats.smarts = clamp(cc.stats.smarts + 3); cc.stress = clamp((cc.stress ?? 25) + 2); changeStat(cc, "happiness", 3, "Doing something about it"); result = `Six months of tired evenings and a certificate with your name printed on it. You got ${money(stipend)} for turning up, and you walked out knowing more than you went in.`; done(cc); },
      resultText: () => result, tone: "good",
    },
    {
      label: "Don't have the time", sublabel: "Every hour is spoken for",
      effect: (cc) => { result = "You folded the flyer into your pocket. It's still there, soft as cloth."; done(cc); },
      resultText: () => result,
    },
  ]);
});

registerDecision("pvPawn", (c, _w, d) => {
  const cash = Math.round(yearlyCosts(c) * 0.12);
  let result = "";
  const done = (cc: Character) => finishDecision(cc, d.id);
  return eventFor(`pvpawn-${d.id}`, `The end of the month has arrived with a gap in it. You look around your place and count what could go to a pawn shop for about ${money(cash)}.`, [
    {
      label: `Pawn your things (${money(cash)})`, sublabel: "It'll tide you over",
      effect: (cc) => { cc.money += cash; changeStat(cc, "happiness", -3, "Selling off your things"); cc.worry = Math.max(0, (cc.worry ?? 0) - 3); result = `The man behind the glass didn't look up. You walked out with ${money(cash)} and a space on the shelf.`; done(cc); },
      resultText: () => result,
    },
    {
      label: "Cut back instead", sublabel: "Skip what you can",
      effect: (cc) => { changeStat(cc, "health", -2, "Going without"); changeStat(cc, "happiness", -2, "Going without"); result = "You stretched the month. Your clothes felt looser by the end of it."; done(cc); },
      resultText: () => result,
    },
  ]);
});

registerDecision("pvShark", (c, _w, d) => {
  const sum = Math.round(yearlyCosts(c) * 0.25);
  let result = "";
  const done = (cc: Character) => finishDecision(cc, d.id);
  return eventFor(`pvshark-${d.id}`, `A man you half know says he can sort you out: ${money(sum)}, today, no forms, no credit check. "We'll agree a little interest." He smiles like a salesman.`, [
    {
      label: `Take the loan (${money(sum)})`, sublabel: "The interest is the catch", tone: "danger",
      effect: (cc) => { cc.money += sum; ensureFinance(cc).push({ id: `shark-${nowMs()}`, kind: "personal", name: "Loan from a man you know", balance: sum, apr: 0.8, minPayment: Math.round(sum * 0.9) }); cc.worry = Math.max(0, (cc.worry ?? 0) - 6); result = "The notes were warm from his pocket. The interest started the same day."; done(cc); },
      resultText: () => result,
    },
    {
      label: "Walk away", sublabel: "You've seen how it ends",
      effect: (cc) => { result = "You said you'd think about it. He said the offer wouldn't last. It was the only true thing he said."; done(cc); },
      resultText: () => result, tone: "good",
    },
  ]);
});

registerDecision("pvKindness", (c, _w, d) => {
  let result = "";
  const done = (cc: Character) => finishDecision(cc, d.id);
  const gift = Math.round(yearlyCosts(c) * 0.03);
  return eventFor(`pvkind-${d.id}`, "At the till your card is declined, and a stranger behind you quietly taps theirs. \"Don't. It's fine. I've been there.\" They're gone before you finish saying thank you.", [
    {
      label: "Accept it", sublabel: "Remember it",
      effect: (cc) => { cc.money += gift; changeStat(cc, "happiness", 3, "A stranger's kindness"); remember(cc, "stranger_kindness", "Someone you'll never see again paid for your groceries when you had nothing, and you've never forgotten it.", "Money"); result = "You carried the bag home slowly. You've decided to do it for someone else, one day."; done(cc); },
      resultText: () => result, tone: "good",
    },
    {
      label: "Insist on paying back", sublabel: "Pride, but kindly meant",
      effect: (cc) => { changeStat(cc, "happiness", 1, "A good turn"); result = "They laughed, took five dollars, and told you to put the rest toward something good."; done(cc); },
      resultText: () => result,
    },
  ]);
});
