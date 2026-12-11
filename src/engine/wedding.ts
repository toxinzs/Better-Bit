import type { Character, LifeEvent, Relationship } from "../types";
import { clamp, randomInt } from "./util";
import { random } from "./rng";
import { changeStat } from "./stats";
import { livingIndex, inflation } from "./where";
import { getRegion } from "../data/regions";
import { personaOf, type Value } from "./persona";
import { inlawsOf, moveRegard, firstName } from "./inlaws";
import { moment } from "./arcs";
import { addNews } from "./relatives";
import { uid } from "./people";

// The wedding, as scenes: the kind of day, whose names go on the list, the day itself, the vows and the honeymoon.
// What you spend is scaled to where you live, and what each of you wants comes from who your partner is.

const money = (n: number) => `$${Math.round(n).toLocaleString()}`;
const scale = (c: Character) => livingIndex(c.originRegion) * inflation(c);
const parentsOf = (c: Character) => c.relationships.filter((r) => r.alive && (r.type === "mother" || r.type === "father"));
export const traditional = (c: Character) => ["nigeria", "india", "japan", "southkorea", "mexico", "brazil"].includes(c.originRegion ?? "");

export type Style = { key: "registry" | "small" | "big" | "lavish"; label: string; cost: number; joy: number; bond: number; blurb: string };
export const STYLES: Style[] = [
  { key: "registry", label: "Registry office", cost: 400, joy: 10, bond: 8, blurb: "Two witnesses, a form and lunch afterwards." },
  { key: "small", label: "Small, close and cosy", cost: 3500, joy: 16, bond: 11, blurb: "Thirty people, a garden and a home-made cake." },
  { key: "big", label: "A proper wedding", cost: 15000, joy: 22, bond: 14, blurb: "A hall, a band, a hundred guests and a dress." },
  { key: "lavish", label: "The wedding of the year", cost: 50000, joy: 28, bond: 16, blurb: "Marquee, fireworks, a string quartet and a rented castle." },
];

// the day each kind of person quietly hopes for
const DREAM: Record<Value, Style["key"]> = { family: "big", fun: "big", ambition: "lavish", loyalty: "small", faith: "small", honesty: "small", money: "small", freedom: "registry" };
export const dreamDay = (r: Relationship): Style["key"] => DREAM[personaOf(r).values[0]];
const ORDER: Style["key"][] = ["registry", "small", "big", "lavish"];

const rel = (c: Character, id: string) => c.relationships.find((x) => x.id === id);

// how far the day you picked is from the one they hoped for, in steps
export function styleMatch(r: Relationship, st: Style["key"]): number {
  return -Math.abs(ORDER.indexOf(st) - ORDER.indexOf(dreamDay(r)));
}

export function marry(c: Character, r: Relationship, bond: number): void {
  r.married = true;
  r.engaged = false;
  r.level = clamp(r.level + bond);
  inlawsOf(c, r);
  addNews(c, "wedding", r, `You married ${firstName(r.name)}.`);
}

