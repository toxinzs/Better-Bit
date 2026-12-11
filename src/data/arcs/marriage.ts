import type { Character, Relationship } from "../../types";
import { registerArc, moment, type ArcChoice, type ArcOutcome } from "../../engine/arcs";
import { changeStat } from "../../engine/stats";
import { random } from "../../engine/rng";
import { ageOf } from "../../engine/people";
import { clamp } from "../../engine/util";
import { livingIndex, inflation } from "../../engine/where";
import { inlawsOf, moveRegard, regardWord, firstName } from "../../engine/inlaws";
import { STYLES, afterStyle, dreamDay, styleMatch, marry, traditional } from "../../engine/wedding";

// Marriage arcs, part one: the wedding itself, and the family you marry into.

const out = (o: ArcOutcome): ArcOutcome => o;
const ch = (label: string, run: ArcChoice["run"], extra: Partial<ArcChoice> = {}): ArcChoice => ({ label, run, ...extra });
const money = (n: number) => `$${Math.round(n).toLocaleString()}`;
const scale = (c: Character) => livingIndex(c.originRegion) * inflation(c);
const alive = (c: Character, types: string[]) => c.relationships.filter((r) => r.alive && types.includes(r.type));
const years = (c: Character, r: Relationship) => c.age - (r.met ?? c.age);

// ================================================================== the wedding

const DREAM_LINE = {
  registry: (n: string) => `${n} has quietly said more than once that a form, a witness and a good lunch would do.`,
  small: (n: string) => `${n} has been picturing something small: a garden, the people who matter, no one performing.`,
  big: (n: string) => `${n} has a Pinterest board. Possibly several.`,
  lavish: (n: string) => `${n} wants this to be talked about, and has said so with a straight face.`,
} as const;

registerArc({
  key: "wedding",
  name: "The Wedding",
  eager: true,
  who: (c) => alive(c, ["partner"]).filter((r) => r.engaged && !r.married),
  first: "plan",
  stages: {
    plan: {
      text: ({ c, r, n }) => {
        const l = inlawsOf(c, r);
        return `Time to plan the wedding. ${DREAM_LINE[dreamDay(r)](n)} ${traditional(c) ? "Both families have opinions, and they've already started telling you what they are. " : `${firstName(l.mother)} and ${firstName(l.father)} have started asking about dates. `}What kind of day do you want?`;
      },
      choices: ({ c, r, n }) => [
        ...STYLES.map((st) => {
          const cost = Math.round(st.cost * scale(c));
          const fits = styleMatch(r, st.key);
          return ch(st.label, () => out({
            text: fits === 0 ? `${n} lit up. It was exactly the day ${n} had been hoping for, and you could see ${n} realise you'd picked it without being told.` : fits === -1 ? `${n} said yes, and meant it. It wasn't the exact day ${n} had pictured, and it was close enough to love.` : `${n} said yes, and a small flicker crossed ${n}'s face. It wasn't the day ${n} had pictured at all.`,
            level: fits === 0 ? 4 : fits === -1 ? 0 : -4,
            apply: (cc) => { cc.money -= cost; },
            chain: (cc, rr) => afterStyle(cc, rr, st, cost),
            outcome: "married",
          }), { sublabel: `${money(cost)} · ${st.blurb}`, disabled: c.money < cost });
        }),
        ch("Elope tomorrow", () => out({
          text: "A town hall, a borrowed ring and a story you'll tell for years.",
          level: 10,
          moment: { text: "You eloped.", w: 4, kind: "eloped", cat: "Love" },
          apply: (cc, rr) => { marry(cc, rr, 4); moveRegard(cc, rr, -1); changeStat(cc, "happiness", 14, "Eloping"); },
          outcome: "eloped",
        }), { sublabel: "Skip all of it", tone: "danger" }),
      ],
    },
  },
});

// ================================================================== they don't think you're good enough

