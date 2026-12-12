import { Character, HistoryEntry, Relationship } from "../types";
import { colors } from "../theme";
import { ageOf } from "./people";
import { grudgeOf, warmthOf } from "./personMemory";

// How a relationship reads at a glance (v2.15): a stage word, the shared history between you,
// what's coming up this year, and who you've lost touch with. Pure reads of what's already on
// the character; nothing here changes the game.

const FAMILY = ["mother", "father", "sibling", "child", "grandchild"];

export type Stage = { label: string; color: string; blurb: string };

const good = () => colors.primary;
const mid = () => colors.happiness;
const bad = () => colors.danger;

export function stageOf(c: Character, r: Relationship): Stage {
  const n = r.name.split(" ")[0];
  const lvl = r.level;
  let label: string;
  let color: string;
  if (!r.alive) return { label: "In memory", color: colors.textSecondary, blurb: `${n} is gone, but not forgotten.` };
  if (r.status === "estranged") label = "Estranged", color = bad();
  else if (r.type === "partner" && r.union?.sep) label = "Separated", color = bad();
  else if (r.rival) label = "Rival", color = bad();
  else if (r.status === "distant") label = "Drifting apart", color = mid();
  else if (r.type === "partner") [label, color] = lvl >= 85 ? ["Soulmates", good()] : lvl >= 70 ? ["Devoted", good()] : lvl >= 50 ? ["Steady", mid()] : lvl >= 30 ? ["Rocky", mid()] : ["On the brink", bad()];
  else if (r.type === "ex") [label, color] = lvl >= 55 ? ["Friendly exes", good()] : lvl >= 30 ? ["Civil", mid()] : ["Bad blood", bad()];
  else if (FAMILY.includes(r.type)) [label, color] = lvl >= 80 ? ["Inseparable", good()] : lvl >= 60 ? ["Close", good()] : lvl >= 40 ? ["Cordial", mid()] : lvl >= 20 ? ["Strained", bad()] : ["Barely speaking", bad()];
  else if (r.type === "friend") [label, color] = lvl >= 85 ? ["Best friend", good()] : lvl >= 65 ? ["Close friend", good()] : lvl >= 45 ? ["Good friend", mid()] : lvl >= 25 ? ["Casual friend", mid()] : ["Fading", bad()];
  else if (r.type === "coworker") [label, color] = lvl >= 65 ? ["Work ally", good()] : lvl >= 35 ? ["Colleague", mid()] : ["Frosty", bad()];
  else [label, color] = lvl >= 55 ? ["Getting close", good()] : lvl >= 30 ? ["Acquaintance", mid()] : ["Barely know them", mid()];

  const grudge = grudgeOf(r);
  const warm = warmthOf(r);
  let blurb: string;
  if (r.rival) blurb = r.rival.why;
  else if (grudge) blurb = `${n} hasn't let go of something.`;
  else if (r.ledger && r.ledger < -100) blurb = `You owe ${n} money.`;
  else if (warm) blurb = `${n} thinks well of you.`;
  else if (lvl >= 65) blurb = `You and ${n} are in a good place.`;
  else if (lvl >= 35) blurb = `Things with ${n} are fine. They could be better.`;
  else blurb = `You and ${n} haven't been close lately.`;
  return { label, color, blurb };
}

export type TimelineItem = { age: number; text: string; icon: string; echo?: boolean };

// Everything between you and them, newest first: what they remember, the news, gifts, loans, and your
// own turning points that name them.
export function historyFor(c: Character, r: Relationship): TimelineItem[] {
  const out: TimelineItem[] = [];
  const seen = new Set<string>();
  const add = (age: number, text: string, icon: string, echo?: boolean) => {
    const key = `${age}|${text}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ age, text, icon, echo });
  };
  for (const h of r.history ?? []) add(h.age, h.text, h.icon ?? "ellipse");
  for (const g of r.giftLog ?? []) add(g.age, `You gave them ${/^[aeiou]/i.test(g.item) ? "an" : "a"} ${g.item}.`, "gift");
  for (const m of c.memories ?? []) if (m.who && m.who === r.name) add(m.age, m.text, m.cat === "Love" ? "heart" : m.cat === "Money" ? "cash" : m.cat === "Trouble" ? "alert-circle" : "star", m.echo);
  if (r.met !== undefined && !FAMILY.includes(r.type) && r.type !== "classmate") add(r.met, r.type === "partner" ? "You met." : r.type === "coworker" ? "You started working together." : "You met.", "person-add");
  return out.sort((a, b) => b.age - a.age);
}

export type ThisYear = { icon: string; color: string; text: string; relId?: string };

// What's coming up with the people around you.
export function thisYear(c: Character): ThisYear[] {
  const out: ThisYear[] = [];
  const people = c.relationships.filter((r) => r.alive && !r.hidden && r.type !== "teacher" && r.type !== "classmate");
  for (const r of people) {
    const n = r.name.split(" ")[0];
    const age = ageOf(c, r);
    if (r.type === "child" && r.status !== "placed" && [5, 13, 16, 18, 21].includes(age + 1)) out.push({ icon: "balloon", color: colors.looks, text: `${n} turns ${age + 1} this year.`, relId: r.id });
    if (r.goal && r.goal.since + r.goal.years - c.age <= 1 && r.status !== "estranged") out.push({ icon: "flag", color: colors.smarts, text: `${n} should find out how it goes with plans to ${r.goal.text}.`, relId: r.id });
    if ((r.ledger ?? 0) < -100) out.push({ icon: "cash", color: colors.danger, text: `You owe ${n} $${Math.round(-(r.ledger ?? 0)).toLocaleString()}.`, relId: r.id });
    if ((r.ledger ?? 0) > 150) out.push({ icon: "cash", color: colors.primary, text: `${n} owes you $${Math.round(r.ledger ?? 0).toLocaleString()}.`, relId: r.id });
    if (["mother", "father"].includes(r.type) && age >= 75 && r.level >= 25) out.push({ icon: "time", color: colors.health, text: `${n} is ${age}. Time together matters more now.`, relId: r.id });
  }
  const order: Record<string, number> = { balloon: 1, flag: 2, cash: 3, time: 4 };
  return out.sort((a, b) => (order[a.icon] ?? 9) - (order[b.icon] ?? 9)).slice(0, 4);
}

// People you've drifted from (friends and coworkers who've faded, anyone cut off).
export function lostTouch(c: Character): Relationship[] {
  return c.relationships.filter((r) => r.alive && !r.hidden && r.type !== "teacher" && r.type !== "classmate" && r.status !== "placed" && (r.status === "distant" || r.status === "estranged" || (["friend", "coworker"].includes(r.type) && r.level < 20)));
}

export type SortKey = "closest" | "drifting" | "owes" | "name";
export function sortPeople(list: Relationship[], key: SortKey): Relationship[] {
  const fav = (r: Relationship) => (r.favorite ? 1 : 0);
  const by: Record<SortKey, (a: Relationship, b: Relationship) => number> = {
    closest: (a, b) => fav(b) - fav(a) || b.level - a.level,
    drifting: (a, b) => a.level - b.level,
    owes: (a, b) => Math.abs(b.ledger ?? 0) - Math.abs(a.ledger ?? 0) || b.level - a.level,
    name: (a, b) => a.name.localeCompare(b.name),
  };
  return [...list].sort(by[key]);
}

export type { HistoryEntry };
