import type { Character, Relationship } from "../../types";
import { registerArc, type ArcChoice, type ArcOutcome } from "../../engine/arcs";
import { changeStat } from "../../engine/stats";
import { random } from "../../engine/rng";
import { ageOf } from "../../engine/people";
import { clamp } from "../../engine/util";
import { isCourting, makeOfficial, endCourtship, readiness, compat, feeling } from "../../engine/dating";
import { kidsStance } from "../../engine/family";
import { livingIndex, inflation } from "../../engine/where";

// Dating arcs: what are we, and the question. Each leans on who they are (persona) and on what
// has actually happened (the dates, the spark, what you've noticed).

const out = (o: ArcOutcome): ArcOutcome => o;
const ch = (label: string, run: ArcChoice["run"], extra: Partial<ArcChoice> = {}): ArcChoice => ({ label, run, ...extra });
const money = (n: number) => `$${Math.round(n).toLocaleString()}`;
const scale = (c: Character) => livingIndex(c.originRegion) * inflation(c);
const alive = (c: Character, types: string[]) => c.relationships.filter((r) => r.alive && types.includes(r.type));

// ================================================================== what are we?

registerArc({
  key: "whatAreWe",
  name: "What Are We?",
  who: (c) => c.relationships.filter((r) => isCourting(r) && (r.courtship?.dates ?? 0) >= 3 && (r.courtship?.spark ?? 0) >= 50 && !c.relationships.some((x) => x.type === "partner" && x.alive)),
  weight: (c, r) => ((r.courtship?.spark ?? 0) >= 65 ? 5 : 2.5),
  first: "ask",
  stages: {
    ask: {
      text: ({ r, n, p }) => {
        const spark = r.courtship?.spark ?? 50;
        const how = p.conflict === "confronts" ? `${n} just says it, straight across the table.` : p.conflict === "withdraws" ? `${n} has been working up to it all evening and gets it out sideways.` : `${n} laughs a little, then stops laughing.`;
        return `You've been seeing each other for a while now. It's ${feeling(spark).toLowerCase()} between you, and everyone has noticed except the two of you. ${how} "So what are we doing? Because I'd like to know."`;
      },
      choices: ({ n }) => [
        ch("Say you want this to be real", ({ r }) => out({ text: `You said it plainly. ${n} exhaled, and grinned, and said "good, me too." You walked home holding hands, a bit shy about it.`, level: 8, moment: { text: "You told them you wanted to be official, and they did too.", w: 3, kind: "became_official" }, outcome: "official", apply: (c, rr) => makeOfficial(c, rr) }), { tone: "good" }),
        ch("Say you want to keep it easy for now", ({ r, p }) => {
          const strain = p.values.includes("loyalty") || p.values.includes("family") || p.values.includes("faith");
          return out({ text: strain ? `You said you wanted to keep things easy. ${n} nodded in the way people do when they're doing sums. "I'm not built for easy," ${n} said, quietly. "Let me know if that changes."` : `You said you wanted to keep things easy, and ${n} shrugged, and said that suited them too. Neither of you quite believed how much it suited you.`, level: strain ? -6 : 1, moment: { text: "You said you wanted it to stay casual.", w: -1, kind: "kept_casual" }, next: strain ? undefined : "again", wait: strain ? undefined : [1, 2], outcome: strain ? "lost" : "casual", apply: strain ? (c, rr) => { endCourtship(c, rr, "they"); } : undefined });
        }),
        ch("Say you need more time", () => out({ text: `You said you needed more time. ${n} said that was fair, and meant most of it. The next few weeks were slightly strange.`, level: -2, next: "again", wait: [1, 1] }), { sublabel: "Ask for patience" }),
      ],
    },
    again: {
      text: ({ n }) => `It's been a while, and the question is still there between you, unasked. ${n} brings it up one last time, gently. "I'm not going to ask again."`,
      choices: ({ n }) => [
        ch("Say yes", () => out({ text: `You said yes. ${n}'s face did something complicated and then settled into relief. "Finally," ${n} said, and kissed you.`, level: 8, moment: { text: "You finally said yes to being together.", w: 3, kind: "became_official" }, outcome: "official", apply: (c, rr) => makeOfficial(c, rr) }), { tone: "good" }),
        ch("Say you can't", () => out({ text: `You said you couldn't. ${n} thanked you for being honest, and meant it, and left.`, level: -10, moment: { text: "You let them go rather than commit.", w: -2, kind: "wouldnt_commit" }, outcome: "ended", apply: (c, rr) => endCourtship(c, rr, "they") }), { tone: "danger" }),
      ],
    },
  },
});

// ================================================================== the question