export function afterStyle(c: Character, r: Relationship, st: Style, cost: number): LifeEvent {
  const l = inlawsOf(c, r);
  const n = firstName(r.name);
  const mum = firstName(l.mother);
  const dad = firstName(l.father);
  const mine = parentsOf(c);
  const mineWord = mine.length > 1 ? "your parents" : mine.length === 1 ? firstName(mine[0].name) : "your side";
  const needs = st.key !== "registry";
  const lead = l.regard <= -2 ? `${mum} has sent a list. It is four pages, and your name is on none of them. ` : l.regard >= 2 ? `${mum} and ${dad} have already booked the weekend off and told the street. ` : `${mum} and ${dad} have opinions about the guest list, politely held. `;
  let result = "";
  return {
    id: uid("wed-guests"),
    minAge: 0,
    maxAge: 999,
    who: r.id,
    logText: () => "",
    text: () => `The guest list. ${needs ? lead : "It'll be quick, but who do you tell? "}Every name on it is a small negotiation, and ${n} is watching how you handle it.`,
    choices: [
      { label: "Everyone who matters, from both sides", sublabel: needs ? `A bit more (${money(cost * 0.15)})` : undefined, tone: "good", effect: (cc) => { const rr = rel(cc, r.id) ?? r; if (needs) cc.money -= Math.round(cost * 0.15); for (const p of parentsOf(cc)) p.level = clamp(p.level + 5); moveRegard(cc, rr, 1); cc.network = clamp((cc.network ?? 0) + 3); result = `You found room for everybody. It cost more, and nobody on either side went home hurt.`; return day(cc, rr, st, "wide"); }, resultText: () => result },
      { label: `Let ${mum} have her list`, sublabel: `${n}'s family gets its way`, effect: (cc) => { const rr = rel(cc, r.id) ?? r; moveRegard(cc, rr, 2); for (const p of parentsOf(cc)) p.level = clamp(p.level - 5); rr.level = clamp(rr.level + 3); result = `You said yes to every name. ${mum} cried, ${n} squeezed your hand, and ${mineWord} counted heads on the seating chart in silence.`; return day(cc, rr, st, "theirs"); }, resultText: () => result },
      { label: "Keep it to a handful", effect: (cc) => { const rr = rel(cc, r.id) ?? r; for (const p of parentsOf(cc)) p.level = clamp(p.level - 3); moveRegard(cc, rr, -1); if (personaOf(rr).values.includes("family")) rr.level = clamp(rr.level - 4); result = `You kept it small. Some people took it personally, which is what small does.`; return day(cc, rr, st, "small"); }, resultText: () => result },
      { label: "Just the two of you", effect: (cc) => { const rr = rel(cc, r.id) ?? r; cc.money += Math.round(cost * 0.5); for (const p of parentsOf(cc)) p.level = clamp(p.level - 10); moveRegard(cc, rr, -2); result = personaOf(rr).values.includes("freedom") ? `Two witnesses and the best day of ${n}'s life. Your families were hurt, and you were happy.` : `Two witnesses, and a silence from both families that lasted months.`; return day(cc, rr, { ...st, joy: st.joy - 6 }, "none"); }, resultText: () => result },
    ],
  };
}

const MISHAPS = [
  "The rain started ten minutes before the ceremony.",
  "The caterer was an hour late.",
  "Your uncle's speech went on for twenty minutes.",
  "The ring bearer lost the ring. It was found in a shoe.",
  "The band's van broke down.",
  "The cake leaned, gently, and then more than gently.",
];

function day(c: Character, r: Relationship, st: Style, list: "wide" | "theirs" | "small" | "none"): LifeEvent {
  const l = inlawsOf(c, r);
  const mum = firstName(l.mother);
  const mishap = MISHAPS[randomInt(0, MISHAPS.length - 1)];
  const sour = l.regard <= -2 && list !== "none";
  const n = firstName(r.name);
  return {
    id: uid("wed-day"),
    minAge: 0,
    maxAge: 999,
    who: r.id,
    logText: () => "",
    text: () => `The day arrives. ${mishap}${sour ? ` Across the room, ${mum} watches you the way you'd watch a bridge you didn't build.` : ""} ${n} looks at you, waiting for the first sign of how you're going to be about this.`,
    choices: [
      { label: "Laugh it off", tone: "good", effect: (cc) => { const rr = rel(cc, r.id) ?? r; marry(cc, rr, st.bond + 3); changeStat(cc, "happiness", st.joy, "Your wedding"); return vows(cc, rr, st); }, resultText: () => "By the first dance nobody remembered." },
      { label: "Fix it, whatever it takes", effect: (cc) => { const rr = rel(cc, r.id) ?? r; marry(cc, rr, st.bond); cc.money -= Math.round(300 * scale(cc)); changeStat(cc, "happiness", st.joy - 3, "Your wedding"); cc.stress = clamp((cc.stress ?? 25) + 6); return vows(cc, rr, st); } },
      { label: "Let it get to you", effect: (cc) => { const rr = rel(cc, r.id) ?? r; marry(cc, rr, Math.max(4, st.bond - 4)); changeStat(cc, "happiness", Math.max(4, st.joy - 10), "Your wedding"); return vows(cc, rr, st); }, resultText: () => "You cried in the bathroom, then went back out." },
    ],
  };
}

