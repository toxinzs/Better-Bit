import type { Character, Relationship } from "../types";
import { ageOf } from "./people";
import { grudgeOf, warmthOf } from "./personMemory";
import { activeArcWith } from "./arcs";

// What's going on with a person right now, as plain tags. Scenes, interactions and the person
// page ask this instead of each guessing: a conversation about money only makes sense if there IS
// money between you; a hospital scene only if they're ill. Everything is read off real state.

export type Tag =
  | "ill" | "old" | "young" | "student" | "retired" | "working" | "jobless"
  | "owesYou" | "youOwe" | "goal" | "rival" | "grudge" | "warm" | "missed"
  | "close" | "distant" | "newlyMet" | "longKnown" | "married" | "engaged" | "ex"
  | "youBroke" | "youRich" | "youJobless" | "youStressed" | "youSick" | "inStory";

export function situationOf(c: Character, r: Relationship): Set<Tag> {
  const t = new Set<Tag>();
  const age = ageOf(c, r);
  const job = (r.job ?? "").toLowerCase();
  if ((r.health ?? 80) < 45 || (r.conditions ?? []).length > 0) t.add("ill");
  if (age >= 70) t.add("old");
  if (age <= 17) t.add("young");
  if (job.includes("student")) t.add("student");
  else if (job.includes("retired")) t.add("retired");
  else if (job.includes("unemployed") || job.includes("between")) t.add("jobless");
  else if (job) t.add("working");
  const led = r.ledger ?? 0;
  if (led > 100) t.add("owesYou");
  if (led < -100) t.add("youOwe");
  if (r.goal) t.add("goal");
  if (r.rival) t.add("rival");
  if (grudgeOf(r)) t.add("grudge");
  if (warmthOf(r)) t.add("warm");
  if ((r.mem ?? []).some((m) => m.kind === "missed" && !m.used)) t.add("missed");
  if (r.level >= 70) t.add("close");
  if (r.level < 35) t.add("distant");
  const years = c.age - (r.met ?? c.age);
  if (years <= 1) t.add("newlyMet");
  if (years >= 10) t.add("longKnown");
  if (r.married) t.add("married");
  if (r.engaged) t.add("engaged");
  if (r.type === "ex") t.add("ex");
  if (c.money < 500) t.add("youBroke");
  if (c.money > 150000) t.add("youRich");
  if (c.age >= 18 && c.age < 65 && !c.job) t.add("youJobless");
  if ((c.stress ?? 0) >= 65) t.add("youStressed");
  if (c.stats.health < 40) t.add("youSick");
  if (activeArcWith(c, r.id)) t.add("inStory");
  return t;
}
