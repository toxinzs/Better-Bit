import type { Relationship } from "../types";
import { personaOf } from "./persona";

// How you answer matters, and what lands depends on who you're talking to. Every choice in a scene
// can carry a style; the person's persona decides how it's received. This is how one scene plays
// differently with a proud friend and an anxious one, without writing it twice.

export type Style = "honest" | "joke" | "comfort" | "advice" | "practical" | "deflect" | "money" | "listen" | "tease";

// -2 (lands badly) .. +2 (exactly right)
export function fitOf(r: Pick<Relationship, "id" | "traits" | "type">, s: Style): number {
  const p = personaOf(r);
  let m = 0;
  const v = (x: string) => p.values.includes(x as never);
  if (s === "honest") { if (v("honesty")) m += 1; if (p.conflict === "confronts") m += 1; if (p.conflict === "withdraws" || p.temper === "guarded") m -= 1; if (p.temper === "proud") m -= 1; }
  if (s === "joke") { if (v("fun")) m += 1; if (p.conflict === "smooths") m += 1; if (p.temper === "anxious" || p.temper === "proud") m -= 1; if (v("honesty")) m -= 0; }
  if (s === "comfort") { if (v("family") || v("loyalty") || v("faith")) m += 1; if (p.temper === "anxious" || p.temper === "generous") m += 1; if (p.temper === "guarded") m -= 1; if (p.temper === "proud") m -= 1; }
  if (s === "advice") { if (v("ambition")) m += 1; if (v("money")) m += 1; if (p.temper === "proud") m -= 2; if (p.conflict === "keeps score") m -= 1; }
  if (s === "practical") { if (v("money") || v("ambition")) m += 1; if (p.temper === "steady") m += 1; if (v("fun")) m -= 1; }
  if (s === "deflect") { if (v("freedom") || p.temper === "guarded") m += 1; if (p.conflict === "keeps score" || v("honesty")) m -= 1; }
  if (s === "money") { if (v("money")) m += 1; if (p.temper === "proud") m -= 1; if (v("loyalty") || v("honesty")) m -= 0; }
  if (s === "listen") { m += 1; if (p.temper === "volatile") m -= 0; if (p.conflict === "withdraws" || p.temper === "guarded" || p.temper === "anxious") m += 1; if (v("fun") && p.temper !== "anxious") m -= 0; }
  if (s === "tease") { if (v("fun")) m += 1; if (p.temper === "proud" || p.temper === "anxious" || p.temper === "guarded") m -= 2; if (p.conflict === "keeps score") m -= 1; }
  return Math.max(-2, Math.min(2, m));
}

const GOOD: Record<Style, string[]> = {
  honest: ["It was exactly what {n} needed: someone who'd just say it.", "{n} nodded slowly. \"Thank you for not dressing it up.\""],
  joke: ["{n} laughed properly, the kind that lets something go.", "The joke landed, and the room got lighter."],
  comfort: ["{n} let out a breath they'd been holding.", "{n} leaned into it. It was the right thing."],
  advice: ["{n} actually wrote it down.", "\"That's useful,\" {n} said, and meant it."],
  practical: ["{n} visibly relaxed. A plan was all they wanted.", "It was the sensible thing, and {n} was grateful for it."],
  deflect: ["{n} didn't push. The space suited you both.", "Neither of you needed to make it bigger than it was."],
  money: ["{n} was touched, and tried not to show how much.", "It solved the actual problem, which is rarer than it sounds."],
  listen: ["{n} talked for a long time, and you let them.", "Being listened to was the whole point."],
  tease: ["{n} gave it right back. You're like that together.", "{n} grinned. It's how you two say things."],
};
const BAD: Record<Style, string[]> = {
  honest: ["It came out harder than you meant, and {n} went quiet.", "{n} didn't want the truth right then. You could tell."],
  joke: ["{n} didn't laugh. The joke sat there.", "It was the wrong moment, and you both knew it."],
  comfort: ["{n} stiffened. It felt like being handled.", "{n} brushed it off. \"I'm fine.\" They weren't."],
  advice: ["{n} bristled. \"I didn't ask for a plan.\"", "{n} took it as a criticism, which wasn't the idea."],
  practical: ["{n} wanted to be heard, not managed.", "It was sensible and it missed the point entirely."],
  deflect: ["{n} noticed you changing the subject.", "It felt like a door closing, and {n} noticed."],
  money: ["{n} would've preferred you just turned up.", "The money landed like a verdict."],
  listen: ["You listened, and it wasn't enough this time.", "{n} wanted you to say something back."],
  tease: ["{n} didn't find it funny. At all.", "It stung more than it should have, and {n} let you see."],
};

// the line that goes after an outcome, and how much to scale the bond change
export function reaction(r: Relationship, s: Style, rand: number): { line: string; mult: number; m: number } {
  const m = fitOf(r, s);
  if (m >= 1) return { line: GOOD[s][Math.floor(rand * GOOD[s].length)], mult: 1 + 0.35 * m, m };
  if (m <= -1) return { line: BAD[s][Math.floor(rand * BAD[s].length)], mult: Math.max(0.1, 1 + 0.35 * m), m };
  return { line: "", mult: 1, m };
}