function vows(c: Character, r: Relationship, st: Style): LifeEvent {
  const n = firstName(r.name);
  const p = personaOf(r);
  const likes = (v: Value[]) => v.some((x) => p.values.includes(x));
  let result = "";
  return {
    id: uid("wed-vows"),
    minAge: 0,
    maxAge: 999,
    who: r.id,
    logText: () => "",
    text: () => `And then it's the vows. ${n} ${p.temper === "anxious" ? "is gripping the paper very hard." : p.temper === "proud" ? "has clearly practised this in a mirror." : p.temper === "guarded" ? "looks at you, and for once the walls are down." : "is smiling at you with total attention."}`,
    choices: [
      { label: "Your own words", sublabel: "Write something real", effect: (cc) => { const rr = rel(cc, r.id) ?? r; const lands = likes(["honesty", "fun", "freedom", "loyalty"]) || random() < 0.55; rr.level = clamp(rr.level + (lands ? 7 : 2)); result = lands ? `You said it in your own words, and ${n}'s eyes filled up halfway through. Somebody in the third row was audibly crying.` : `You said it in your own words. It ran a little long, and ${n} loved it anyway, mostly.`; moment(cc, rr, "married", `You married ${n}.`, 5, "Love"); return honeymoon(cc, rr); }, resultText: () => result },
      { label: "The traditional vows", sublabel: "Old words, kept for a reason", effect: (cc) => { const rr = rel(cc, r.id) ?? r; const lands = likes(["faith", "family", "loyalty"]); rr.level = clamp(rr.level + (lands ? 7 : 3)); result = lands ? `You said the old words, and the whole room said them with you under its breath. ${n} held on to your hands very hard.` : `You said the old words. They did the job, the way they have for a long time.`; moment(cc, rr, "married", `You married ${n}.`, 5, "Love"); return honeymoon(cc, rr); }, resultText: () => result },
      { label: "Say it from the heart", sublabel: "No script", tone: "good", effect: (cc) => { const rr = rel(cc, r.id) ?? r; const good = random() < 0.65; rr.level = clamp(rr.level + (good ? 6 : 1)); result = good ? `You had nothing written and said exactly the right thing, which surprised you both.` : `You started well, lost the thread, and ended with "...so, yes." The room laughed and loved it.`; moment(cc, rr, "married", `You married ${n}.`, 5, "Love"); return honeymoon(cc, rr); }, resultText: () => result },
    ],
  };
}

function honeymoon(c: Character, r: Relationship): LifeEvent {
  const region = getRegion(c.originRegion).label;
  const local = Math.round(900 * scale(c));
  const far = Math.round(5000 * scale(c));
  const n = firstName(r.name);
  return {
    id: uid("wed-honeymoon"),
    minAge: 0,
    maxAge: 999,
    who: r.id,
    logText: () => "",
    text: () => `Married! ${n} squeezes your hand. Where to for the honeymoon?`,
    choices: [
      { label: "A big trip abroad", sublabel: money(far), disabled: c.money < far, effect: (cc) => { cc.money -= far; const p = rel(cc, r.id); if (p) p.level = clamp(p.level + 8); changeStat(cc, "happiness", 12, "Honeymoon"); cc.stress = clamp((cc.stress ?? 25) - 10); }, resultText: () => "Two weeks you'll remember for the rest of your life." },
      { label: `A weekend in ${region}`, sublabel: money(local), disabled: c.money < local, effect: (cc) => { cc.money -= local; const p = rel(cc, r.id); if (p) p.level = clamp(p.level + 4); changeStat(cc, "happiness", 6, "Honeymoon"); }, resultText: () => "Sea air, room service and no plans." },
      { label: "Back to work on Monday", effect: (cc) => { changeStat(cc, "happiness", 1, "No honeymoon"); }, resultText: () => "Later, you promise. Some day." },
    ],
  };
}