registerArc({
  key: "proposal",
  name: "The Question",
  who: (c) => alive(c, ["partner"]).filter((r) => !r.engaged && !r.married && r.level >= 66 && c.age - (r.met ?? c.age) >= 2 && c.age >= 21 && c.age <= 55 && ageOf(c, r) >= 20),
  weight: (c, r) => (r.level >= 80 ? 5 : 2.5),
  first: "ring",
  stages: {
    ring: {
      text: ({ n, r, p }) => {
        const mood = p.values.includes("family") || p.values.includes("loyalty") ? `${n} has started leaving a magazine folded open at a particular page.` : p.values.includes("freedom") ? `${n} said, last week, that the best part of this is that neither of you owns the other. You've been thinking about that sentence ever since.` : `Things with ${n} have been good in a way that's starting to feel like a decision waiting to be made.`;
        return `${mood} You've been together long enough to know what you'd say if someone asked the question. You wonder whether you should ask it.`;
      },
      choices: ({ c, n, r }) => {
        const big = Math.round(600 * scale(c));
        const answer = (style: "big" | "quiet" | "talk"): ArcOutcome => {
          if (style === "talk") {
            const ready = readiness(c, r) + 0.15;
            return ready > 0.62
              ? out({ text: `You asked ${n}, hypothetically, how ${n} felt about marriage. ${n} grinned and said, "Hypothetically? I'd think about it very seriously." You're fairly sure you've got your answer.`, level: 5, next: "ring", wait: [0, 1], data: { safe: true } })
              : out({ text: `You asked ${n}, hypothetically, how ${n} felt about marriage. ${n} thought about it for a long time. "Not never," ${n} said. "Not yet." It wasn't a no. It wasn't a yes.`, level: 1, next: "ring", wait: [1, 2] });
          }
          const p = personaOf2(r);
          let chance = readiness(c, r) + 0.2;
          if (style === "big") chance += p.temper === "guarded" || p.temper === "anxious" ? -0.2 : p.values.includes("fun") ? 0.1 : 0;
          if (style === "quiet") chance += p.temper === "guarded" || p.temper === "anxious" ? 0.06 : 0;
          const { stance } = kidsStance(r);
          if (c.familyPlan?.plan === "never" && stance === "wants") chance -= 0.1;
          if (random() < clamp(chance, 0.1, 0.96)) {
            return out({ text: style === "big" ? `You did it in front of everyone you could gather. ${n} put both hands over ${n === "" ? "" : "their"} face, and said yes through the fingers. The crowd cheered, and somebody had already started filming.` : `You did it quietly, on an ordinary evening, with an ordinary ring. ${n} didn't say anything for what felt like a year, and then said yes, three times, getting quieter each time.`, level: 15, moment: { text: "They said yes.", w: 5, kind: "proposed", cat: "Love" }, outcome: "engaged", apply: (cc, rr) => { rr.engaged = true; changeStat(cc, "happiness", 20, "A yes"); if (style === "big") cc.money = Math.max(0, cc.money - big); } });
          }
          return out({ text: `${style === "big" ? "You asked, in front of everyone, and " : "You asked, and "}${n} went very still. "I love you," ${n} said, "and I'm not ready." It was a kind way to say a difficult thing, and it didn't help.`, level: -8, moment: { text: "You asked, and they weren't ready.", w: -2, kind: "turned_down_proposal", cat: "Love" }, next: "after", wait: [1, 2], apply: (cc) => { changeStat(cc, "happiness", -9, "A not yet"); if (style === "big") cc.money = Math.max(0, cc.money - big); } });
        };
        return [
          ch("Ask quietly, just the two of you", () => answer("quiet"), { tone: "good" }),
          ch("Make it a moment", () => answer("big"), { sublabel: money(big), disabled: c.money < big }),
          ch("Test the water first", () => answer("talk"), { sublabel: "Ask how they feel about marriage" }),
          ch("Not yet", () => out({ text: `You decided to wait. The ring-shaped thought stays in the back of your mind.`, level: -1, next: "ring", wait: [2, 3] })),
        ];
      },
    },
    after: {
      text: ({ n }) => `It's been a while since you asked. ${n} has been warmer lately, and a little careful, as if watching for you to bring it up. Neither of you has.`,
      choices: ({ n }) => [
        ch("Ask again", ({ r, c }) => {
          const yes = random() < clamp(readiness(c, r) + 0.3, 0.2, 0.95);
          return yes
            ? out({ text: `You asked again, a year on. This time ${n} was ready. "Yes," ${n} said. "I've been wanting you to ask."`, level: 14, moment: { text: "They said yes the second time.", w: 4, kind: "proposed", cat: "Love" }, outcome: "engaged", apply: (cc, rr) => { rr.engaged = true; changeStat(cc, "happiness", 18, "A yes"); } })
            : out({ text: `You asked again. ${n} looked at you with such sadness. "I'm not sure I'm ever going to want to be married," ${n} said. "I'm sorry. I should have said that sooner."`, level: -10, moment: { text: "You learned they might never marry.", w: -2, kind: "never_marry", cat: "Love" }, outcome: "declined" });
        }),
        ch("Let it rest, and be happy as you are", () => out({ text: `You let it rest. Not every love story has a ring in it, and yours is doing perfectly well without one.`, level: 2, outcome: "contented" })),
      ],
    },
  },
});

// persona is read in a function so this file doesn't need the whole type
import { personaOf } from "../../engine/persona";
function personaOf2(r: Relationship) { return personaOf(r); }
void compat;