registerArc({
  key: "inlawApproval",
  name: "Winning Over Their Family",
  who: (c) => alive(c, ["partner"]).filter((r) => (r.married || r.engaged) && years(c, r) >= 1 && inlawsOf(c, r).regard <= -1),
  weight: (c, r) => (inlawsOf(c, r).regard <= -2 ? 5 : 2.5),
  first: "cold",
  stages: {
    cold: {
      text: ({ c, r, n }) => {
        const l = inlawsOf(c, r);
        return `${firstName(l.mother)} has a way of asking about your job that makes it sound like a hobby. At the last dinner she asked ${n}, in front of you, whether ${n} was "really sure". ${n} drove home very quietly. It's clear this has been a thing for a while, and it isn't going away on its own.`;
      },
      choices: ({ c, r, n }) => {
        const l = inlawsOf(c, r);
        const mum = firstName(l.mother);
        const gift = Math.round(150 * scale(c));
        return [
          ch(`Invite ${mum} for lunch, just the two of you`, () => {
            const worked = random() < 0.5 + (c.stats.smarts - 50) / 300;
            return worked
              ? out({ text: `You cooked, badly, and asked her about her own mother. An hour in, ${mum} told you something she'd never told anyone at that table. She left with a wrapped slice of the cake, which you took as a signature.`, level: 6, moment: { text: `You won ${mum} over, one lunch at a time.`, w: 3, kind: "inlaw_won", cat: "Family" }, outcome: "won", apply: (cc, rr) => moveRegard(cc, rr, 2) })
              : out({ text: `You tried. ${mum} was polite in a way that was worse than rude, and left early to "beat the traffic". It wasn't nothing, though: she noticed you tried.`, level: 1, outcome: "tried", apply: (cc, rr) => moveRegard(cc, rr, 1) });
          }, { tone: "good", sublabel: "Effort, and a risk" }),
          ch("Bring something thoughtful, and keep showing up", () => out({ text: `You brought flowers, then a book she'd mentioned once, then a lift to the clinic. Nobody said anything for a year. Then ${mum} introduced you to a neighbour as "one of ours, and a useful one".`, level: 4, outcome: "worn", apply: (cc, rr) => { cc.money -= gift; moveRegard(cc, rr, 1); } }), { sublabel: money(gift) + " and a lot of Sundays", disabled: c.money < gift }),
          ch(`Ask ${n} to deal with it`, () => out({ text: `${n} talked to ${mum}. It went the way these talks do: loud, then very quiet. ${mum} stopped saying things in front of you. She still says them, now, you suspect, to ${n}.`, level: -2, outcome: "handed_off", apply: (cc, rr) => { moveRegard(cc, rr, 0); } }), { sublabel: "Let your partner handle it" }),
          ch("Say what you actually think", () => {
            const honest = personaOf2(r).values.includes("honesty");
            return out({ text: honest ? `At the next dinner you said, kindly and without flinching, that you loved ${n} and weren't going anywhere. ${mum} stared at you. Then she nodded, once. Something shifted.` : `At the next dinner you said what you thought. It landed like a plate on the floor. ${n} drove home quietly again, differently.`, level: honest ? 4 : -9, moment: { text: honest ? `You stood up to ${mum}, and she respected it.` : `You told ${mum} what you thought, and it went badly.`, w: honest ? 2 : -2, kind: honest ? "inlaw_standoff_good" : "inlaw_standoff_bad", cat: "Family" }, outcome: honest ? "respected" : "feud", apply: (cc, rr) => moveRegard(cc, rr, honest ? 1 : -1) });
          }, { tone: "danger", sublabel: "Honest, and risky" }),
        ];
      },
    },
  },
});

// ================================================================== whose family for the holidays

registerArc({
  key: "holidays",
  name: "Whose Family This Year",
  who: (c) => alive(c, ["partner"]).filter((r) => r.married && years(c, r) >= 1 && ageOf(c, r) >= 24),
  weight: (c, r) => (alive(c, ["mother", "father"]).length > 0 ? 3 : 1.2),
  first: "ask",
  stages: {
    ask: {
      text: ({ c, r, n }) => {
        const l = inlawsOf(c, r);
        const mine = alive(c, ["mother", "father"]);
        const mineName = mine.length ? firstName(mine[0].name) : "your side";
        return `It's the holidays, and both families have called. ${firstName(l.mother)} wants you at hers ("it's tradition, we always do it"). ${mine.length ? `${mineName} wants you at theirs.` : `Your own family is smaller now, which makes it quieter and no easier.`} ${n} is standing in the kitchen doorway, not saying which way ${n} is hoping you'll go.`;
      },
      choices: ({ c, r, n }) => {
        const l = inlawsOf(c, r);
        const mine = alive(c, ["mother", "father"]);
        const cost = Math.round(200 * scale(c));
        return [
          ch("Alternate years, and agree it out loud", () => out({ text: `You sat down together and made a rule: yours this year, theirs next, a swap each time. Both families grumbled, and then used the rule against each other for a decade.`, level: 5, outcome: "alternate", apply: (cc) => { cc.stress = clamp((cc.stress ?? 25) + 1); } }), { tone: "good" }),
          ch("Host everyone yourselves", () => out({ text: `You hosted. Twelve people, one oven and a seating plan that took three drafts. ${firstName(l.mother)} found things to critique, and ${n} found, to everyone's surprise, something to be proud of.`, level: 4, outcome: "hosted", apply: (cc, rr) => { cc.money -= cost; cc.stress = clamp((cc.stress ?? 25) + 9); changeStat(cc, "happiness", 3, "A full house"); moveRegard(cc, rr, 1); for (const p of mine) p.level = clamp(p.level + 3); } }), { sublabel: money(cost) + " and a lot of washing up", disabled: c.money < cost }),
          ch("Go to theirs, and send yours a card", () => out({ text: `You went to ${firstName(l.mother)}'s. It was warm and loud, and ${n} was visibly relieved. ${mine.length ? `${firstName(mine[0].name)} was quiet on the phone, and said it was fine, in the tone that means it isn't.` : ""}`, level: 4, outcome: "theirs", apply: (cc, rr) => { moveRegard(cc, rr, 1); for (const p of mine) p.level = clamp(p.level - 6); } }), { sublabel: "Their side wins" }),
          ch("Go to yours, and send theirs a card", () => out({ text: `You went to your own family. It was familiar and easy. ${firstName(l.mother)} called twice that evening, and ${n} took both calls in the hall.`, level: -4, outcome: "mine", apply: (cc, rr) => { moveRegard(cc, rr, -1); for (const p of mine) p.level = clamp(p.level + 5); } }), { sublabel: "Your side wins" }),
          ch("Take a holiday on your own", () => out({ text: `You booked somewhere with a beach and no relatives. It was the best week of the year. Both families were furious, in different keys.`, level: 6, outcome: "away", moment: { text: "You skipped the holidays for a beach.", w: 1, kind: "holiday_away", cat: "Family" }, apply: (cc, rr) => { cc.money -= cost * 3; changeStat(cc, "happiness", 8, "A holiday alone"); moveRegard(cc, rr, -1); for (const p of mine) p.level = clamp(p.level - 4); } }), { sublabel: money(cost * 3), disabled: c.money < cost * 3 }),
        ];
      },
    },
  },
});

// ================================================================== their parent can't manage alone

registerArc({
  key: "inlawNeed",
  name: "Their Parent Needs Help",
  who: (c) => alive(c, ["partner"]).filter((r) => r.married && years(c, r) >= 3 && ageOf(c, r) >= 38 && ageOf(c, r) <= 62),
  weight: (c, r) => (ageOf(c, r) >= 45 ? 2.5 : 1),
  first: "call",
  stages: {
    call: {
      text: ({ c, r, n }) => {
        const l = inlawsOf(c, r);
        const who = random() < 0.5 ? l.mother : l.father;
        return `${n} comes in from the hall with the phone still in hand and a look you haven't seen before. ${firstName(who)} had a fall. It wasn't serious, this time. The doctor says living alone is no longer a good idea, and everyone is looking at ${n}, who is looking at you.`;
      },
      choices: ({ c, r, n }) => {
        const cost = Math.round(900 * scale(c));
        return [
          ch("Offer to have them move in with you", () => out({ text: `You said, "They'll come here." ${n} cried, and then went and cleaned the spare room at midnight. It's been a hard, tender year since. You've learned how to share a bathroom with a person who has opinions about how you load it.`, level: 12, moment: { text: "You took in their parent without being asked.", w: 3, kind: "took_in_inlaw", cat: "Family" }, outcome: "moved_in", apply: (cc, rr) => { cc.stress = clamp((cc.stress ?? 25) + 10); changeStat(cc, "happiness", -3, "A full house"); moveRegard(cc, rr, 3); } }), { tone: "good", sublabel: "A great kindness, and a great deal of work" }),
          ch("Pay for a good place for them", () => out({ text: `You found a place with a garden and a nurse who laughs easily. It cost a lot. ${n} said thank you for a long time, in small instalments.`, level: 8, outcome: "paid", apply: (cc, rr) => { cc.money -= cost; moveRegard(cc, rr, 2); } }), { sublabel: `${money(cost)} a year`, disabled: c.money < cost }),
          ch("Say it's for the family to sort out together", () => out({ text: `You said it was something the whole family should work out. It was reasonable, and ${n} heard "not our problem". Nothing was said, and the silence stayed.`, level: -9, moment: { text: "You hung back when their parent needed help.", w: -2, kind: "inlaw_dodged", cat: "Family" }, outcome: "dodged", apply: (cc, rr) => { moveRegard(cc, rr, -2); } }), { tone: "danger" }),
        ];
      },
    },
  },
});

import { personaOf } from "../../engine/persona";
function personaOf2(r: Relationship) { return personaOf(r); }
void regardWord;
void moment;
